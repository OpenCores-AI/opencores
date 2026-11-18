"""Kill and resume. A reference generation runs uninterrupted through the CLI (a real process with the mock
model and trainer). Then, for every kind of step the engine records (every phase boundary, the first, a
middle and the last of each repeated unit, and each sub-step of adoption and cleanup), a fresh state folder
runs until the process dies at that exact point (os._exit, as abrupt as kill -9), then runs again. The
result must equal the reference: same decision, same scores, same data counts, a valid history with one
entry, no work folder or hand-over left behind. A second test kills the process with SIGKILL at random
moments until the generation is done."""
import os
import random
import signal
import subprocess
import sys
import time
import unittest

from .helpers import APP_DIR, TempHome
from learn.jsonio import read_json
from learn.registry import Registry
from learn.testing import AREAS, make_mock_settings

BASE = {**{a: 0.6 for a in AREAS}, "coding": 0.3}
CAND = {**BASE, "coding": 1.0}
PER_AREA = 16


def new_home(hooks_log=None):
    s = make_mock_settings(BASE, CAND, tasks=3, hooks_log=hooks_log)
    s["mock"]["solve_skill"] = 0.95
    return TempHome(settings=s, per_area=PER_AREA, min_items_per_area=10)


def summary(h):
    reg = Registry(h.paths)
    # Generation 1 only: a crash after its final save leaves it complete, and the next run rightly starts
    # generation 2 (which, with the same mock candidate, is equal to the current model and rejected).
    hist = [e for e in reg.history.entries() if e.get("generation") == "gen-0001"]
    rep = read_json(os.path.join(h.paths.reports, "gen-0001.json")) or {}
    return {"kinds": [e["kind"] for e in hist], "generations": [e["generation"] for e in hist],
            "scores": [e.get("scores") for e in hist], "adopt": [(e.get("decision") or {}).get("adopt") for e in hist],
            "active": reg.active().get("generation"), "history_ok": reg.history.verify()["ok"],
            "practice": rep.get("practice"), "data": rep.get("data"), "outcome": rep.get("outcome"),
            "work_left": os.path.exists(h.paths.p("work", "gen-0001")), "handover": os.path.exists(h.paths.handover),
            "state": read_json(h.paths.state)}


class Restart(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        h = new_home()
        trace = os.path.join(h.dir, "trace.txt")
        code, out, p = h.cli("run", OPENCORES_LEARN_TRACE=trace)
        assert code == 0 and out["status"] == "finished", p.stdout + p.stderr
        cls.reference = summary(h)
        with open(trace) as f:
            cls.trace = [line.strip() for line in f if line.strip()]
        h.cleanup()

    def test_reference_is_an_adoption(self):
        self.assertEqual(self.reference["kinds"], ["adopt"])
        self.assertEqual(self.reference["active"], "gen-0001")

    def crash_points(self):
        last = {}
        for t in self.trace:
            name, _, k = t.partition("@")
            last[name] = max(last.get(name, 0), int(k))
        points = []
        for name, n in last.items():
            for k in sorted({1, (n + 1) // 2, n}):
                points.append(f"{name}@{k}")
        return points

    def test_crash_at_every_step(self):
        points = self.crash_points()
        print(f"\n  crash points: {len(points)}: {', '.join(points)}", file=sys.stderr)
        self.assertGreaterEqual(len(points), 25)
        for point in points:
            with self.subTest(point=point):
                h = new_home(hooks_log=None)
                try:
                    code, _out, p = h.cli("run", OPENCORES_LEARN_CRASH_AT=point)
                    self.assertEqual(code, 77, f"{point}: did not crash ({code}) {p.stderr[-300:]}")
                    for _ in range(3):  # a train failure or a pause may need another window; normally one
                        code, out, p = h.cli("run")
                        if out and out["status"] == "finished":
                            break
                    self.assertEqual(out["status"], "finished", f"{point}: {p.stdout[-300:]} {p.stderr[-300:]}")
                    got = summary(h)
                    for k in ("kinds", "generations", "scores", "adopt", "active", "history_ok", "practice", "data",
                              "outcome", "work_left", "handover"):
                        self.assertEqual(got[k], self.reference[k], f"{point}: {k}")
                finally:
                    h.cleanup()

    def test_random_sigkill(self):
        rng = random.Random(5)
        h = new_home()
        try:
            kills = 0
            for _ in range(60):
                proc = subprocess.Popen([sys.executable, "-m", "learn", "--json", "run"], cwd=APP_DIR, env=h.env(),
                                        stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
                try:
                    out, _err = proc.communicate(timeout=rng.uniform(0.3, 2.5))
                    if '"finished"' in out:
                        break
                except subprocess.TimeoutExpired:
                    proc.send_signal(signal.SIGKILL)
                    proc.communicate()
                    kills += 1
            else:
                self.fail("did not finish")
            print(f"\n  random SIGKILL test: killed {kills} times before the generation finished", file=sys.stderr)
            got = summary(h)
            for k in ("kinds", "scores", "adopt", "active", "history_ok", "practice", "data", "outcome", "work_left"):
                self.assertEqual(got[k], self.reference[k], k)
            self.assertGreater(kills, 0)
        finally:
            h.cleanup()

    def test_sigterm_gives_the_model_back(self):
        """A polite stop (app, logout, `learn pause`) during training restarts the model server."""
        log_dir = TempHome(pack=False)
        hooks_log = os.path.join(log_dir.dir, "hooks.log")
        s = make_mock_settings(BASE, CAND, tasks=3, hooks_log=hooks_log)
        s["mock"]["steps"] = 10_000_000  # training that never ends by itself
        s["mock"]["solve_skill"] = 0.95
        h = TempHome(settings=s, per_area=PER_AREA, min_items_per_area=10)
        try:
            # The mock preset never asks for the hand-over; this child process patches it to, as on an 8 GB Mac.
            proc = subprocess.Popen([sys.executable, "-c",
                                     "import sys, learn.presets as p\n"
                                     "orig = p.choose\n"
                                     "def c(*a, **k):\n    r = orig(*a, **k); r['stop_serving'] = True; return r\n"
                                     "p.choose = c\n"
                                     "from learn.cli import main\nsys.exit(main(['--json', 'run']))"],
                                    cwd=APP_DIR, env=h.env(), stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            deadline = time.time() + 120
            while time.time() < deadline and not os.path.exists(h.paths.handover):
                time.sleep(0.2)
            self.assertTrue(os.path.exists(h.paths.handover), "the engine never stopped the model for training")
            time.sleep(1)
            proc.send_signal(signal.SIGTERM)
            out, err = proc.communicate(timeout=60)
            self.assertFalse(os.path.exists(h.paths.handover), err[-500:])
            with open(hooks_log) as f:
                calls = f.read().split()
            self.assertEqual(calls, ["stop_serving", "start_serving"])
            self.assertEqual(read_json(h.paths.state)["phase"], "train")
        finally:
            h.cleanup()
            log_dir.cleanup()


if __name__ == "__main__":
    unittest.main()
