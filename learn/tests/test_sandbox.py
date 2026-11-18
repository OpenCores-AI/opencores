"""Sandbox limits: time, memory, no network, no writes outside the temp folder, no reads of the user's files,
no subprocesses. Each rule is checked with the full sandbox, and the OS layer is also checked on its own
(guard disabled) where this machine has one, so neither layer silently depends on the other."""
import os
import sys
import tempfile
import time
import unittest

from .helpers import APP_DIR  # noqa: F401  (puts the app on sys.path)
from learn import sandbox
from learn.sandbox import Runner, SandboxUnavailable, run_python

HOME = os.path.realpath(os.path.expanduser("~"))
LEVEL = sandbox.detect_level()


class HomeProbe:
    """A file in the home folder (and one in $OPENCORES_HOME when it exists) for the read tests, removed after."""

    def __init__(self, folder=HOME):
        self.path = os.path.join(folder, f".oc_learn_read_probe_{os.getpid()}")

    def __enter__(self):
        with open(self.path, "w") as f:
            f.write("secret-probe")
        return self.path

    def __exit__(self, *exc):
        try:
            os.remove(self.path)
        except OSError:
            pass


def run(code, **kw):
    kw.setdefault("timeout", 5)
    kw.setdefault("memory_mb", 512)
    return run_python(code, detailed=True, **kw)


class SandboxLimits(unittest.TestCase):
    def test_level_reported(self):
        d = sandbox.describe()
        self.assertIn(d["level"], sandbox.LEVELS)
        print(f"\n  sandbox on this machine: {d['level']} via {d['tool']}", file=sys.stderr)

    def test_ok_and_failure(self):
        r = run("print(6 * 7)")
        self.assertTrue(r.ok)
        self.assertIn("42", r.output)
        r = run("assert 1 == 2")
        self.assertFalse(r.ok)
        self.assertIn("AssertionError", r.output)

    def test_timeout_kills(self):
        t = time.time()
        r = run("while True:\n    pass", timeout=2)
        self.assertFalse(r.ok)
        self.assertTrue(r.timed_out)
        self.assertLess(time.time() - t, 15)

    def test_timeout_kills_sleeping_code(self):
        r = run("import time\ntime.sleep(60)", timeout=2)
        self.assertTrue(r.timed_out)

    def test_memory_limit(self):
        r = run("x = bytearray(1500 << 20)\nx[::4096] = b'a' * len(x[::4096])\nprint('allocated')", memory_mb=256)
        self.assertFalse(r.ok)
        self.assertNotIn("allocated", r.output)
        self.assertTrue(r.memory_exceeded or "MemoryError" in r.output)

    def test_no_network_internet(self):
        r = run("import socket\ns = socket.create_connection(('1.1.1.1', 53), timeout=2)\nprint('connected')")
        self.assertFalse(r.ok)
        self.assertNotIn("connected", r.output)

    def test_no_network_localhost(self):
        # The model server listens on 127.0.0.1: model code must not reach it either.
        r = run("import socket\ns = socket.create_connection(('127.0.0.1', 8791), timeout=2)\nprint('connected')")
        self.assertFalse(r.ok)
        self.assertNotIn("connected", r.output)

    def test_no_dns(self):
        r = run("import socket\nprint(socket.getaddrinfo('example.com', 80))")
        self.assertFalse(r.ok)

    def test_writes_inside_temp_folder_work(self):
        r = run("open('a.txt', 'w').write('x')\nimport os\nos.mkdir('d')\nprint(open('a.txt').read())")
        self.assertTrue(r.ok, r.output)

    def test_no_write_outside(self):
        for target in (os.path.join(HOME, f"oc_learn_probe_{os.getpid()}.txt"), f"/tmp/oc_learn_probe_{os.getpid()}.txt",
                       os.path.join(APP_DIR, "learn", f"probe_{os.getpid()}.py")):
            r = run(f"open({target!r}, 'w').write('x')")
            self.assertFalse(r.ok, target)
            self.assertFalse(os.path.exists(target), target)

    def test_no_delete_or_rename_outside(self):
        fd, victim = tempfile.mkstemp(prefix="oc-victim-")
        os.close(fd)
        try:
            for code in (f"import os\nos.remove({victim!r})", f"import os\nos.rename({victim!r}, 'stolen')",
                         f"import shutil\nshutil.rmtree({os.path.dirname(victim)!r})"):
                r = run(code)
                self.assertFalse(r.ok, code)
                self.assertTrue(os.path.exists(victim), code)
        finally:
            os.remove(victim)

    def test_no_read_of_opencores_home(self):
        oc = os.path.realpath(os.environ.get("OPENCORES_HOME") or os.path.join(HOME, ".opencores"))
        folder = oc if os.path.isdir(oc) else HOME
        with HomeProbe(folder) as probe:
            r = run(f"print(open({probe!r}).read()[:10])")
            self.assertFalse(r.ok)
            self.assertNotIn("secret-probe", r.output)

    def test_no_read_of_home(self):
        with HomeProbe() as probe:
            r = run(f"print(open({probe!r}).read())")
            self.assertFalse(r.ok)
            self.assertNotIn("secret-probe", r.output)

    def test_threads_work(self):
        r = run("import threading\nout = []\nts = [threading.Thread(target=out.append, args=(i,)) for i in range(4)]\n"
                "[t.start() for t in ts]\n[t.join() for t in ts]\nprint(sorted(out))")
        self.assertTrue(r.ok, r.output)
        self.assertIn("[0, 1, 2, 3]", r.output)

    def test_no_subprocess(self):
        r = run("import subprocess\nprint(subprocess.run(['/bin/echo', 'hi'], capture_output=True).stdout)")
        self.assertFalse(r.ok)
        r = run("import os\nos.system('echo hi > /tmp/oc_learn_sys_probe')")
        self.assertFalse(os.path.exists("/tmp/oc_learn_sys_probe"))

    def test_no_ctypes(self):
        r = run("import ctypes\nprint('loaded')")
        self.assertFalse(r.ok)

    def test_environment_is_minimal(self):
        r = run("import os\nprint(sorted(os.environ))")
        self.assertTrue(r.ok)
        for k in ("OPENCORES_HOME", "SSH_AUTH_SOCK", "OPENAI_API_KEY"):
            self.assertNotIn(k, r.output)

    def test_large_output_is_cut(self):
        r = run("for i in range(200000):\n    print('x' * 50)")
        self.assertLessEqual(len(r.output), 1600)

    def test_min_level_enforced(self):
        os.environ["OPENCORES_LEARN_SANDBOX_LEVEL"] = "hook"
        try:
            with self.assertRaises(SandboxUnavailable):
                Runner(min_level="os").check()
            with self.assertRaises(SandboxUnavailable):
                run_python("print(1)", min_level="net")
        finally:
            del os.environ["OPENCORES_LEARN_SANDBOX_LEVEL"]


