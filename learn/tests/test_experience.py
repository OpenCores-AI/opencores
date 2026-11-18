"""The read-only experience query, against a temporary database with the app's schema and synthetic rows."""
import json
import os
import sqlite3
import tempfile
import time
import unittest

from .helpers import APP_SCHEMA, rmtree
from learn import experience
from learn.prompts import from_user

NOW = int(time.time() * 1000)


def step(code, error, output=""):
    return {"type": "python", "label": "Running Python", "input": code, "output": output, "error": error, "startedAt": NOW, "ms": 5}


def make_db(path):
    con = sqlite3.connect(path)
    con.executescript(APP_SCHEMA)
    con.execute("PRAGMA journal_mode=WAL")  # as the app

    def chat(cid, user_text, steps, t, extra_user_before=None):
        con.execute("INSERT INTO chats (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)", (cid, "t", t, t))
        if extra_user_before:
            con.execute("INSERT INTO messages (id, chat_id, role, content, created_at) VALUES (?, ?, 'user', ?, ?)",
                        (cid + "-u0", cid, extra_user_before, t - 50))
        con.execute("INSERT INTO messages (id, chat_id, role, content, created_at) VALUES (?, ?, 'user', ?, ?)",
                    (cid + "-u", cid, user_text, t - 10))
        con.execute("INSERT INTO messages (id, chat_id, role, content, steps, created_at) VALUES (?, ?, 'assistant', 'done', ?, ?)",
                    (cid + "-a", cid, json.dumps(steps), t))

    chat("c-fixed", "sum the numbers in a csv string", [step("x = int('a')", True, "ValueError: bad"), step("print(sum([1, 2]))", False, "3")], NOW - 5000,
         extra_user_before="older question in the same chat")
    chat("c-failed", "parse this date format", [step("import datetim", True, "ModuleNotFoundError"), step("import datetim2", True, "ModuleNotFoundError")], NOW - 4000)
    chat("c-ok", "print the first ten primes", [step("print([2,3,5,7])", False, "[2, 3, 5, 7]")], NOW - 3000)
    chat("c-research", "what is the weather", [{"type": "search", "label": "s", "input": "weather", "output": "3 results"}], NOW - 2000)
    chat("c-old", "a very old request", [step("print(1)", False, "1")], NOW - 200 * 86400_000)
    chat("c-empty", "empty code", [step("   ", False, "")], NOW - 1000)
    con.commit()
    con.close()


class ExperienceQuery(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.db = os.path.join(self.dir, "opencores.db")
        make_db(self.db)

    def tearDown(self):
        rmtree(self.dir)

    def test_classification_and_order(self):
        seeds = experience.user_seeds(self.db, days=90, limit=10, now_ms=NOW)
        self.assertEqual([s["outcome"] for s in seeds], ["fixed", "failed", "ok"])
        fixed = seeds[0]
        self.assertEqual(fixed["request"], "sum the numbers in a csv string")
        self.assertEqual(fixed["failed_code"], "x = int('a')")
        self.assertIn("ValueError", fixed["error"])
        self.assertEqual(fixed["final_code"], "print(sum([1, 2]))")
        self.assertIsNone(seeds[2]["failed_code"])

    def test_window_and_limit(self):
        self.assertEqual(len(experience.user_seeds(self.db, days=365, limit=10, now_ms=NOW)), 4)
        self.assertEqual(len(experience.user_seeds(self.db, days=90, limit=1, now_ms=NOW)), 1)

    def test_read_only(self):
        con = experience.open_readonly(self.db)
        with self.assertRaises(sqlite3.Error):
            con.execute("DELETE FROM messages")
        con.close()
        before = os.path.getmtime(self.db)
        experience.user_seeds(self.db, now_ms=NOW)
        self.assertEqual(os.path.getmtime(self.db), before)
        con = sqlite3.connect(self.db)
        self.assertEqual(con.execute("SELECT COUNT(*) FROM messages").fetchone()[0], 13)
        con.close()

    def test_missing_or_broken_db(self):
        self.assertEqual(experience.user_seeds(os.path.join(self.dir, "none.db")), [])
        bad = os.path.join(self.dir, "bad.db")
        with open(bad, "w") as f:
            f.write("not a database")
        self.assertEqual(experience.user_seeds(bad), [])

    def test_preview_has_counts_only(self):
        p = experience.preview(self.db)
        self.assertEqual({k: p[k] for k in ("fixed", "failed", "ok")}, {"fixed": 1, "failed": 1, "ok": 1})
        self.assertNotIn("csv", json.dumps(p))

    def test_prompt_uses_the_seed_locally(self):
        s = experience.user_seeds(self.db, now_ms=NOW)[0]
        text = from_user(s)
        self.assertIn("sum the numbers in a csv string", text)
        self.assertIn("Do not copy names", text)

    def test_specs_put_user_seeds_first(self):
        user = experience.user_seeds(self.db, now_ms=NOW)
        specs = experience.build_specs(1, 10, user, ["an old failed task statement"])
        self.assertEqual([s["kind"] for s in specs[:3]], ["user"] * 3)
        self.assertEqual(len(specs), 10)
        self.assertIn("practice", [s["kind"] for s in specs])
        self.assertEqual([s["i"] for s in specs], list(range(10)))
        self.assertEqual(specs, experience.build_specs(1, 10, user, ["an old failed task statement"]))

    def test_classify_edge_cases(self):
        self.assertIsNone(experience.classify([]))
        self.assertEqual(experience.classify([step("a", False), step("b", True)])[0], "ok")
        self.assertEqual(experience.classify([step("a", True), step("b", False), step("c", True)])[0], "fixed")


if __name__ == "__main__":
    unittest.main()
