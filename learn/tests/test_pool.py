"""The verified pool across generations (pool.py, DESIGN-V2 3.5) and the hand-off of accepted practice to the
verified-solution library."""
import os
import unittest

from .helpers import TempHome, quiet_env
from learn import pool
from learn.engine import Engine
from learn.jsonio import atomic_write_jsonl, read_json, read_jsonl
from learn.library import Library, default_path
from learn.sandbox import Runner
from learn.suite import Pack
from learn.testing import AREAS, CachingRunner, MockProvider, MockTrainer, make_mock_settings
from learn.verify import is_heldout

RUNNER = CachingRunner(Runner(min_level="hook"))
BASE = {a: 0.5 for a in AREAS}


def row(i, task=None, **kw):
    r = {"ok": True, "id": kw.pop("id", f"{i:08x}"), "task": task or f"Task number {i}: write a function f{i}(x).",
         "tests": "assert True", "solution": f"def f{i}(x):\n    return x",
         "attempts": [{"code": "def f(x): return x", "ok": True, "log": ""}] * 2, "source": "self"}
    r.update(kw)
    return r


def ids_not_heldout(n, percent=10, start=1000):
    out, i = [], start
    while len(out) < n:
        if not is_heldout(f"{i:08x}", percent):
            out.append(i)
        i += 1
    return out


class PoolUnit(unittest.TestCase):
    def setUp(self):
        self.h = TempHome(pack=False)
        self.p = self.h.paths

    def tearDown(self):
        self.h.cleanup()

    def test_add_dedupes_caps_and_keeps_newest(self):
        ids = ids_not_heldout(8)
        pool.add(self.p, [row(i) for i in ids[:5]], 10, cap=100, generation="gen-0001")
        newer = row(ids[0], task="  TASK number %d: write a function f%d(x). " % (ids[0], ids[0]), id=f"{ids[6]:08x}")
        res = pool.add(self.p, [newer] + [row(i) for i in ids[5:6]], 10, cap=100, generation="gen-0002")
        rows = pool.load(self.p)
        self.assertEqual(len(rows), 6)  # the same statement (case and spaces folded) kept once, the newest
        self.assertIn(newer["id"], {r["id"] for r in rows})
        self.assertNotIn(f"{ids[0]:08x}", {r["id"] for r in rows})
        self.assertEqual(res["rows"], 6)
        self.assertEqual({r["generation"] for r in rows}, {"gen-0001", "gen-0002"})
        pool.add(self.p, [row(i) for i in ids_not_heldout(20, start=5000)], 10, cap=10)
        rows = pool.load(self.p)
        self.assertEqual(len(rows), 10)
        self.assertTrue(all(int(r["id"], 16) >= 5000 for r in rows))  # the newest ten

    def test_heldout_failed_and_user_rows(self):
        held = next(i for i in range(10_000) if is_heldout(f"{i:08x}", 10))
        ok = ids_not_heldout(2)
        rows = [row(held), row(ok[0], heldout=True), row(ok[1], source="user"), {"ok": False, "id": "abc", "task": "x"}]
        pool.add(self.p, rows, 10)
        self.assertEqual([r["id"] for r in pool.load(self.p)], [f"{ok[1]:08x}"])
        pool.add(self.p, [], 10, keep_user=False)  # use_my_code_runs switched off: the user's rows go
        self.assertEqual(pool.load(self.p), [])

    def test_pending_is_folded_in(self):
        ids = ids_not_heldout(3)
        os.makedirs(self.p.memory, exist_ok=True)
        atomic_write_jsonl(pool.pending_path(self.p), [row(i) for i in ids[:2]])
        own = [row(ids[2])]
        rows, pooled = pool.training_rows(self.p, own, 10)
        self.assertEqual(pooled, 2)
        pool.add(self.p, own, 10)
        self.assertFalse(os.path.exists(pool.pending_path(self.p)))
        self.assertEqual(len(pool.load(self.p)), 3)

    def test_training_rows_never_leak_a_heldout_statement(self):
        ids = ids_not_heldout(3)
        pool.add(self.p, [row(i) for i in ids], 10)
        held_task = row(ids[0])["task"].upper()  # the same statement, practised again and held out this time
        own = [row(0, task=held_task, id="deadbeef", heldout=True)]
        rows, pooled = pool.training_rows(self.p, own, 10)
        self.assertEqual(pooled, 2)
        self.assertNotIn(f"{ids[0]:08x}", {r["id"] for r in rows})


class PoolEngine(unittest.TestCase):
    def setUp(self):
        self.h = TempHome(settings={}, per_area=24, min_items_per_area=10)
        self.env = quiet_env(self.h)
        self.env.__enter__()
        self.h.write_settings(make_mock_settings(BASE, tasks=4))

    def tearDown(self):
        self.env.__exit__()
        self.h.cleanup()

    def engine(self, cand=None):
        pack = Pack(self.h.paths.pack)
        return Engine(self.h.paths, provider=MockProvider(pack.suite() + pack.health(), BASE),
                      trainer=MockTrainer(cand or BASE), runner=RUNNER)

    def test_generations_accumulate_and_feed_the_library(self):
        self.engine().run()
        first = pool.load(self.h.paths)
        self.assertTrue(first)
        rep1 = read_json(os.path.join(self.h.paths.reports, "gen-0001.json"))
        self.assertEqual(rep1["data"]["pool_rows"], 0)
        self.assertEqual(rep1["pool"]["rows"], len(first))
        self.assertTrue(all(not r.get("heldout") for r in first))
        lib = Library(default_path(self.h.paths)).entries()
        self.assertTrue(lib)
        self.assertTrue(all(e["check"] == "practice" and e["source"] == "practice" for e in lib))
        self.engine().run()
        rep2 = read_json(os.path.join(self.h.paths.reports, "gen-0002.json"))
        # The mock proposes from a bank of four tasks, so gen 2 practises the same statements again: they are
        # not trained twice (dedup), and the pool keeps one row per statement.
        self.assertGreaterEqual(rep2["data"]["tasks"], 1)
        self.assertEqual(len({pool.norm_task(r["task"]) for r in pool.load(self.h.paths)}), len(pool.load(self.h.paths)))

    def test_pool_rows_are_trained_on(self):
        ids = ids_not_heldout(30)
        pool.add(self.h.paths, [row(i) for i in ids], 10)
        self.engine().run()
        rep = read_json(os.path.join(self.h.paths.reports, "gen-0001.json"))
        self.assertEqual(rep["data"]["pool_rows"], 30)
        self.assertGreaterEqual(rep["data"]["tasks"], 30)

    def test_pool_can_be_switched_off(self):
        pool.add(self.h.paths, [row(i) for i in ids_not_heldout(30)], 10)
        s = make_mock_settings(BASE, tasks=4)
        s["train"]["use_pool"] = False
        self.h.write_settings(s)
        self.engine().run()
        self.assertEqual(read_json(os.path.join(self.h.paths.reports, "gen-0001.json"))["data"]["pool_rows"], 0)

    def test_forget_deletes_the_pool_and_the_library(self):
        self.engine().run()
        self.assertTrue(os.path.exists(pool.path(self.h.paths)))
        code, out, p = self.h.cli("forget")
        self.assertEqual(code, 0, p.stderr)
        self.assertFalse(os.path.exists(pool.path(self.h.paths)))
        self.assertFalse(os.path.exists(default_path(self.h.paths)))
        self.assertEqual(read_jsonl(pool.path(self.h.paths)), [])


if __name__ == "__main__":
    unittest.main()
