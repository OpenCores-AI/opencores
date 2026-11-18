"""Sandboxed execution of model-written Python, and the mutation testing that decides whether a test suite
is strong enough to trust.

Everything the model writes that is ever executed goes through run_python. Layers, outermost first:

  1. OS sandbox (level "os"):
       macOS  sandbox-exec with a Seatbelt profile: no network (not even localhost), no process creation
              (fork, exec of anything but the interpreter), no writes outside the run's temp folder, no reads
              of the user's home folder or of $OPENCORES_HOME.
       Linux  the child confines itself before any model code runs (CONFINE): Landlock (only the system and
              interpreter folders readable, only the run's temp folder writable; no home folder, no
              $OPENCORES_HOME, no /proc, no /tmp) and a seccomp filter (no exec, no fork, no sockets, no
              signals or ptrace to other processes). Unprivileged: no root, no user namespaces, so it works on
              Ubuntu 24.04, where AppArmor stops unprivileged user namespaces (measured: bwrap fails with
              "loopback: Failed RTM_NEWADDR: Operation not permitted"). Where bubblewrap does work, the child
              also runs inside it (new namespaces for everything, read-only root, empty home and /tmp).
     Level "net" (Linux without Landlock and without a working bwrap): `unshare -rn`, network only.
     Level "hook": none of the above.
  2. Inside the interpreter, an audit hook (PEP 578) installed before the code runs: refuses sockets,
     subprocesses, fork/exec, ctypes, and file writes outside the temp folder. A defence in depth only:
     audit hooks are not a security boundary on their own.
  3. Limits: wall-clock timeout (whole process group killed), CPU seconds, file size, and memory. RLIMIT_AS
     is enforced on Linux; macOS ignores it, so a watchdog thread reads the process's physical footprint
     (libproc proc_pid_rusage) every 20 ms and kills it above the limit.
  4. `python -I -S -B`: isolated mode, no site-packages, no bytecode written; a minimal environment with
     HOME and TMPDIR pointing into the temp folder.

The engine refuses to run model code below settings.sandbox.min_level (default "os").

Mutation testing and the test filter are ported from opencores-core/train/common.py (same operators, same
limits, same seeds) so the acceptance rule is the one measured in the cloud loop."""
import ast
import json
import os
import platform
import random
import resource
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time

LEVELS = ["hook", "net", "os"]
DEFAULT_TIMEOUT = 10
DEFAULT_MEMORY_MB = 1024
OUTPUT_LIMIT = 16 << 20  # RLIMIT_FSIZE also caps stdout, which goes to a file


class SandboxUnavailable(RuntimeError):
    pass


class Result:
    __slots__ = ("ok", "output", "returncode", "timed_out", "memory_exceeded", "level", "seconds")

    def __init__(self, ok, output, returncode, timed_out=False, memory_exceeded=False, level="hook", seconds=0.0):
        self.ok, self.output, self.returncode = ok, output, returncode
        self.timed_out, self.memory_exceeded, self.level, self.seconds = timed_out, memory_exceeded, level, seconds

    def as_tuple(self):
        return self.ok, self.output


# ---------------------------------------------------------------- the guard that runs inside the child