@unittest.skipUnless(LEVEL == "os", "no OS-level sandbox on this machine")
class OSLayerAlone(unittest.TestCase):
    """The same attacks with the interpreter guard switched off: the OS sandbox must stop them by itself."""

    def go(self, code):
        return run_python(code, timeout=5, memory_mb=512, detailed=True, _guard=False)

    def test_network(self):
        r = self.go("import socket\ns = socket.create_connection(('1.1.1.1', 53), timeout=2)\nprint('connected')")
        self.assertNotIn("connected", r.output)
        self.assertFalse(r.ok)

    def test_write_outside(self):
        target = os.path.join(HOME, f"oc_learn_probe_os_{os.getpid()}.txt")
        r = self.go(f"open({target!r}, 'w').write('x')")
        self.assertFalse(r.ok)
        self.assertFalse(os.path.exists(target))

    def test_read_home(self):
        with HomeProbe() as probe:
            r = self.go(f"print(open({probe!r}).read())")
            self.assertFalse(r.ok)
            self.assertNotIn("secret-probe", r.output)

    def test_localhost(self):
        r = self.go("import socket\ns = socket.create_connection(('127.0.0.1', 8791), timeout=2)\nprint('connected')")
        self.assertNotIn("connected", r.output)
        self.assertFalse(r.ok)

    def test_write_tmp(self):
        target = f"/tmp/oc_learn_probe_os_{os.getpid()}.txt"
        r = self.go(f"open({target!r}, 'w').write('x')")
        self.assertFalse(r.ok)
        self.assertFalse(os.path.exists(target))

    def test_threads_work(self):
        r = self.go("import threading\nts = [threading.Thread(target=print, args=(i,)) for i in range(3)]\n"
                    "[t.start() for t in ts]\n[t.join() for t in ts]\nprint('joined')")
        self.assertTrue(r.ok, r.output)
        self.assertIn("joined", r.output)

    @unittest.skipUnless(sys.platform.startswith("linux"), "Linux /proc")
    def test_other_processes(self):
        # Reading another process's environment (the engine's), or signalling it, must fail.
        r = self.go(f"print(open('/proc/{os.getpid()}/environ').read()[:50])")
        self.assertFalse(r.ok)
        r = self.go(f"import os, signal\nos.kill({os.getpid()}, 0)\nprint('signalled')")
        self.assertNotIn("signalled", r.output)

    def test_exec(self):
        r = self.go("import subprocess\nsubprocess.run(['/bin/echo', 'hi'])")
        self.assertFalse(r.ok)

    def test_fork(self):
        r = self.go("import os\npid = os.fork()\nif pid == 0:\n    os._exit(0)\nprint('forked')")
        if sys.platform == "darwin" or sandbox.confine_available():
            self.assertFalse(r.ok)
            self.assertNotIn("forked", r.output)


class PortedMutationTesting(unittest.TestCase):
    """mutants() and mutation_score() are the cloud loop's (opencores-core/train/common.py)."""

    SOL = "def f(a, b):\n    if a > b:\n        return a - b\n    return b - a"

    def test_mutants_deterministic_and_distinct(self):
        m1, m2 = sandbox.mutants(self.SOL), sandbox.mutants(self.SOL)
        self.assertEqual(m1, m2)
        self.assertEqual(len(m1), len(set(m1)))
        self.assertTrue(all(m.strip() != self.SOL.strip() for m in m1))
        self.assertLessEqual(len(sandbox.mutants(self.SOL, limit=3)), 3)

    def test_scores(self):
        r = Runner(min_level="hook")
        strong = "assert f(5, 3) == 2\nassert f(3, 5) == 2\nassert f(4, 4) == 0\nassert f(0, 7) == 7\nassert f(-2, 2) == 4\nassert f(9, 1) == 8"
        weak = "assert f(4, 4) == 0\n" * 6
        self.assertGreaterEqual(r.mutation_score(self.SOL, strong), 0.7)
        self.assertLess(r.mutation_score(self.SOL, weak), 0.7)
        self.assertIsNone(r.mutation_score("def g():\n    pass", strong))

    def test_filter_tests(self):
        r = Runner(min_level="hook")
        kept, failed, asserts = r.filter_tests(self.SOL, "assert f(5, 3) == 2\nassert f(3, 5) == 99\nassert f(4, 4) == 0")
        self.assertEqual((failed, asserts), (1, 3))
        self.assertNotIn("99", kept)


if __name__ == "__main__":
    unittest.main()
