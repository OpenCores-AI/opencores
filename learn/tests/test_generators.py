"""Generated gate items (generators.py): exact maths answers, satisfiable instruction items, determinism per device
and stream, the manifest's "generated" section, and a full mock generation and `learn heldback` with them."""
import collections
import math
import os
import re
import unittest
from datetime import date

from .helpers import TempHome, quiet_env
from learn import generators as g
from learn.engine import Engine
from learn.jsonio import read_json
from learn.registry import Registry
from learn.sandbox import Runner
from learn.scorers import INSTRUCTION_CHECKERS, score
from learn.suite import Pack, PackError, validate_items
from learn.testing import AREAS, CachingRunner, MockProvider, MockTrainer, make_mock_settings

KEY = g.gate_key(b"k" * 32)
RUNNER = CachingRunner(Runner(min_level="hook"))


class Maths(unittest.TestCase):
    def test_enough_templates_and_every_level_works(self):
        self.assertGreaterEqual(len(g.MATH_TEMPLATES), 30)
        for t in g.MATH_TEMPLATES:
            for level in (1, 2, 3):
                for i in range(25):
                    text, ans = t(g.Draw(KEY, "test", t.__name__, f"{level}-{i}"), level)
                    self.assertTrue(text.strip().endswith("?") or text.strip().endswith("."), text)
                    self.assertIsNotNone(ans, t.__name__)

    def test_answers_score_and_wrong_answers_do_not(self):
        items = g.generate(KEY, "select", "math", {"generator": "math"}, 600)
        problems, _ = validate_items(items, ["math"])
        self.assertEqual(problems, [])
        for it in items:
            self.assertIn("Answer: <number>", it["prompt"])
            self.assertEqual(score(it, "Some working.\nAnswer: " + it["answer"], None)[0], 1.0, it)
            wrong = str(float(it["answer"]) + 1)
            self.assertEqual(score(it, "Answer: " + wrong, None)[0], 0.0, it)
            if "." in it["answer"] and "lowest terms" not in it["prompt"]:  # a last-digit mistake is caught too
                last = 10 ** -len(it["answer"].split(".")[1])
                self.assertEqual(score(it, f"Answer: {float(it['answer']) + last:.12f}", None)[0], 0.0, it)

    def test_fraction_answers_accept_the_exact_fraction(self):
        seen = 0
        for it in g.generate(KEY, "select", "math", {"generator": "math"}, 600):
            if "fraction in lowest terms" in it["prompt"]:
                seen += 1
                from fractions import Fraction
                fr = Fraction(it["answer"]).limit_denominator(100000)
                self.assertEqual(score(it, f"Answer: {fr.numerator}/{fr.denominator}", None)[0], 1.0, it)
                self.assertEqual(score(it, f"Answer: {float(fr) * 1.001}", None)[0], 0.0, it)
        self.assertGreater(seen, 20)

    def test_independent_recomputation(self):
        """A second, independent computation from the prompt text for some templates."""
        items = g.generate(KEY, "select", "math", {"generator": "math"}, len(g.MATH_TEMPLATES) * 12)
        checked = collections.Counter()
        months = {m: i + 1 for i, m in enumerate(g.MONTHS)}
        for it in items:
            p, a = it["prompt"], float(it["answer"])
            nums = [int(x) for x in re.findall(r"-?\d+", p.split(" Reason")[0].split(" Give")[0])]
            if it["template"] == "gcd":
                self.assertEqual(math.gcd(*nums), a)
            elif it["template"] == "lcm":
                self.assertEqual(math.lcm(*nums), a)
            elif it["template"] == "mod_power":
                self.assertEqual(pow(nums[0], nums[1], nums[2]), a)
            elif it["template"] == "linear":
                m = re.search(r"Solve for x: (\d+)x ([+-]) (\d+) = (\d+)x ([+-]) (\d+)\.", p)
                a1, b1 = int(m.group(1)), int(m.group(3)) * (1 if m.group(2) == "+" else -1)
                c1, d1 = int(m.group(4)), int(m.group(6)) * (1 if m.group(5) == "+" else -1)
                x = a
                self.assertAlmostEqual(a1 * x + b1, c1 * x + d1, places=6)
            elif it["template"] == "days_between":
                ds = re.findall(r"(\w+) (\d+), (\d{4})", p)
                d0, d1 = (date(int(y), months[mo], int(dd)) for mo, dd, y in ds[:2])
                self.assertEqual((d1 - d0).days, a)
            elif it["template"] == "base":
                m = re.search(r"base-(\d+) number (\w+)", p)
                self.assertEqual(int(m.group(2), int(m.group(1))), a)
            elif it["template"] == "percent_of_what":
                part, pc = float(re.match(r"([\d.]+) is", p).group(1)), int(re.search(r"is (\d+) percent", p).group(1))
                self.assertAlmostEqual(a * pc / 100, part)
            else:
                continue
            checked[it["template"]] += 1
        self.assertEqual(len(checked), 7, checked)

    def test_answer_text_is_exact(self):
        from fractions import Fraction
        self.assertEqual(g.answer_text(Fraction(5, 1)), "5")
        self.assertEqual(g.answer_text(Fraction(3, 8)), "0.375")
        self.assertEqual(g.answer_text(Fraction(-1, 1024)), "-0.0009765625")
        self.assertEqual(g.answer_text(Fraction(1, 3)), "0.333333333333")