GUARD = r'''
import os, sys
_cfg = __import__("json").loads(sys.argv[1])
_ROOT = os.path.realpath(_cfg["root"])
_DENY_READ = [os.path.realpath(p) for p in _cfg["deny_read"]]
_ALLOW_READ = [os.path.realpath(p) for p in _cfg["allow_read"]] + [_ROOT]
_WFLAGS = os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC | os.O_APPEND
_BLOCK = {"subprocess.Popen", "os.system", "os.exec", "os.posix_spawn", "os.spawn", "os.fork", "os.forkpty",
          "os.kill", "os.killpg", "ctypes.dlopen", "ctypes.dlsym", "ctypes.cdata", "ctypes.call_function",
          "socket.connect", "socket.bind", "socket.getaddrinfo", "socket.gethostbyname", "socket.sendto",
          "socket.sendmsg", "socket.__new__", "urllib.Request", "webbrowser.open", "os.startfile",
          "pty.spawn", "resource.setrlimit", "resource.prlimit", "sys.remote_exec"}
_PATH_EVENTS = {"os.remove", "os.rename", "os.rmdir", "os.mkdir", "os.chmod", "os.chown", "os.truncate",
                "os.utime", "os.symlink", "os.link", "os.chflags", "os.lchflags", "os.mkfifo", "os.mknod",
                "shutil.rmtree", "shutil.copyfile", "shutil.move", "shutil.copytree"}
_BAD_MODULES = {"ctypes", "_ctypes", "_posixsubprocess", "_testcapi", "_xxsubinterpreters", "_interpreters"}

def _inside(p, root):
    return p == root or p.startswith(root.rstrip(os.sep) + os.sep)

def _real(p):
    try:
        return os.path.realpath(os.fsdecode(p))
    except Exception:
        return None

def _hook(event, args):
    if event == "open":
        path, mode, flags = (tuple(args) + (None, None, None))[:3]
        if path is None or isinstance(path, int):
            return
        p = _real(path)
        if p is None:
            raise PermissionError("sandbox: unreadable path")
        writing = bool(mode and any(c in str(mode) for c in "wax+")) or bool(isinstance(flags, int) and flags & _WFLAGS)
        if writing and not _inside(p, _ROOT):
            raise PermissionError("sandbox: writing outside the work folder is not allowed: " + p)
        if not writing and any(_inside(p, d) for d in _DENY_READ) and not any(_inside(p, a) for a in _ALLOW_READ):
            raise PermissionError("sandbox: reading this path is not allowed: " + p)
    elif event in _BLOCK or event.startswith("socket."):
        raise PermissionError("sandbox: not allowed: " + event)
    elif event in _PATH_EVENTS:
        for a in args[:2]:
            if isinstance(a, (str, bytes, os.PathLike)):
                p = _real(a)
                if p is None or not _inside(p, _ROOT):
                    raise PermissionError("sandbox: not allowed outside the work folder: " + event)
    elif event == "import" and args and str(args[0]).split(".")[0] in _BAD_MODULES:
        raise ImportError("sandbox: module not available: " + str(args[0]))

sys.addaudithook(_hook)
del _hook
import runpy
sys.argv = ["prog.py"]
runpy.run_path(os.path.join(_ROOT, "prog.py"), run_name="__main__")
'''

# Without the interpreter guard (tests of the OS layer alone): just run the program.
RUN_ONLY = r'''
import os, sys
_ROOT = os.path.realpath(__import__("json").loads(sys.argv[1])["root"])
import runpy
sys.argv = ["prog.py"]
runpy.run_path(os.path.join(_ROOT, "prog.py"), run_name="__main__")
'''

