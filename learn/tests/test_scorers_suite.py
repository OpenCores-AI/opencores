"""Gate scorers, suite validation and the read-only pack."""
import json
import os
import tempfile
import unittest

from .helpers import rmtree
from learn import scorers
from learn.sandbox import Runner
from learn.suite import Pack, PackError, install, validate_items
from learn.testing import health_items, make_pack, synthetic_items

R = Runner(min_level="hook")


class Scorers(unittest.TestCase):
    def test_math(self):
        self.assertEqual(scorers.extract_answer("so 3 x 4 = 12\nAnswer: 12."), "12")
        self.assertEqual(scorers.extract_answer("The result is \\boxed{\\frac{3}{4}}"), "\\frac{3}{4}")
        it = {"kind": "math_answer", "answer": "1234.5"}
        self.assertEqual(scorers.score(it, "Answer: $1,234.50", R)[0], 1.0)
        self.assertEqual(scorers.score(it, "Answer: 1234", R)[0], 0.0)
        self.assertEqual(scorers.score(it, "no answer here", R)[0], 0.0)
        lx = {"kind": "math_answer", "format": "latex", "answer": "\\frac{3}{4}"}
        self.assertEqual(scorers.score(lx, "\\boxed{\\dfrac{3}{4}}", R)[0], 1.0)
        self.assertEqual(scorers.score(lx, "\\boxed{0.75}", R)[0], 1.0)
        self.assertEqual(scorers.score(lx, "\\boxed{3/4}", R)[0], 1.0)
        self.assertEqual(scorers.score(lx, "\\boxed{\\frac{4}{3}}", R)[0], 0.0)

    def test_instructions(self):
        ins = [{"id": "change_case:all_lowercase"}, {"id": "punctuation:no_comma"},
               {"id": "length_constraints:number_words", "kwargs": {"relation": "less than", "num_words": 10}}]
        it = {"kind": "instruction", "instructions": ins}
        self.assertEqual(scorers.score(it, "a short lowercase line", R)[0], 1.0)
        self.assertEqual(scorers.score(it, "a short, lowercase line", R)[0], 0.0)
        self.assertEqual(scorers.score(it, "Capital", R)[0], 0.0)
        self.assertEqual(scorers.score(it, "", R)[0], 0.0)
        js = {"kind": "instruction", "instructions": [{"id": "detectable_format:json_format"}]}
        self.assertEqual(scorers.score(js, '```json\n{"a": 1}\n```', R)[0], 1.0)
        self.assertEqual(scorers.count_sentences("One. Two! Three? four"), 3)

    def test_code(self):
        it = {"kind": "code_tests", "tests": "assert sq(3) == 9", "prefix": "import math"}
        self.assertEqual(scorers.score(it, "```python\ndef sq(x):\n    return x * x\n\nassert sq(2) == 5\n```", R)[0], 1.0)
        self.assertEqual(scorers.score(it, "```python\ndef sq(x):\n    return x + x\n```", R)[0], 0.0)
        self.assertEqual(scorers.score(it, "```python\nwhile True:\n    pass\n```", R)[0], 0.0)

    def test_test_writing(self):
        it = {"kind": "test_writing", "reference": "def inc(x):\n    return x + 1",
              "buggy": ["def inc(x):\n    return x + 2", "def inc(x):\n    return x", "def inc(x):\n    return -x"]}
        self.assertEqual(scorers.score(it, "```python\nassert inc(1) == 2\nassert inc(-1) == 0\n```", R)[0], 1.0)
        self.assertAlmostEqual(scorers.score(it, "```python\nassert inc(1) > 1\n```", R)[0], 2 / 3)
        self.assertEqual(scorers.score(it, "```python\nassert inc(1) == 3\n```", R)[0], 0.0)


class Suite(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()

    def tearDown(self):
        rmtree(self.dir)

    def test_synthetic_items_valid_and_scorable(self):
        items = synthetic_items(3) + health_items()
        problems, _ = validate_items(items)
        self.assertEqual(problems, [])
        for it in items:  # each mock_good answer scores 1 and each mock_bad scores less
            good, bad = scorers.score(it, it["mock_good"], R)[0], scorers.score(it, it["mock_bad"], R)[0]
            self.assertEqual(good, 1.0, it["id"])
            self.assertLess(bad, 1.0, it["id"])

    def test_validation_catches_mistakes(self):
        bad = [{"id": "a", "area": "coding", "kind": "code_tests", "prompt": "p"},
               {"id": "a", "area": "coding", "kind": "nope", "prompt": "p"},
               {"id": "b", "area": "x", "kind": "instruction", "prompt": "p", "instructions": [{"id": "language:response_language"}]},
               {"id": "c", "area": "coding", "kind": "test_writing", "prompt": "p", "reference": "", "buggy": ["x"]},
               {"id": "d", "area": "math", "kind": "math_answer", "prompt": "p", "answer": "x+1"}]
        problems, _ = validate_items(bad, areas=["coding", "math"], min_per_area=2)
        text = " ".join(problems)
        for needle in ("needs tests", "duplicate id", "unknown kind", "unsupported instruction", "at least 3 buggy",
                       "not a number", "area x", "area math: 1 items"):
            self.assertIn(needle, text)

    def test_pack_install_verify_and_tamper(self):
        src = make_pack(os.path.join(self.dir, "src"), per_area=10, min_items_per_area=10)
        dest = os.path.join(self.dir, "installed")
        info = install(src, dest)
        self.assertEqual(info["suite_items"], 40)
        self.assertFalse(os.access(os.path.join(dest, "suite.jsonl"), os.W_OK))
        with open(os.path.join(src, "manifest.json")) as f:
            m = json.load(f)
        m["suite"]["min_items_per_area"] = 11
        with open(os.path.join(src, "manifest.json"), "w") as f:
            json.dump(m, f)
        with self.assertRaises(PackError):
            Pack(src).verify()
        os.chmod(dest, 0o700)
        os.chmod(os.path.join(dest, "replay.jsonl"), 0o600)
        with open(os.path.join(dest, "replay.jsonl"), "a") as f:
            f.write("{}\n")
        with self.assertRaises(PackError):
            Pack(dest).verify()

    def test_no_pack(self):
        with self.assertRaises(PackError):
            Pack(os.path.join(self.dir, "nothing"))


if __name__ == "__main__":
    unittest.main()
