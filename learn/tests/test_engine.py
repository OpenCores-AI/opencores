"""Full generations with a mock model and a mock trainer: adoption, rejection, regression, automatic rollback,
skipped generations, conditions, budget, dry run, the hand-over hooks, and the user's own runs."""
import json
import os
import sqlite3
import time
import unittest
from unittest import mock

from .helpers import APP_SCHEMA, TempHome, quiet_env
from learn import presets
from learn.engine import Engine
from learn.jsonio import FileLock, read_json, read_jsonl
from learn.model import ModelError
from learn.registry import Registry
from learn.sandbox import Runner
from learn.suite import Pack
from learn.testing import AREAS, CachingRunner, MockProvider, MockTrainer, make_mock_settings

BASE = {a: 0.5 for a in AREAS}
RUNNER = CachingRunner(Runner(min_level="hook"))


def better(**d):
    return {**BASE, **d}


class EngineCase(unittest.TestCase):
    per_area = 24

    def setUp(self):
        self.h = TempHome(settings={}, per_area=self.per_area, min_items_per_area=10)
        self.hooks_log = os.path.join(self.h.dir, "hooks.log")
        self.env = quiet_env(self.h)
        self.env.__enter__()

    def tearDown(self):
        self.env.__exit__()
        self.h.cleanup()

    def settings(self, **over):
        s = make_mock_settings(BASE, hooks_log=self.hooks_log, tasks=over.pop("tasks", 4))
        for k, v in over.items():
            if isinstance(v, dict) and isinstance(s.get(k), dict):
                s[k].update(v)
            else:
                s[k] = v
        self.h.write_settings(s)

    def engine(self, candidate=None, healthy=True, trainer=None, base=BASE):
        pack = Pack(self.h.paths.pack)
        provider = MockProvider(pack.suite() + pack.health(), base)
        return Engine(self.h.paths, provider=provider, trainer=trainer or MockTrainer(candidate or BASE, healthy), runner=RUNNER)

    def hooks(self):
        try:
            with open(self.hooks_log) as f:
                return f.read().split()
        except FileNotFoundError:
            return []