# Linux kernel confinement, applied by the child to itself before any model code runs and impossible to undo
# afterwards: Landlock (filesystem: read-only system and interpreter folders, read-write only the run's folder,
# nothing else, so no home folder, no $OPENCORES_HOME, no /proc, no /tmp; TCP bind/connect denied on kernels
# with Landlock ABI 4+; signals and abstract unix sockets scoped to itself on ABI 6+) and a seccomp filter (no
# execve, no fork or non-thread clone, no sockets of any family, no ptrace or access to other processes'
# memory, no signals to other processes, no io_uring, bpf, perf, mount, namespaces, keyrings, kernel modules,
# path truncate). Unprivileged: needs no root, no user namespaces and no AppArmor change, so it works on
# Ubuntu 24.04 where unprivileged user namespaces (bubblewrap, unshare) are restricted by AppArmor.
# Any failure to confine exits with status 120 before the program runs.
CONFINE = r'''
import os, sys
def _confine(cfg):
    import ctypes, struct, platform
    libc = ctypes.CDLL(None, use_errno=True)
    libc.syscall.restype = ctypes.c_long
    machine = platform.machine()
    if machine in ("x86_64", "amd64"):
        arch, sys_seccomp = 0xC000003E, 317
        nr = dict(execve=59, execveat=322, fork=57, vfork=58, clone=56, clone3=435, socket=41, socketpair=53,
                  ptrace=101, process_vm_readv=310, process_vm_writev=311, kill=62, tkill=200, tgkill=234,
                  pidfd_open=434, pidfd_send_signal=424, pidfd_getfd=438, io_uring_setup=425, io_uring_enter=426,
                  io_uring_register=427, bpf=321, perf_event_open=298, userfaultfd=323, keyctl=250, add_key=248,
                  request_key=249, mount=165, umount2=166, pivot_root=155, chroot=161, unshare=272, setns=308,
                  init_module=175, finit_module=313, delete_module=176, kexec_load=246, kexec_file_load=320,
                  reboot=169, swapon=167, swapoff=168, acct=163, open_by_handle_at=304, name_to_handle_at=303,
                  truncate=76, personality=135, prlimit64=302, move_pages=279, migrate_pages=256,
                  process_madvise=440, kcmp=312, open_tree=428, move_mount=429, fsopen=430, fsconfig=431,
                  fsmount=432, fspick=433, mount_setattr=442, quotactl=179, syslog=103, iopl=172, ioperm=173)
    elif machine in ("aarch64", "arm64"):
        arch, sys_seccomp = 0xC00000B7, 277
        nr = dict(execve=221, execveat=281, clone=220, clone3=435, socket=198, socketpair=199, ptrace=117,
                  process_vm_readv=270, process_vm_writev=271, kill=129, tkill=130, tgkill=131, pidfd_open=434,
                  pidfd_send_signal=424, pidfd_getfd=438, io_uring_setup=425, io_uring_enter=426,
                  io_uring_register=427, bpf=280, perf_event_open=241, userfaultfd=282, keyctl=219, add_key=217,
                  request_key=218, mount=40, umount2=39, pivot_root=41, chroot=51, unshare=97, setns=268,
                  init_module=105, finit_module=273, delete_module=106, kexec_load=104, kexec_file_load=294,
                  reboot=142, swapon=224, swapoff=225, acct=89, open_by_handle_at=265, name_to_handle_at=264,
                  truncate=45, personality=92, prlimit64=261, move_pages=239, migrate_pages=238,
                  process_madvise=440, kcmp=272, open_tree=428, move_mount=429, fsopen=430, fsconfig=431,
                  fsmount=432, fspick=433, mount_setattr=442, quotactl=60, syslog=116)
    else:
        raise OSError("unsupported architecture " + machine)

    def check(ret, what):
        if ret < 0:
            e = ctypes.get_errno()
            raise OSError(e, what + ": " + os.strerror(e))
        return ret

    # ---- Landlock
    abi = libc.syscall(444, None, ctypes.c_size_t(0), ctypes.c_uint32(1))  # LANDLOCK_CREATE_RULESET_VERSION
    if abi < 1:
        raise OSError("Landlock is not available")
    fs = (1 << 13) - 1                       # ABI 1: execute .. make_sym
    if abi >= 2: fs |= 1 << 13               # refer
    if abi >= 3: fs |= 1 << 14               # truncate
    if abi >= 5: fs |= 1 << 15               # ioctl on devices
    net = 3 if abi >= 4 else 0               # bind_tcp | connect_tcp, no rule: denied
    scoped = 3 if abi >= 6 else 0            # abstract unix sockets | signals
    attr = struct.pack("QQQ", fs, net, scoped)
    size = 24 if abi >= 6 else 16 if abi >= 4 else 8
    buf = ctypes.create_string_buffer(attr[:size], size)
    rs = check(libc.syscall(444, buf, ctypes.c_size_t(size), ctypes.c_uint32(0)), "landlock_create_ruleset")
    FILE_RIGHTS = (1 << 0) | (1 << 1) | (1 << 2) | (1 << 14) | (1 << 15)  # execute, write, read, truncate, ioctl
    READ_DIR = (1 << 0) | (1 << 2) | (1 << 3)

    def allow(path, rights):
        try:
            fd = os.open(path, os.O_PATH | os.O_CLOEXEC)
        except OSError:
            return
        try:
            import stat as _st
            if not _st.S_ISDIR(os.fstat(fd).st_mode):
                rights &= FILE_RIGHTS
            rights &= fs
            rule = struct.pack("=Qi", rights, fd)
            rb = ctypes.create_string_buffer(rule, len(rule))
            check(libc.syscall(445, ctypes.c_int(rs), ctypes.c_int(1), rb, ctypes.c_uint32(0)), "landlock_add_rule " + path)
        finally:
            os.close(fd)

    for p in cfg["read"]:
        allow(p, READ_DIR)
    for p in ("/dev/urandom", "/dev/random", "/dev/zero"):
        allow(p, 1 << 2)
    allow("/dev/null", (1 << 1) | (1 << 2))
    allow(cfg["root"], fs)

    # ---- seccomp (classic BPF): build, then install with landlock under no_new_privs
    LD, JEQ, JGE, JSET, RET = 0x20, 0x15, 0x35, 0x45, 0x06
    ALLOW, KILL = 0x7FFF0000, 0x80000000
    def errno(e): return 0x00050000 | e
    EPERM, EACCES, ENOSYS = 1, 13, 38
    pid = os.getpid()
    prog = [(LD, 0, 0, 4), (JEQ, 1, 0, arch), (RET, 0, 0, KILL), (LD, 0, 0, 0)]
    if arch == 0xC000003E:
        prog += [(JGE, 0, 1, 0x40000000), (RET, 0, 0, errno(EPERM))]  # x32 system calls
    def block(name, body):
        if name in nr:
            prog.append((JEQ, 0, len(body), nr[name]))
            prog.extend(body)
    block("clone3", [(RET, 0, 0, errno(ENOSYS))])       # the C library falls back to clone
    block("clone", [(LD, 0, 0, 16), (JSET, 0, 1, 0x00010000), (RET, 0, 0, ALLOW), (RET, 0, 0, errno(EPERM))])  # threads only
    own_pid = [(LD, 0, 0, 16), (JEQ, 0, 1, pid), (RET, 0, 0, ALLOW), (RET, 0, 0, errno(EPERM))]
    for name in ("kill", "tgkill"):
        block(name, own_pid)
    block("prlimit64", [(LD, 0, 0, 16), (JEQ, 1, 0, 0), (JEQ, 0, 1, pid), (RET, 0, 0, ALLOW), (RET, 0, 0, errno(EPERM))])
    block("socket", [(RET, 0, 0, errno(EACCES))])
    block("socketpair", [(RET, 0, 0, errno(EACCES))])
    special = {"clone3", "clone", "kill", "tgkill", "prlimit64", "socket", "socketpair"}
    for name in sorted(nr):
        if name not in special:
            block(name, [(RET, 0, 0, errno(EPERM))])
    prog.append((RET, 0, 0, ALLOW))
    if len(prog) > 4096:
        raise OSError("seccomp program too long")
    raw = b"".join(struct.pack("HBBI", *ins) for ins in prog)
    fbuf = ctypes.create_string_buffer(raw, len(raw))
    fprog = struct.pack("HxxxxxxP", len(prog), ctypes.addressof(fbuf))
    pbuf = ctypes.create_string_buffer(fprog, len(fprog))
    libc.prctl.argtypes = [ctypes.c_int, ctypes.c_ulong, ctypes.c_ulong, ctypes.c_ulong, ctypes.c_ulong]
    check(libc.prctl(38, 1, 0, 0, 0), "no_new_privs")
    check(libc.syscall(446, ctypes.c_int(rs), ctypes.c_uint32(0)), "landlock_restrict_self")
    os.close(rs)
    check(libc.prctl(22, 2, ctypes.addressof(pbuf), 0, 0), "seccomp")
    return abi

try:
    _abi = _confine(__import__("json").loads(sys.argv[1])["confine"])
except Exception as _e:
    sys.stderr.write("sandbox: could not confine the process: %s\n" % (_e,))
    sys.stderr.flush()
    os._exit(120)
for _m in [m for m in sys.modules if m == "ctypes" or m.startswith("ctypes.") or m == "_ctypes"]:
    del sys.modules[_m]
del _confine
'''

