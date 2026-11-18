"""Training backends. Every backend trains a LoRA adapter on data_dir/train.jsonl (+ valid.jsonl) in a child
process, saves checkpoints so a run stopped by the scheduler resumes later, and leaves the result in
out_dir/final in its own format:
  mlx    adapters.safetensors + adapter_config.json (mlx-lm format)
  torch  adapter_model.safetensors + adapter_config.json (PEFT format)
  mock   a small JSON file (tests and UI development)
Conversion to what the model server loads is in convert.py."""
import os
import signal
import subprocess
import sys
import time


class TrainResult(dict):
    pass


def supervise(cmd, log_path, should_stop, env=None, poll=5.0, grace=30.0, cwd=None, pidfile=None):
    """Runs cmd, appending its output to log_path. Polls should_stop(); on True sends SIGTERM to the process
    group, then SIGKILL after `grace` seconds. Returns "done", "stopped" or "failed".
    pidfile: where the child is recorded (procs.py), so that a child left behind by a killed engine is
    stopped before a new one starts on the same work."""
    from .. import procs
    os.makedirs(os.path.dirname(log_path), exist_ok=True)
    if pidfile:
        procs.kill_stale(pidfile, grace)
    with open(log_path, "ab") as log:
        log.write(f"\n--- {time.strftime('%Y-%m-%d %H:%M:%S')} {' '.join(cmd)}\n".encode())
        log.flush()
        proc = subprocess.Popen(cmd, stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                                start_new_session=True, env=env, cwd=cwd)
        if pidfile:
            procs.record(pidfile, proc.pid, " ".join(os.path.basename(x) for x in cmd[1:3]) or cmd[0])
        try:
            while True:
                try:
                    rc = proc.wait(timeout=poll)
                    return "done" if rc == 0 else "failed"
                except subprocess.TimeoutExpired:
                    pass
                if should_stop():
                    _stop(proc, grace)
                    return "stopped"
        except BaseException:
            # SIGTERM to the engine (pause, off, `opencores stop`) arrives here as SystemExit: give the child
            # the same chance to save its checkpoint as a scheduled stop.
            _stop(proc, grace)
            raise
        finally:
            if pidfile and proc.poll() is not None:
                procs.forget(pidfile)


def _stop(proc, grace):
    _signal(proc, signal.SIGTERM)
    try:
        proc.wait(timeout=grace)
    except subprocess.TimeoutExpired:
        _signal(proc, signal.SIGKILL)
        proc.wait()


def _signal(proc, sig):
    try:
        os.killpg(proc.pid, sig)
    except (ProcessLookupError, PermissionError, OSError):
        pass


def python_has(python, module):
    try:
        return subprocess.run([python, "-c", f"import {module}"], capture_output=True, timeout=120).returncode == 0
    except (OSError, subprocess.SubprocessError):
        return False


def get(name, settings):
    from .mlx_backend import MLXTrainer
    from .torch_backend import TorchTrainer

    python = (settings.get("train") or {}).get("python") or sys.executable
    if name == "mlx":
        return MLXTrainer(settings, python)
    if name == "torch":
        return TorchTrainer(settings, python)
    if name == "mock":
        from ..testing import MockTrainer
        return MockTrainer()
    raise ValueError(f"unknown backend {name}")


def auto_backend():
    from ..presets import apple_silicon, gpu_memory_gb
    if apple_silicon():
        return "mlx"
    if gpu_memory_gb():
        return "torch"
    return None