class Instructions(unittest.TestCase):
    def setUp(self):
        self.items = g.generate(KEY, "select", "instruction", {"generator": "instruction"}, 400)

    def test_only_supported_ids_and_full_coverage(self):
        used = collections.Counter(i["id"] for it in self.items for i in it["instructions"])
        self.assertTrue(set(used) <= set(INSTRUCTION_CHECKERS))
        self.assertEqual(set(used), set(g.coverage()))
        self.assertGreaterEqual(len(used), 20)
        self.assertEqual(validate_items(self.items, ["instruction"])[0], [])

    def test_no_conflicting_combinations(self):
        for it in self.items:
            ids = [i["id"] for i in it["instructions"]]
            self.assertTrue(1 <= len(ids) <= 3)
            groups = [g.SPEC[c][0] for c in ids]
            self.assertEqual(len(groups), len(set(groups)), ids)
            for c in ids:
                self.assertFalse(set(g.SPEC[c][1]) & set(ids), ids)

    def test_every_item_is_satisfiable_and_checked(self):
        for it in self.items:
            w = g.witness(it["instructions"])
            self.assertIsNotNone(w)
            self.assertEqual(score(it, w, None)[0], 1.0, it["prompt"])
            self.assertEqual(score(it, "", None)[0], 0.0)

    def test_levels_set_the_number_of_constraints(self):
        by = collections.defaultdict(set)
        for it in self.items:
            by[it["level"]].add(len(it["instructions"]))
        self.assertEqual(by[1], {1})
        self.assertTrue(by[3] <= {2, 3} and 3 in by[3])


class Determinism(unittest.TestCase):
    def test_same_key_same_items_other_key_other_items(self):
        cfg = {"generator": "math"}
        a = g.generate(KEY, "select", "math", cfg, 50)
        self.assertEqual(a, g.generate(KEY, "select", "math", cfg, 50))
        other = g.generate(g.gate_key(b"j" * 32), "select", "math", cfg, 50)
        self.assertLess(len({i["prompt"] for i in a} & {i["prompt"] for i in other}), 3)

    def test_streams_are_separate(self):
        cfg = {"generator": "instruction"}
        sel = g.generate(KEY, "select", "instruction", cfg, 60)
        held = g.generate(KEY, "heldback", "instruction", cfg, 60)
        self.assertFalse({i["id"] for i in sel} & {i["id"] for i in held})
        self.assertLess(len({i["prompt"] for i in sel} & {i["prompt"] for i in held}), 6)
        self.assertTrue(all(i["generated"] == "heldback" for i in held))
        with self.assertRaises(ValueError):
            g.generate(KEY, "other", "math", {"generator": "math"}, 1)

    def test_ids_carry_a_content_hash(self):
        it = g.generate(KEY, "select", "math", {"generator": "math"}, 1)[0]
        self.assertRegex(it["id"], r"^g-math-s00000-[0-9a-f]{8}$")
        old = g.VERSION
        try:
            g.VERSION = "other"
            self.assertNotEqual(g.generate(KEY, "select", "math", {"generator": "math"}, 1)[0]["id"], it["id"])
        finally:
            g.VERSION = old

    def test_levels_knob(self):
        items = g.generate(KEY, "select", "math", {"generator": "math", "levels": [3]}, 40)
        self.assertEqual({i["level"] for i in items}, {3})

    def test_config_validation(self):
        self.assertEqual(g.validate_config({"math": {"generator": "math", "items": 10}, "heldback_items": 5}), [])
        self.assertTrue(g.validate_config({"math": {"generator": "gsm8k", "items": 10}}))
        self.assertTrue(g.validate_config({"math": {"generator": "math", "items": 0}}))
        self.assertTrue(g.validate_config({"math": {"generator": "math", "items": 5, "levels": [4]}}))