SEATBELT = r'''(version 1)
(allow default)
(deny network*)
(deny process-fork)
(deny process-exec*)
(allow process-exec* (literal (param "PY")) (subpath (param "PYPREFIX")))
(deny file-write*)
(allow file-write* (subpath (param "WORK")) (literal "/dev/null") (literal "/dev/stdout") (literal "/dev/stderr") (literal "/dev/tty"))
(deny file-read* (subpath (param "HOME")) (subpath (param "OCHOME")))
(allow file-read* (subpath (param "WORK")) (subpath (param "PYPREFIX")) (subpath (param "PYBIN")))
'''


def _python():
    exe = os.path.realpath(sys.executable)
    prefix = os.path.realpath(sys.base_prefix)
    return exe, prefix


_LEVEL = None


def _probe(cmd):
    try:
        return subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=10).returncode == 0
    except (OSError, subprocess.SubprocessError):
        return False


_CONFINE_OK = None
_BWRAP_OK = None

# What the confinement probe tries after confining itself; it exits 0 only if every attempt is refused.
_CONFINE_PROBE = r'''
import os, socket, sys
bad = []
try:
    socket.socket(socket.AF_INET, socket.SOCK_STREAM); bad.append("socket")
except OSError:
    pass
try:
    os.execv("/bin/true", ["true"])
except OSError:
    pass
try:
    pid = os.fork()
    if pid == 0:
        os._exit(0)
    bad.append("fork")
except OSError:
    pass
for p in (os.environ["OC_PROBE_HOME"], "/proc/self/environ", "/tmp"):
    try:
        os.listdir(p) if os.path.isdir(p) else open(p).read(1)
        bad.append("read " + p)
    except OSError:
        pass
try:
    open(os.path.join(os.path.dirname(os.getcwd()), "oc-learn-probe-outside"), "w").write("x"); bad.append("write")
except OSError:
    pass
open("inside.txt", "w").write("ok")
sys.exit(1 if bad else 0)
'''