class Generations(EngineCase):
    def test_clear_gain_is_adopted(self):
        self.settings()
        res = self.engine(better(coding=0.97)).run()
        self.assertEqual(res["status"], "finished")
        self.assertEqual(res["outcome"], "adopted")
        reg = Registry(self.h.paths)
        self.assertEqual(reg.active()["generation"], "gen-0001")
        hist = reg.history.entries()
        self.assertEqual([e["kind"] for e in hist], ["adopt"])
        rec = hist[0]
        self.assertGreater(rec["scores"]["coding"]["after"], rec["scores"]["coding"]["before"])
        for k in ("adapter", "suite", "engine", "train_data"):
            self.assertTrue(rec["hashes"][k], k)
        self.assertTrue(reg.history.verify()["ok"])
        self.assertFalse(os.path.exists(self.h.paths.work("gen-0001")))
        rep = read_json(os.path.join(self.h.paths.reports, "gen-0001.json"))
        self.assertEqual(rep["outcome"], "adopted")
        self.assertTrue(rep["decision"]["adopt"])
        self.assertTrue(os.listdir(self.h.paths.evals))

    def test_equal_candidate_is_rejected(self):
        self.settings()
        res = self.engine(BASE).run()
        self.assertEqual(res["outcome"], "rejected")
        reg = Registry(self.h.paths)
        self.assertIsNone(reg.active()["generation"])
        self.assertEqual(reg.stored(), [])
        self.assertEqual([e["kind"] for e in reg.history.entries()], ["reject"])

    def test_gain_with_regression_is_rejected(self):
        self.settings()
        res = self.engine(better(coding=0.97, math=0.3)).run()
        self.assertEqual(res["outcome"], "rejected")
        rec = Registry(self.h.paths).history.entries()[0]
        self.assertIn("worse on math", " ".join(rec["decision"]["reasons"]))

    def test_unhealthy_adoption_rolls_back(self):
        self.settings()
        res = self.engine(better(coding=0.97), healthy=False).run()
        self.assertEqual(res["outcome"], "auto_rollback")
        reg = Registry(self.h.paths)
        self.assertIsNone(reg.active()["generation"])
        self.assertEqual([e["kind"] for e in reg.history.entries()], ["adopt", "auto_rollback"])

    def test_second_generation_builds_on_the_first(self):
        # Gen 2 gains on maths, which code practice does not target: with the target-area rule (default) that is
        # not a reason to adopt (test_target_area_rule below); this test checks the build-on mechanics with the
        # older any-area rule, which stays available as gate.target_area = false.
        self.settings(gate={"target_area": False})
        self.engine(better(coding=0.97)).run()
        cache_before = sorted(os.listdir(self.h.paths.evals))
        mtimes = {f: os.path.getmtime(os.path.join(self.h.paths.evals, f)) for f in cache_before}
        res = self.engine(better(coding=0.97, math=0.97)).run()
        self.assertEqual(res["generation"], "gen-0002")
        self.assertEqual(res["outcome"], "adopted")
        reg = Registry(self.h.paths)
        self.assertEqual(reg.active()["generation"], "gen-0002")
        self.assertEqual(reg.history.entries()[-1]["from_generation"], "gen-0001")
        for f, t in mtimes.items():  # the current model's results were reused, not recomputed
            self.assertEqual(os.path.getmtime(os.path.join(self.h.paths.evals, f)), t)
        self.assertEqual(reg.rollback("previous")["generation"], "gen-0001")

    def test_not_enough_practice_is_carried_over(self):
        # The carry-over is the verified pool now (pool.py): a skipped generation's rows are trained on next time.
        self.settings(train={"min_examples": 10_000})
        res = self.engine(better(coding=0.97)).run()
        self.assertEqual(res["outcome"], "skipped")
        pooled = read_jsonl(os.path.join(self.h.paths.memory, "verified.jsonl"))
        self.assertTrue(pooled)
        self.assertFalse(any(r.get("heldout") for r in pooled))
        self.assertEqual([e["kind"] for e in Registry(self.h.paths).history.entries()], ["skipped"])
        self.settings(train={"min_examples": 1})
        res = self.engine(better(coding=0.97)).run()
        self.assertEqual(res["generation"], "gen-0002")
        rep = read_json(os.path.join(self.h.paths.reports, "gen-0002.json"))
        self.assertGreaterEqual(rep["data"]["tasks"], len({r["id"] for r in pooled}))
        self.assertFalse(os.path.exists(os.path.join(self.h.paths.memory, "pending.jsonl")))

    def test_target_area_rule(self):
        # Code practice targets coding: a maths-only gain is not "better"; the record says why, honestly.
        self.settings()
        res = self.engine(better(math=0.97)).run()
        self.assertEqual(res["outcome"], "rejected")
        rec = Registry(self.h.paths).history.entries()[0]
        self.assertEqual(rec["decision"]["target_area"], "coding")
        self.assertIn("not better on coding", " ".join(rec["decision"]["reasons"]))
        self.assertEqual(rec["decision"]["params"]["mode"], "target")
        for a in ("coding", "math", "instruction", "test_writing"):
            self.assertIn(rec["scores"][a]["status"], ("better", "worse", "too_few_changes", "no_detectable_change"))
            self.assertIsInstance(rec["scores"][a]["detects_points"], float)
            self.assertTrue(rec["scores"][a]["status_text"])

    def test_training_failure_twice_ends_the_generation(self):
        self.settings()
        e = self.engine(trainer=MockTrainer(fail=True))
        self.assertEqual(e.run()["status"], "paused")
        res = self.engine(trainer=MockTrainer(fail=True)).run()
        self.assertEqual(res["outcome"], "train_failed")
        self.assertEqual([x["kind"] for x in Registry(self.h.paths).history.entries()], ["train_failed"])

    def test_failed_tasks_seed_the_next_generation(self):
        self.settings()
        self.engine(BASE, base={**BASE}).run()
        failed = read_jsonl(os.path.join(self.h.paths.memory, "failed.jsonl"))
        if failed:  # only when an accepted exercise had a pass rate <= 0.5
            self.engine(BASE).run()
            rep = read_json(os.path.join(self.h.paths.reports, "gen-0002.json"))
            self.assertGreaterEqual(rep["practice"]["failed_seeds"], 1)


