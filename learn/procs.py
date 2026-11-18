"""Child processes that must not outlive the engine: the trainer and the private evaluation server.

Both run in their own session (so a stop reaches their whole process group), which also means a killed
engine (kill -9, power cut of the parent only, OOM killer) leaves them running: a trainer still writing the
checkpoint folder, or a llama-server still holding the evaluation port and GPU memory. Each one is recorded
in a pid file with a marker from its command line; the next engine kills a recorded process that is still
alive and still matches before starting its replacement. The marker check avoids killing an unrelated
process that reused the pid."""
import json
import os
import signal
import subprocess
import sys
import time


def _cmdline(pid):
    try:
        if sys.platform.startswith("linux"):
            with open(f"/proc/{pid}/cmdline", "rb") as f:
                return f.read().replace(b"\0", b" ").decode(errors="replace")
        out = subprocess.run(["ps", "-o", "command=", "-p", str(pid)], capture_output=True, text=True, timeout=5)
        return out.stdout
    except (OSError, subprocess.SubprocessError):
        return ""


def record(pidfile, pid, marker):
    tmp = pidfile + ".tmp"
    with open(tmp, "w") as f:
        json.dump({"pid": pid, "marker": marker}, f)
    os.replace(tmp, pidfile)


def forget(pidfile):
    try:
        os.remove(pidfile)
    except FileNotFoundError:
        pass


def kill_stale(pidfile, grace=20.0):
    """Stops the process recorded in pidfile if it is still alive and still matches. Returns True if one was
    stopped. SIGTERM first (a trainer saves its checkpoint), SIGKILL after `grace` seconds."""
    try:
        with open(pidfile) as f:
            rec = json.load(f)
    except (OSError, ValueError):
        return False
    pid, marker = rec.get("pid"), rec.get("marker") or ""
    killed = False
    if isinstance(pid, int) and pid > 1 and marker and marker in _cmdline(pid):
        for sig in (signal.SIGTERM, signal.SIGKILL):
            try:
                os.killpg(pid, sig)
            except (ProcessLookupError, PermissionError, OSError):
                try:
                    os.kill(pid, sig)
                except (ProcessLookupError, PermissionError, OSError):
                    break
            killed = True
            deadline = time.time() + (grace if sig == signal.SIGTERM else 5)
            while time.time() < deadline and marker in _cmdline(pid):
                time.sleep(0.5)
            if marker not in _cmdline(pid):
                break
    forget(pidfile)
    return killed