def confine_available(refresh=False):
    """Linux: whether this machine can apply the Landlock + seccomp confinement (CONFINE) to a child, checked
    by running a child that confines itself and must then fail to open a socket, exec, fork, read the home
    folder, /proc or /tmp, and write outside its folder."""
    global _CONFINE_OK
    if _CONFINE_OK is None or refresh:
        _CONFINE_OK = False
        if sys.platform.startswith("linux"):
            exe, prefix = _python()
            with tempfile.TemporaryDirectory(prefix="oc-learn-") as d:
                work = os.path.realpath(d)
                with open(os.path.join(work, "prog.py"), "w") as f:
                    f.write(_CONFINE_PROBE)
                with open(os.path.join(work, "boot.py"), "w") as f:
                    f.write(CONFINE + RUN_ONLY)
                cfg = json.dumps({"root": work, "confine": {"root": work, "read": _read_roots(exe, prefix)}})
                outside = os.path.join(os.path.dirname(work), "oc-learn-probe-outside")
                try:
                    p = subprocess.run([exe, "-I", "-S", "-B", os.path.join(work, "boot.py"), cfg], cwd=work,
                                       env={"PATH": "/usr/bin:/bin", "HOME": work, "LANG": "C.UTF-8",
                                            "OC_PROBE_HOME": os.path.realpath(os.path.expanduser("~"))},
                                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=20)
                    _CONFINE_OK = p.returncode == 0 and os.path.exists(os.path.join(work, "inside.txt"))
                except (OSError, subprocess.SubprocessError):
                    _CONFINE_OK = False
                if os.path.exists(outside):
                    _CONFINE_OK = False
                    try:
                        os.remove(outside)
                    except OSError:
                        pass
    return _CONFINE_OK


def bwrap_available(refresh=False):
    global _BWRAP_OK
    if _BWRAP_OK is None or refresh:
        _BWRAP_OK = bool(sys.platform.startswith("linux") and shutil.which("bwrap") and
                         _probe(["bwrap", "--ro-bind", "/", "/", "--unshare-all", "--die-with-parent", "true"]))
    return _BWRAP_OK


def _read_roots(exe, prefix):
    """Folders the confined child may read (and execute from): the system's, and the interpreter's."""
    roots = ["/usr", "/lib", "/lib64", "/lib32", "/bin", "/sbin", "/etc", prefix, os.path.dirname(exe)]
    home = os.path.realpath(os.path.expanduser("~"))
    ochome = os.path.realpath(os.environ.get("OPENCORES_HOME") or os.path.join(home, ".opencores"))
    out = []
    for r in roots:
        r = os.path.realpath(r)
        if not os.path.exists(r) or r in out:
            continue
        # A read root must never contain the folders the sandbox hides (Landlock cannot carve them out).
        if any(h == r or h.startswith(r.rstrip(os.sep) + os.sep) for h in (home, ochome)):
            continue
        out.append(r)
    return out


def detect_level(refresh=False):
    """The strongest isolation available on this machine: "os", "net" or "hook"."""
    global _LEVEL
    forced = os.environ.get("OPENCORES_LEARN_SANDBOX_LEVEL")  # tests and diagnostics only; can only lower it
    if _LEVEL is None or refresh:
        level = "hook"
        if sys.platform == "darwin" and shutil.which("sandbox-exec"):
            prof = "(version 1)(allow default)(deny network*)"
            if _probe(["sandbox-exec", "-p", prof, "/usr/bin/true"]):
                level = "os"
        elif sys.platform.startswith("linux"):
            if bwrap_available(refresh) or confine_available(refresh):
                level = "os"
            elif shutil.which("unshare") and _probe(["unshare", "-rn", "true"]):
                level = "net"
        _LEVEL = level
    if forced in LEVELS and LEVELS.index(forced) < LEVELS.index(_LEVEL):
        return forced
    return _LEVEL


def _linux_tool():
    parts = (["bwrap"] if bwrap_available() else []) + (["landlock+seccomp"] if confine_available() else [])
    return "+".join(parts) or None


def describe():
    lvl = detect_level()
    what = {"os": "operating-system sandbox (no network, no files outside a temp folder) plus interpreter guard",
            "net": "network namespace plus interpreter guard (file writes are guarded only inside the interpreter)",
            "hook": "interpreter guard only (not a security boundary)"}[lvl]
    if sys.platform == "darwin":
        tool = "sandbox-exec" if lvl == "os" else None
    elif lvl == "os":
        tool = _linux_tool()
    else:
        tool = "unshare" if lvl == "net" else None
    return {"level": lvl, "tool": tool, "description": what, "platform": platform.platform()}


# ---------------------------------------------------------------- memory watchdog