GEN = {"math": {"generator": "math", "items": 30}, "instruction": {"generator": "instruction", "items": 30},
       "heldback_items": 10}


class PackAndEngine(unittest.TestCase):
    def setUp(self):
        self.h = TempHome(settings={}, per_area=24, min_items_per_area=20, generated=GEN, heldback=4)
        self.env = quiet_env(self.h)
        self.env.__enter__()

    def tearDown(self):
        self.env.__exit__()
        self.h.cleanup()

    def engine(self, candidate):
        base = {a: 0.5 for a in AREAS}
        e = Engine(self.h.paths, provider=MockProvider([], base), trainer=MockTrainer(candidate), runner=RUNNER)
        pack = Pack(self.h.paths.pack)
        e.provider.items = pack.suite() + pack.health() + e.gate_items(pack) + e.heldback_items(pack)
        return e

    def test_manifest_counts_generated_items(self):
        info = Pack(self.h.paths.pack).verify()
        self.assertEqual(info["generated"], {"math": 30, "instruction": 30})
        self.assertEqual(info["areas"]["math"], 32)  # 2 fixed + 30 generated
        self.assertEqual(info["heldback_items"], 16 + 20)

    def test_bad_generated_section_is_refused(self):
        from learn.testing import make_pack
        src = make_pack(os.path.join(self.h.dir, "bad"), 12, 10, generated={"math": {"generator": "nope", "items": 3}})
        with self.assertRaises(PackError):
            Pack(src).verify()
        src = make_pack(os.path.join(self.h.dir, "few"), 12, 10, generated={"math": {"generator": "math", "items": 3}})
        with self.assertRaisesRegex(PackError, "area math: 5 items"):
            Pack(src).verify()

    def test_generation_with_generated_areas(self):
        s = make_mock_settings({a: 0.5 for a in AREAS})
        self.h.write_settings(s)
        cand = {a: 0.5 for a in AREAS}
        cand["coding"] = 0.97
        e = self.engine(cand)
        items = e.gate_items(Pack(self.h.paths.pack))
        self.assertEqual(len(items), 2 * 24 + 2 * 2 + 60)
        self.assertEqual(items, self.engine(cand).gate_items(Pack(self.h.paths.pack)))  # stable per device
        res = e.run()
        self.assertEqual(res["outcome"], "adopted", res)
        rec = Registry(self.h.paths).history.entries()[-1]
        self.assertEqual(rec["scores"]["math"]["n"], 32)
        self.assertEqual(rec["scores"]["instruction"]["n"], 32)
        self.assertEqual(rec["scores"]["coding"]["status"], "better")
        # The current model's cached results include the generated items, so the next generation reuses them.
        cache = [f for f in os.listdir(self.h.paths.evals)]
        self.assertTrue(cache)
        with open(os.path.join(self.h.paths.evals, cache[0])) as f:
            rows = f.read()
        self.assertIn('"g-math-s', rows)
        # Held-back items never enter the decision.
        self.assertNotIn('"g-math-h', rows)

    def test_cli_heldback_and_suite_check(self):
        s = make_mock_settings({a: 0.5 for a in AREAS}, candidate={**{a: 0.5 for a in AREAS}, "coding": 0.97})
        self.h.write_settings(s)
        code, out, p = self.h.cli("heldback")
        self.assertEqual(code, 0, p.stderr)
        self.assertIsNone(out["generation"])  # shipped model: nothing to compare
        code, out, p = self.h.cli("run", "--now")
        self.assertEqual(out["outcome"], "adopted", p.stderr)
        code, out, p = self.h.cli("heldback")
        self.assertEqual(code, 0, p.stderr)
        self.assertEqual(out["generation"], "gen-0001")
        self.assertEqual(out["items"], 16 + 20)
        self.assertEqual(set(out["areas"]), set(AREAS))
        for a, r in out["areas"].items():
            for k in ("diff_points", "se_points", "detects_points", "n", "wins", "losses"):
                self.assertIn(k, r)
        self.assertGreater(out["areas"]["coding"]["diff_points"], 0)
        self.assertEqual(read_json(self.h.paths.p("heldback.json"))["generation"], "gen-0001")
        code, st, _ = self.h.cli("status")
        self.assertEqual(st["heldback"]["generation"], "gen-0001")
        self.assertTrue(st["last_report"]["generation"].startswith("gen-"))
        code, out, p = self.h.cli("suite", "check")
        self.assertEqual(code, 0, out)
        self.assertEqual(out["generated_checked"], 60 + 20)


if __name__ == "__main__":
    unittest.main()
