"""The acceptance rule, on hand-written tasks: agreement between independent attempts and mutation-tested
suites, exactly as in opencores-core/train/selfloop.py."""
import unittest

from .helpers import APP_DIR  # noqa: F401
from learn.sandbox import Runner
from learn.testing import BANK, MockModel
from learn.verify import judge, practice_one, spec_key

RUNNER = Runner(min_level="hook")
CFG = {"min_asserts": 6, "mutation_threshold": 0.7}

TASK = "Write abs_diff(a, b) returning the absolute difference of two integers."
GOOD = "def abs_diff(a, b):\n    if a > b:\n        return a - b\n    return b - a"
WRONG = "def abs_diff(a, b):\n    return a - b"  # the plausible misreading: no absolute value
STRONG = ("assert abs_diff(5, 3) == 2\nassert abs_diff(3, 5) == 2\nassert abs_diff(4, 4) == 0\nassert abs_diff(0, 7) == 7\n"
          "assert abs_diff(-2, 2) == 4\nassert abs_diff(9, 1) == 8")
WRONG_SUITE = ("assert abs_diff(5, 3) == 2\nassert abs_diff(3, 5) == -2\nassert abs_diff(4, 4) == 0\nassert abs_diff(0, 7) == -7\n"
               "assert abs_diff(-2, 2) == -4\nassert abs_diff(9, 1) == 8")
WEAK = "\n".join(["assert abs_diff(4, 4) == 0"] * 3 + ["assert abs_diff(1, 1) == 0"] * 3)
SHORT = "assert abs_diff(5, 3) == 2\nassert abs_diff(3, 5) == 2"


class AcceptanceRule(unittest.TestCase):
    def test_accept_majority_with_strong_suite(self):
        v = judge(TASK, [STRONG], [GOOD, GOOD, GOOD + "\n", WRONG, WRONG], RUNNER, CFG)
        self.assertTrue(v["ok"], v)
        self.assertGreaterEqual(v["mutation_score"], 0.7)
        self.assertEqual(sum(a["ok"] for a in v["attempts"]), 3)
        self.assertTrue(all(a["log"] for a in v["attempts"] if not a["ok"]))

    def test_exactly_half_is_enough(self):
        self.assertTrue(judge(TASK, [STRONG], [GOOD, GOOD, WRONG, WRONG], RUNNER, CFG)["ok"])

    def test_reject_minority(self):
        v = judge(TASK, [STRONG], [GOOD, GOOD, WRONG, WRONG, WRONG], RUNNER, CFG)
        self.assertFalse(v["ok"])
        self.assertIn("half", v["reason"])

    def test_reject_single_pass_even_if_half(self):
        v = judge(TASK, [STRONG], [GOOD, WRONG], RUNNER, CFG)
        self.assertFalse(v["ok"])

    def test_reject_weak_suite(self):
        v = judge(TASK, [WEAK], [GOOD] * 5, RUNNER, CFG)
        self.assertFalse(v["ok"])
        self.assertIn("weak", v["reason"])

    def test_suite_with_too_few_asserts_is_ignored(self):
        v = judge(TASK, [SHORT], [GOOD] * 5, RUNNER, CFG)
        self.assertFalse(v["ok"])
        self.assertEqual(v["suites"], 0)

    def test_no_mutants_rejected(self):
        trivial = "def k():\n    pass"
        tests = "\n".join(["assert k() is None"] * 6)
        v = judge("Write k() that does nothing and returns None.", [tests], [trivial] * 3, RUNNER, CFG)
        self.assertFalse(v["ok"])

    def test_best_suite_is_the_one_most_attempts_pass(self):
        v = judge(TASK, [WRONG_SUITE, STRONG], [GOOD, GOOD, GOOD, GOOD, WRONG], RUNNER, CFG)
        self.assertTrue(v["ok"])
        self.assertEqual(v["tests"], STRONG)

    def test_wrong_majority_against_correct_suite_is_rejected(self):
        v = judge(TASK, [STRONG], [WRONG, WRONG, WRONG, GOOD, GOOD], RUNNER, CFG)
        self.assertFalse(v["ok"])

    def test_wrong_but_agreeing_majority_known_limit(self):
        """The cloud rule checks consistency, not intent: three attempts and one suite sharing the same
        misreading ARE accepted. This test pins that behaviour so a change is noticed, and shows the
        optional stricter rule catching it when another suite read the task correctly."""
        attempts = [WRONG, WRONG, WRONG, GOOD, GOOD]
        cloud = judge(TASK, [WRONG_SUITE, STRONG], attempts, RUNNER, CFG)
        self.assertTrue(cloud["ok"])
        self.assertEqual(cloud["solution"], WRONG)
        strict = judge(TASK, [WRONG_SUITE, STRONG], attempts, RUNNER, {**CFG, "require_suite_agreement": True})
        self.assertFalse(strict["ok"])
        self.assertIn("disagree", strict["reason"])
        # With only the misreading suite there is nothing to disagree with: still accepted.
        self.assertTrue(judge(TASK, [WRONG_SUITE], attempts, RUNNER, {**CFG, "require_suite_agreement": True})["ok"])

    def test_threshold_is_not_weakened(self):
        v = judge(TASK, [STRONG], [GOOD] * 5, RUNNER, {**CFG, "mutation_threshold": 1.01})
        self.assertFalse(v["ok"])


class PracticeOne(unittest.TestCase):
    def test_bank_tasks_are_sound(self):
        for t in BANK:
            self.assertTrue(RUNNER.passes(t["solution"], t["tests"])[0], t["name"])
            self.assertFalse(RUNNER.passes(t["buggy"], t["tests"])[0], t["name"])
            self.assertGreaterEqual(RUNNER.mutation_score(t["solution"], t["tests"]), 0.7, t["name"])
            self.assertLess(RUNNER.mutation_score(t["solution"], t["weak"]), 0.7, t["name"])

    def test_row_from_mock_model(self):
        model = MockModel(solve_skill=1.0)
        spec = {"kind": "topic", "topic": "sorting", "context": "a farm", "level": 3, "seed_id": "x", "i": 0, "source": "self"}
        accepted = rejected = 0
        for seed in range(6):
            row = practice_one(model, spec, RUNNER, {"n_solve": 5, "n_verify": 2, **CFG}, seed=seed)
            self.assertEqual(row["key"], spec_key(spec))
            if row["ok"]:
                accepted += 1
                self.assertEqual(len(row["attempts"]), 5)
                self.assertTrue(RUNNER.passes(row["solution"], row["tests"])[0])
            else:
                rejected += 1
        self.assertGreater(accepted, 0)

    def test_unsolvable_model_produces_nothing(self):
        model = MockModel(solve_skill=0.0)
        spec = {"kind": "topic", "topic": "sorting", "context": "a farm", "level": 3, "seed_id": "x", "i": 0}
        for seed in range(3):
            self.assertFalse(practice_one(model, spec, RUNNER, {"n_solve": 5, "n_verify": 2, **CFG}, seed=seed)["ok"])


if __name__ == "__main__":
    unittest.main()