class _Footprint:
    """Current physical memory of a process in bytes, or None when it cannot be read."""

    def __init__(self):
        self.fn = None
        if sys.platform == "darwin":
            try:
                import ctypes

                lib = ctypes.CDLL("/usr/lib/libproc.dylib")

                class RUsage(ctypes.Structure):
                    _fields_ = [("uuid", ctypes.c_uint8 * 16)] + [(n, ctypes.c_uint64) for n in (
                        "user_time", "system_time", "pkg_idle_wkups", "interrupt_wkups", "pageins", "wired_size",
                        "resident_size", "phys_footprint", "proc_start_abstime", "proc_exit_abstime")]

                buf = RUsage()

                def read(pid):
                    if lib.proc_pid_rusage(int(pid), 0, ctypes.byref(buf)) != 0:
                        return None
                    return int(buf.phys_footprint)

                self.fn = read
            except (OSError, AttributeError):
                self.fn = None
        elif sys.platform.startswith("linux"):
            def read(pid):
                try:
                    with open(f"/proc/{pid}/status") as f:
                        for line in f:
                            if line.startswith("VmRSS:"):
                                return int(line.split()[1]) * 1024
                except OSError:
                    return None
                return None

            self.fn = read

    def __call__(self, pid):
        return self.fn(pid) if self.fn else None


_FOOTPRINT = None


def _footprint(pid):
    global _FOOTPRINT
    if _FOOTPRINT is None:
        _FOOTPRINT = _Footprint()
    return _FOOTPRINT(pid)


def _children_linux(pid):
    try:
        with open(f"/proc/{pid}/task/{pid}/children") as f:
            return [int(x) for x in f.read().split()]
    except OSError:
        return []


# ---------------------------------------------------------------- run

def _boot_source(level, guard=True):
    """The script the sandboxed interpreter starts with: the Linux confinement when this is the OS level
    without bubblewrap or in addition to it, then the interpreter guard (or, for the tests of the OS layer
    alone, just the program)."""
    head = CONFINE if level == "os" and sys.platform.startswith("linux") and confine_available() else ""
    return head + (GUARD if guard else RUN_ONLY)


def _command(level, work, exe, prefix, guard=True):
    py = [exe, "-I", "-S", "-B", os.path.join(work, "guard.py")]
    home = os.path.realpath(os.path.expanduser("~"))
    ochome = os.path.realpath(os.environ.get("OPENCORES_HOME") or os.path.join(home, ".opencores"))
    deny = [home, ochome]
    allow = [prefix, os.path.dirname(exe)]
    cfg = {"root": work, "deny_read": deny, "allow_read": allow}
    if level == "os" and sys.platform.startswith("linux"):
        cfg["confine"] = {"root": work, "read": _read_roots(exe, prefix)}
    cfg = json.dumps(cfg)
    if level == "os" and sys.platform == "darwin":
        py[-1] = os.path.join(work, "guard.py" if guard else "prog.py")
        return ["sandbox-exec", "-p", SEATBELT, "-D", f"PY={exe}", "-D", f"PYPREFIX={prefix}",
                "-D", f"PYBIN={os.path.dirname(exe)}", "-D", f"WORK={work}", "-D", f"HOME={home}",
                "-D", f"OCHOME={ochome}"] + py + [cfg]
    if level == "os" and not bwrap_available():
        return py + [cfg]  # Landlock + seccomp, applied by the child itself (CONFINE)
    if level == "os":
        cmd = ["bwrap", "--ro-bind", "/", "/", "--dev", "/dev", "--proc", "/proc", "--tmpfs", "/tmp",
               "--tmpfs", home]
        if os.path.isdir(ochome) and not ochome.startswith(home + os.sep):
            cmd += ["--tmpfs", ochome]
        for p in sorted({prefix, os.path.dirname(exe)}):
            if p.startswith(home + os.sep) or p.startswith("/tmp/"):
                cmd += ["--ro-bind", p, p]  # an interpreter that lives in the hidden home or /tmp
        cmd += ["--bind", work, work, "--chdir", work, "--unshare-all", "--die-with-parent", "--new-session",
                "--clearenv", "--setenv", "PATH", "/usr/bin:/bin", "--setenv", "HOME", work, "--setenv", "TMPDIR", work]
        return cmd + py + [cfg]
    if level == "net":
        return ["unshare", "-rn"] + py + [cfg]
    return py + [cfg]


def _limits(cpu_sec, memory_bytes):
    def apply():
        for res, val in ((resource.RLIMIT_CPU, cpu_sec), (resource.RLIMIT_FSIZE, OUTPUT_LIMIT), (resource.RLIMIT_CORE, 0)):
            try:
                resource.setrlimit(res, (val, val))
            except (ValueError, OSError):
                pass
        if sys.platform.startswith("linux"):
            try:
                resource.setrlimit(resource.RLIMIT_AS, (memory_bytes, memory_bytes))
            except (ValueError, OSError):
                pass
    return apply


