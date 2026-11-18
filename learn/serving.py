"""The hand-over with the app's model server, and private servers for evaluation.

Hand-over (documented hook; the app implements the commands in phase 2, see APP-INTEGRATION.md):
  1. Before training or evaluation on a machine whose preset says stop_serving, the engine writes
     handover.json {"pid": <engine pid>, "since": <unix s>, "reason": "..."} and runs hooks.stop_serving
     (e.g. ["opencores", "model", "stop"]). The app shows "Paused for learning" instead of an error.
  2. When the step ends, is stopped by the scheduler, or fails, the engine runs hooks.start_serving and
     deletes handover.json, in a `finally`, so a normal exit always gives the model back.
  3. If the engine is killed (power loss, kill -9), handover.json stays. The next engine start, and the
     app itself (whenever it finds handover.json whose pid is not alive, or the learn lock free), restart
     the model. `python -m learn recover` does exactly that.
  After an adoption or rollback the engine runs hooks.reload_serving (default: stop then start) so the
  server picks up the new active.json.

Evaluation server: hooks.eval_server is an argv template started by the engine and killed after use, on
hooks.eval_port (default: a free port picked at start, on 127.0.0.1; a fixed 8793 collided with the hive daemon's
peer port, measured on the first real run). Placeholders: {model} (the GGUF), {mlx_dir}, {port}, and a list
element "{adapter_args}" replaced by e.g. ["--lora", "<file>"] or nothing for the shipped model. Example:
  ["llama-server", "-m", "{model}", "--host", "127.0.0.1", "--port", "{port}", "--jinja", "-c", "4096",
   "{adapter_args}"]
Both models in a gate comparison are served by the same command, so they differ only by the adapter."""
import contextlib
import os
import signal
import subprocess
import time

from .jsonio import atomic_write_json, read_json
from .model import OpenAIClient


class ServingError(RuntimeError):
    pass


def _alive(pid):
    if not pid:
        return False
    try:
        os.kill(int(pid), 0)
        return True
    except (ProcessLookupError, ValueError):
        return False
    except PermissionError:
        return True


def free_port():
    """A TCP port on 127.0.0.1 that nothing listens on right now."""
    import socket
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class Serving:
    def __init__(self, paths, settings, log=print):
        self.paths, self.settings, self.log = paths, settings, log
        self.hooks = settings.get("hooks") or {}

    def _run(self, name, timeout=120):
        cmd = self.hooks.get(name)
        if not cmd:
            return None
        try:
            p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        except (OSError, subprocess.SubprocessError) as e:
            raise ServingError(f"hook {name} could not run: {e}")
        if p.returncode != 0:
            raise ServingError(f"hook {name} failed: {(p.stdout + p.stderr)[-300:]}")
        return p.returncode

    # ---- hand-over
    def paused(self):
        return read_json(self.paths.handover)

    def pause(self, reason):
        if self.paused():
            return
        atomic_write_json(self.paths.handover, {"pid": os.getpid(), "since": int(time.time()), "reason": reason}, mode=0o644)
        self._run("stop_serving")
        self.log(f"model server stopped for {reason}")

    def resume(self):
        if not self.paused():
            return False
        try:
            self._run("start_serving")
        finally:
            try:
                os.remove(self.paths.handover)
            except FileNotFoundError:
                pass
        self.log("model server started again")
        return True

    def recover(self):
        """Gives the model back after an engine that was killed while holding it. Safe to call any time."""
        h = self.paused()
        if h and not (_alive(h.get("pid")) and h.get("pid") != os.getpid()):
            return self.resume()
        return False

    def reload(self):
        if self.paused():
            return  # it is restarted with the new adapter when the hand-over ends
        if self.hooks.get("reload_serving"):
            self._run("reload_serving")
        elif self.hooks.get("stop_serving") and self.hooks.get("start_serving"):
            self._run("stop_serving")
            self._run("start_serving")

    # ---- clients
    def app_client(self):
        m = self.settings["model"]
        return OpenAIClient(m["base_url"], m["name"], m["request_timeout"], parallel=m.get("parallel", 1))

    @contextlib.contextmanager
    def private_server(self, adapter_args):
        tmpl = self.hooks.get("eval_server")
        if not tmpl:
            raise ServingError("no eval_server command configured (settings.hooks.eval_server)")
        port = int(self.hooks.get("eval_port") or 0) or free_port()
        files = self.settings.get("model_files") or {}
        cmd = []
        for part in tmpl:
            if part == "{adapter_args}":
                cmd += list(adapter_args)
            else:
                cmd.append(part.format(model=files.get("gguf") or "", mlx_dir=files.get("mlx_dir") or "", port=port))
        from . import procs
        pidfile = self.paths.p("eval-server.pid")
        procs.kill_stale(pidfile, 10)  # one left by a killed engine would hold the port and the GPU memory
        log = open(self.paths.p("eval-server.log"), "ab")
        proc = subprocess.Popen(cmd, stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, start_new_session=True)
        procs.record(pidfile, proc.pid, os.path.basename(cmd[0]))
        m = self.settings["model"]
        client = OpenAIClient(f"http://127.0.0.1:{port}/v1", m["name"], m["request_timeout"], parallel=m.get("parallel", 1))
        try:
            deadline = time.time() + 300
            while not client.healthy(timeout=2):
                if proc.poll() is not None:
                    raise ServingError("the evaluation server exited; see eval-server.log")
                if time.time() > deadline:
                    raise ServingError("the evaluation server did not start in 5 minutes")
                time.sleep(1)
            yield client
        finally:
            try:
                os.killpg(proc.pid, signal.SIGTERM)
                proc.wait(timeout=20)
            except (subprocess.TimeoutExpired, ProcessLookupError, OSError):
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except (ProcessLookupError, OSError):
                    pass
                proc.wait()
            log.close()
            procs.forget(pidfile)


def adapter_args(serving_format, path):
    """Server flags for one adapter (llama-server --lora <file>; mlx_lm.server --adapter-path <folder>)."""
    if not path:
        return []
    if serving_format == "gguf-lora":
        return ["--lora", path]
    if serving_format == "mlx-adapter":
        return ["--adapter-path", os.path.dirname(path)]
    if serving_format == "mock":
        return ["--mock-adapter", path]
    raise ServingError(f"unknown serving format {serving_format}")


class RealProvider:
    """Model access for the engine on a real machine."""

    def __init__(self, serving):
        self.serving = serving

    @contextlib.contextmanager
    def current(self, active):
        """The current model (practice, health check): the app's server when it is up, else a private server.
        When the app's server is managed through the hooks (it may be restarting after an adoption or a
        hand-over), wait for it first rather than load a second copy of the model."""
        client = self.serving.app_client()
        hooks = self.serving.hooks
        wait = float(hooks.get("ready_timeout", 180)) if hooks.get("start_serving") else 0.0
        deadline = time.time() + wait
        while True:
            if not self.serving.paused() and client.healthy():
                yield client
                return
            if time.time() >= deadline:
                break
            time.sleep(2)
        with self.serving.private_server(adapter_args(active.get("format"), active.get("adapter"))) as c:
            yield c

    @contextlib.contextmanager
    def served(self, serving_format, path):
        """A private server with exactly this adapter (or none): used for both sides of the gate."""
        with self.serving.private_server(adapter_args(serving_format, path)) as c:
            yield c