class Failures(EngineCase):
    def test_model_server_down_is_reported_and_resumed(self):
        self.settings()
        e = self.engine(better(coding=0.97))

        class Down:
            def current(self, active):
                raise ModelError("connection refused")

            served = current

        e.provider = Down()
        res = e.run()
        self.assertEqual(res["status"], "error")
        self.assertEqual(res["phase"], "practice")
        self.assertEqual(read_json(self.h.paths.state)["phase"], "practice")
        self.assertEqual(self.engine(better(coding=0.97)).run()["outcome"], "adopted")


class Conditions(EngineCase):
    def test_waits_for_conditions(self):
        cases = [({"OPENCORES_BATTERY": "80,battery"}, {}, "on_battery"),
                 ({"OPENCORES_LEARN_IDLE_SECONDS": "5"}, {}, "busy_input"),
                 ({}, {"enabled": False}, "off"),
                 ({}, {"paused": True}, "paused")]
        for env, over, code in cases:
            self.settings(**over)
            old = {k: os.environ.get(k) for k in env}
            os.environ.update(env)
            try:
                res = self.engine().run()
            finally:
                for k, v in old.items():
                    os.environ[k] = v
            self.assertEqual(res["status"], "waiting", code)
            self.assertIn(code, [r["code"] for r in res["reasons"]])
            self.assertFalse(os.path.exists(self.h.paths.state), code)

    def test_low_power_mode(self):
        self.settings()
        with open(os.path.join(self.h.home, "config.json"), "w") as f:
            json.dump({"lowPower": True}, f)
        res = self.engine().run(ignore_idle=True)
        self.assertEqual(res["status"], "waiting")
        self.assertIn("low_power", [r["code"] for r in res["reasons"]])

    def test_now_ignores_idle_but_not_power(self):
        self.settings()
        os.environ["OPENCORES_LEARN_IDLE_SECONDS"] = "5"
        os.environ["OPENCORES_BATTERY"] = "50,battery"
        res = self.engine().run(ignore_idle=True)
        self.assertEqual(res["status"], "waiting")
        self.assertEqual([r["code"] for r in res["reasons"]], ["on_battery"])
        os.environ["OPENCORES_BATTERY"] = "100,ac"
        self.assertEqual(self.engine().run(ignore_idle=True)["status"], "finished")

    def test_daily_budget(self):
        self.settings(max_minutes_per_day=1)
        with open(self.h.paths.usage, "w") as f:
            json.dump({time.strftime("%Y-%m-%d"): 120}, f)
        res = self.engine().run()
        self.assertEqual(res["status"], "waiting")
        self.assertIn("budget", [r["code"] for r in res["reasons"]])

    def test_dry_run_has_no_side_effects(self):
        self.settings()
        before = sorted(os.listdir(self.h.paths.root))
        res = self.engine().run(dry_run=True)
        self.assertEqual(res["status"], "dry-run")
        self.assertTrue(res["would_run"])
        self.assertIn("practice_minutes", res["estimates"])
        self.assertEqual(sorted(os.listdir(self.h.paths.root)), before)

    def test_busy(self):
        self.settings()
        lock = FileLock(self.h.paths.lock).acquire()
        try:
            self.assertEqual(self.engine().run()["status"], "busy")
        finally:
            lock.release()

    def test_tampered_pack_stops_the_engine(self):
        self.settings()
        e = self.engine()
        suite = os.path.join(self.h.paths.pack, "suite.jsonl")
        os.chmod(self.h.paths.pack, 0o700)
        os.chmod(suite, 0o600)
        with open(suite, "a") as f:
            f.write(json.dumps({"id": "x", "area": "coding", "kind": "math_answer", "prompt": "p", "answer": "1"}) + "\n")
        res = e.run()
        self.assertEqual(res["status"], "error")
        self.assertIn("changed", res["error"])

    def test_pack_is_read_only(self):
        self.assertFalse(os.access(os.path.join(self.h.paths.pack, "suite.jsonl"), os.W_OK))