def run_python(code, timeout=DEFAULT_TIMEOUT, memory_mb=DEFAULT_MEMORY_MB, min_level="hook", detailed=False, _guard=True):
    """Runs code in a fresh interpreter inside the sandbox. Returns (ok, last 1500 characters of output),
    or a Result when detailed. Raises SandboxUnavailable when the machine cannot provide min_level.
    _guard=False skips the in-interpreter guard; only the tests use it, to check the OS layer on its own."""
    level = detect_level()
    if LEVELS.index(level) < LEVELS.index(min_level):
        raise SandboxUnavailable(f"sandbox level {level} is below the required {min_level}")
    exe, prefix = _python()
    memory_bytes = int(memory_mb) << 20
    t0 = time.monotonic()
    with tempfile.TemporaryDirectory(prefix="oc-learn-") as d:
        work = os.path.realpath(d)
        with open(os.path.join(work, "prog.py"), "w", encoding="utf-8") as f:
            f.write(code)
        with open(os.path.join(work, "guard.py"), "w", encoding="utf-8") as f:
            f.write(_boot_source(level, _guard))
        out_path = os.path.join(work, ".out")
        env = {"PATH": "/usr/bin:/bin", "HOME": work, "TMPDIR": work, "LANG": "C.UTF-8", "PYTHONHASHSEED": "0"}
        timed_out = mem_exceeded = False
        try:
            with open(out_path, "wb") as out:
                proc = subprocess.Popen(_command(level, work, exe, prefix, _guard), cwd=work, env=env, stdin=subprocess.DEVNULL,
                                        stdout=out, stderr=subprocess.STDOUT, start_new_session=True,
                                        preexec_fn=_limits(int(timeout) + 1, memory_bytes))
        except OSError as e:
            res = Result(False, f"runner error: {e}", None, level=level)
            return res if detailed else res.as_tuple()

        stop = threading.Event()
        flags = {"mem": False}

        def watch():
            while not stop.is_set():
                pids = [proc.pid] + (_children_linux(proc.pid) if sys.platform.startswith("linux") else [])
                used = sum(x for x in (_footprint(p) for p in pids) if x)
                if used > memory_bytes:
                    flags["mem"] = True
                    _kill(proc)
                    return
                stop.wait(0.02)

        watcher = threading.Thread(target=watch, daemon=True)
        watcher.start()
        try:
            proc.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            timed_out = True
            _kill(proc)
            proc.wait()
        finally:
            stop.set()
            watcher.join()
        mem_exceeded = flags["mem"]
        try:
            with open(out_path, "rb") as f:
                f.seek(max(0, os.path.getsize(out_path) - 6000))
                output = f.read().decode("utf-8", errors="replace")
        except OSError:
            output = ""
    output = output[-1500:]
    if timed_out:
        output = (output + "\ntimeout").strip()
    if mem_exceeded:
        output = (output + "\nMemoryError: sandbox memory limit exceeded").strip()
    ok = proc.returncode == 0 and not timed_out and not mem_exceeded
    res = Result(ok, "timeout" if timed_out and not output.strip() else output, proc.returncode, timed_out, mem_exceeded,
                 level, time.monotonic() - t0)
    return res if detailed else res.as_tuple()


def _kill(proc):
    try:
        os.killpg(proc.pid, signal.SIGKILL)
    except (ProcessLookupError, PermissionError, OSError):
        try:
            proc.kill()
        except OSError:
            pass


def cleanup_stale(max_age=3600):
    """Removes sandbox folders left by a killed engine (a kill -9 skips TemporaryDirectory's cleanup)."""
    base = tempfile.gettempdir()
    removed = 0
    for name in os.listdir(base):
        p = os.path.join(base, name)
        if name.startswith("oc-learn-") and not name.startswith("oc-learn-test-") and os.path.isdir(p):
            try:
                if time.time() - os.path.getmtime(p) > max_age:
                    shutil.rmtree(p, ignore_errors=True)
                    removed += 1
            except OSError:
                pass
    return removed


class Runner:
    """run_python with fixed settings, so the verification code does not pass limits around."""

    def __init__(self, timeout=DEFAULT_TIMEOUT, memory_mb=DEFAULT_MEMORY_MB, min_level="os"):
        self.timeout, self.memory_mb, self.min_level = timeout, memory_mb, min_level

    def check(self):
        level = detect_level()
        if LEVELS.index(level) < LEVELS.index(self.min_level):
            raise SandboxUnavailable(f"this machine offers sandbox level '{level}', the engine requires '{self.min_level}'. "
                                     + ("It needs a Linux kernel with Landlock (5.13 or newer, enabled in the kernel's "
                                        "LSM list) and seccomp, or a working bubblewrap (bwrap)."
                                        if sys.platform.startswith("linux") else ""))
        return level

    def run(self, code, timeout=None):
        return run_python(code, timeout or self.timeout, self.memory_mb, self.min_level)

    def passes(self, solution, tests, timeout=None):
        return self.run(solution + "\n\n" + tests + "\n", timeout)

    def filter_tests(self, solution, tests):
        return filter_tests(solution, tests, self)

    def mutation_score(self, solution, tests, limit=10):
        return mutation_score(solution, tests, limit, self)


# ---------------------------------------------------------------- ported from opencores-core/train/common.py

def filter_tests(solution, tests, runner):
    """Run each top-level test statement on its own. Returns (tests that pass, failed count, assert count)."""
    try:
        body = ast.parse(tests).body
    except SyntaxError:
        return None, 0, 0
    harness = (solution + "\n\nimport ast as _a, json as _j\n_src = " + repr(tests) + "\n_bad = []\n"
               "for _i, _n in enumerate(_a.parse(_src).body):\n"
               "    try:\n        exec(compile(_a.Module([_n], []), 't', 'exec'), globals())\n"
               "    except BaseException:\n        _bad.append(_i)\n"
               "print('@@' + _j.dumps(_bad))\n")
    ok, out = runner.run(harness)
    if not ok or "@@" not in out:
        return None, 0, 0
    try:
        bad = set(json.loads(out.rsplit("@@", 1)[1].strip()))
    except (json.JSONDecodeError, TypeError, ValueError):
        return None, 0, 0
    asserts = sum(isinstance(n, ast.Assert) for n in body)
    kept = [ast.get_source_segment(tests, n) for i, n in enumerate(body) if i not in bad]
    return "\n".join(k for k in kept if k), len(bad), asserts


_CMP = {ast.Lt: ast.LtE, ast.LtE: ast.Lt, ast.Gt: ast.GtE, ast.GtE: ast.Gt, ast.Eq: ast.NotEq, ast.NotEq: ast.Eq}
_BIN = {ast.Add: ast.Sub, ast.Sub: ast.Add, ast.Mult: ast.FloorDiv, ast.FloorDiv: ast.Mult, ast.Mod: ast.FloorDiv}
_BOOL = {ast.And: ast.Or, ast.Or: ast.And}


def _sites(tree):
    out = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Compare) and type(node.ops[0]) in _CMP:
            out.append(("cmp", node))
        elif isinstance(node, ast.BinOp) and type(node.op) in _BIN:
            out.append(("bin", node))
        elif isinstance(node, ast.BoolOp) and type(node.op) in _BOOL:
            out.append(("bool", node))
        elif isinstance(node, ast.Constant) and isinstance(node.value, int) and not isinstance(node.value, bool):
            out.append(("const", node))
        elif isinstance(node, ast.Return) and node.value is not None:
            out.append(("ret", node))
        elif isinstance(node, ast.If):
            out.append(("if", node))
    return out


def mutants(solution, limit=10, seed=0):
    """Small single-point edits of a correct solution. A good test suite fails on most of them."""
    try:
        n = len(_sites(ast.parse(solution)))
    except SyntaxError:
        return []
    order = list(range(n))
    random.Random(seed).shuffle(order)
    out, seen = [], {solution.strip()}
    for i in order:
        tree = ast.parse(solution)
        kind, node = _sites(tree)[i]
        if kind == "cmp":
            node.ops[0] = _CMP[type(node.ops[0])]()
        elif kind == "bin":
            node.op = _BIN[type(node.op)]()
        elif kind == "bool":
            node.op = _BOOL[type(node.op)]()
        elif kind == "const":
            node.value = node.value + 1
        elif kind == "ret":
            node.value = ast.Constant(value=None)
        elif kind == "if":
            node.test = ast.UnaryOp(op=ast.Not(), operand=node.test)
        try:
            src = ast.unparse(ast.fix_missing_locations(tree))
        except Exception:  # noqa: BLE001
            continue
        if src.strip() not in seen:
            seen.add(src.strip())
            out.append(src)
        if len(out) >= limit:
            break
    return out


def mutation_score(solution, tests, limit=10, runner=None):
    """Fraction of mutants the tests reject. None when the solution yields no mutants."""
    runner = runner or Runner(min_level="hook")
    ms = mutants(solution, limit)
    if not ms:
        return None
    killed = sum(0 if runner.passes(m, tests, timeout=6)[0] else 1 for m in ms)
    return killed / len(ms)