class Splitting(EngineCase):
    def test_time_limit_splits_a_generation(self):
        self.settings()
        e = self.engine(better(coding=0.97))
        runs = 0
        while True:
            runs += 1
            res = self.engine(better(coding=0.97)).run(max_minutes=1e-6)  # one work unit per run
            if res["status"] == "finished":
                break
            self.assertEqual(res["status"], "paused")
            self.assertLess(runs, 400)
        self.assertGreater(runs, 20)
        self.assertEqual(res["outcome"], "adopted")
        self.assertTrue(Registry(self.h.paths).history.verify()["ok"])
        del e

    def test_handover_hooks_around_training(self):
        self.settings()
        real = presets.choose

        def with_stop(backend, size_b, mem_gb=None):
            p = real(backend, size_b, mem_gb)
            p["stop_serving"] = True
            return p

        with mock.patch("learn.engine.presets.choose", with_stop):
            res = self.engine(better(coding=0.97)).run()
        self.assertEqual(res["outcome"], "adopted")
        calls = self.hooks()
        self.assertEqual(calls[0], "stop_serving")
        self.assertIn("start_serving", calls)
        self.assertFalse(os.path.exists(self.h.paths.handover))
        # stop for training, start after evaluation; then a reload (stop+start) for the adopted adapter
        self.assertEqual(calls.count("stop_serving"), calls.count("start_serving"))

    def test_recover_after_a_killed_engine(self):
        self.settings()
        with open(self.h.paths.handover, "w") as f:
            json.dump({"pid": 999999, "since": 0, "reason": "train"}, f)
        e = self.engine()
        self.assertTrue(e.serving.recover())
        self.assertEqual(self.hooks(), ["start_serving"])
        self.assertFalse(os.path.exists(self.h.paths.handover))


class UserRuns(EngineCase):
    def make_db(self):
        db = os.path.join(self.h.home, "opencores.db")
        con = sqlite3.connect(db)
        con.executescript(APP_SCHEMA)
        now = int(time.time() * 1000) - 3600_000
        con.execute("INSERT INTO chats (id, title, created_at, updated_at) VALUES ('c', 't', ?, ?)", (now, now))
        con.execute("INSERT INTO messages (id, chat_id, role, content, created_at) VALUES ('u', 'c', 'user', 'MY PRIVATE REQUEST about my bank account', ?)", (now,))
        steps = [{"type": "python", "input": "print(1/0)", "output": "ZeroDivisionError", "error": True},
                 {"type": "python", "input": "print(1)", "output": "1", "error": False}]
        con.execute("INSERT INTO messages (id, chat_id, role, content, steps, created_at) VALUES ('a', 'c', 'assistant', 'ok', ?, ?)",
                    (json.dumps(steps), now + 1))
        con.commit()
        con.close()

    def test_user_runs_seed_practice_and_stay_local(self):
        self.make_db()
        self.settings()
        res = self.engine(better(coding=0.97)).run()
        rep = read_json(os.path.join(self.h.paths.reports, f"{res['generation']}.json"))
        self.assertEqual(rep["practice"]["user_seeds"], 1)
        # The request text is not kept anywhere once the generation is done.
        for root, _d, files in os.walk(self.h.paths.root):
            for f in files:
                with open(os.path.join(root, f), "rb") as fh:
                    self.assertNotIn(b"MY PRIVATE REQUEST", fh.read(), f)

    def test_opt_out(self):
        self.make_db()
        self.settings(use_my_code_runs=False)
        res = self.engine(better(coding=0.97)).run()
        rep = read_json(os.path.join(self.h.paths.reports, f"{res['generation']}.json"))
        self.assertEqual(rep["practice"]["user_seeds"], 0)
        self.assertEqual(rep["sources"]["user"], 0)


if __name__ == "__main__":
    unittest.main()
