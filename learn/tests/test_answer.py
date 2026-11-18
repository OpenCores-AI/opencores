"""Check before answering (answer.py) and the verified-solution library (library.py), with a scripted model."""
import os
import tempfile
import unittest

from learn.answer import check_code, check_math, derive_tests, looks_like_math, runnable
from learn.library import Library, is_heldout, key_of, prompt_block
from learn.sandbox import Runner


class Scripted:
    def __init__(self, outs):
        self.outs = list(outs)
        self.calls = 0

    def chat(self, messages, n=1, *a, **k):
        self.calls += n
        return [self.outs.pop(0) if self.outs else "" for _ in range(n)]


def block(code):
    return f"```python\n{code}\n```"


TASK = '''Complete this function.
```python
def add(a, b):
    """Add two numbers.
    >>> add(1, 2)
    3
    >>> add(-1, 1)
    0
    """
```'''


class DeriveTests(unittest.TestCase):
    def test_doctest_arrow_and_assert(self):
        task = TASK + "\nAlso add(2, 2) ➞ 4\nassert add(5, 5) == 10\nfoo(1) == 2"
        t = derive_tests(task, "def add(a, b):\n    return a + b")
        self.assertIn(("eq", "add(1, 2)", "3"), t)
        self.assertIn(("eq", "add(-1, 1)", "0"), t)
        self.assertIn(("eq", "add(2, 2)", "4"), t)
        self.assertIn(("eq", "add(5, 5)", "10"), t)
        self.assertFalse(any("foo" in x[1] for x in t))  # not a function of the answer

    def test_non_literal_expectations_are_ignored(self):
        self.assertEqual(derive_tests(">>> add(1, x)\n3\n>>> add(1, 2)\nsome text", "def add(a, b): pass"), [])

    def test_inline_examples_from_the_launch_rehearsal(self):
        # The request that the check said had "no examples" (LAUNCH-REHEARSAL.md, bug 1 of the other owners).
        task = ("Write a Python function rev_words(s) that reverses the order of words. "
                "Examples: rev_words('a b c') == 'c b a'; rev_words('hi') == 'hi'.")
        self.assertEqual(derive_tests(task, "def rev_words(s):\n    return ' '.join(s.split()[::-1])"),
                         [("eq", "rev_words('a b c')", "'c b a'"), ("eq", "rev_words('hi')", "'hi'")])

    def test_inline_example_forms(self):
        sq = "def sq(x):\n    return x * x"
        cases = {
            "sq(2) should return 4, sq(3) should return 9.": [("sq(2)", "4"), ("sq(3)", "9")],
            "For example sq(2) -> 4 and sq(-1) -> 1": [("sq(2)", "4"), ("sq(-1)", "1")],
            "`sq(2)` returns `4`; `sq(0)` gives `0`": [("sq(2)", "4"), ("sq(0)", "0")],
            "sq(1.5) must return 2.25.": [("sq(1.5)", "2.25")],
            "sq(2) debe devolver 4 y sq(3) debería devolver 9.": [("sq(2)", "4"), ("sq(3)", "9")],
            "Ejemplo: sq(4) devuelve 16": [("sq(4)", "16")],
            "For input 3 the output is 9.": [("sq(3)", "9")],
            "Given input 2, it should return 4.": [("sq(2)", "4")],
            "para la entrada 5 la salida es 25": [("sq(5)", "25")],
            "Input: 3\nOutput: 9": [("sq(3)", "9")],
            "Entrada: 6\nSalida: 36": [("sq(6)", "36")],
        }
        for task, want in cases.items():
            with self.subTest(task=task):
                self.assertEqual(derive_tests(task, sq), [("eq", c, v) for c, v in want])

    def test_input_output_blocks_bind_to_the_parameters(self):
        code = "def two(nums, target):\n    return []"
        task = "Example 1:\nInput: nums = [2,7,11,15], target = 9\nOutput: [0,1]\nExplanation: 2 + 7 = 9"
        self.assertEqual(derive_tests(task, code), [("eq", "two(nums = [2,7,11,15], target = 9)", "[0,1]")])
        # One list for a two-parameter function does not bind: no test rather than a guessed one.
        self.assertEqual(derive_tests("Input: [2,7,11,15]\nOutput: [0,1]", code), [])
        # Two functions and the request names neither: it is not clear which one is meant.
        self.assertEqual(derive_tests("Input: 3\nOutput: 9", "def a(x):\n    return x\ndef b(x):\n    return x"), [])
        # ... unless the request names exactly one of them.
        self.assertEqual(derive_tests("Write b(x).\nInput: 3\nOutput: 9", "def a(x):\n    return x\ndef b(x):\n    return x"),
                         [("eq", "b(3)", "9")])

    def test_inline_look_alikes_give_no_test(self):
        sq = "def sq(x):\n    return x * x"
        for task in [
            "Currently sq(2) returns 5, but it should return 4.",  # a bug report: 5 is the wrong value
            "sq(2) returns 5, but it should be 4",
            "Why does sq(2) return 5?",
            "Does sq(2) return 5, or 4?",
            "If sq(2) == 4, print yes",
            "sq(2) should not return 5",
            "sq(2) is not 5, it fails",
            "sq(2) returns 4 times the input",
            "sq(2) returns 4 or more",
            "sq(2) is a number",
            "sq(x) should return x squared",  # not a literal call
            "calling sq(2) twice gives 8",  # the connector must follow the call
            "sq(2) = 4",  # "=" defines; never read as an example
            "sq(2) es 4, no 5",
            "Actualmente sq(2) devuelve 5 pero debería devolver 4",
            "foo(2) -> 4",  # not a function of the answer
            "The input is a list and the output is a number.",
            "sq(2) -> 4 + 1 maybe",
        ]:
            with self.subTest(task=task):
                self.assertEqual(derive_tests(task, sq), [])

    def test_lines_the_old_rule_reads_are_not_read_again(self):
        # Step 3 reads "1, 2" as the tuple (1, 2); the inline pass must not add a second, different test.
        self.assertEqual(derive_tests("f(1) -> 1, 2", "def f(x):\n    return (1, 2)"), [("eq", "f(1)", "1, 2")])

    def test_runnable(self):
        self.assertTrue(runnable("import math\nX = 3\ndef f():\n    return X"))
        self.assertFalse(runnable("def f():\n    return 1\nprint(f())\nopen('x')"))
        self.assertFalse(runnable("x = 1"))


class CheckCode(unittest.TestCase):
    def setUp(self):
        self.runner = Runner(min_level="hook")

    def test_pass_first_time_costs_no_model_call(self):
        m = Scripted([])
        r = check_code(TASK, block("def add(a, b):\n    return a + b"), m, self.runner)
        self.assertEqual((r["status"], r["tests"], m.calls), ("passed", 2, 0))

    def test_repair_with_the_real_failure(self):
        m = Scripted([block("def add(a, b):\n    return a + b")])
        r = check_code(TASK, "Here:\n" + block("def add(a, b):\n    return a - b") + "\nDone.", m, self.runner)
        self.assertEqual(r["status"], "fixed")
        self.assertIn("return a + b", r["answer"])
        self.assertTrue(r["answer"].startswith("Here:") and r["answer"].endswith("Done."))

    def test_honest_failure_keeps_the_original(self):
        m = Scripted([block("def add(a, b):\n    return a * b"), block("def add(a, b):\n    return 0")])
        r = check_code(TASK, block("def add(a, b):\n    return a - b"), m, self.runner, repairs=2)
        self.assertEqual(r["status"], "failed")
        self.assertIn("Not verified", r["note"])

    def test_inline_examples_are_run(self):
        task = ("Write a Python function rev_words(s) that reverses the order of words. "
                "Examples: rev_words('a b c') == 'c b a'; rev_words('hi') == 'hi'.")
        good = block("def rev_words(s):\n    return ' '.join(s.split()[::-1])")
        r = check_code(task, good, Scripted([]), self.runner)
        self.assertEqual((r["status"], r["tests"]), ("passed", 2))
        r = check_code(task, block("def rev_words(s):\n    return s"), Scripted([good]), self.runner)
        self.assertEqual((r["status"], r["tests"]), ("fixed", 2))

    def test_no_examples_loads_only(self):
        r = check_code("write add", block("def add(a, b):\n    return a + b"), Scripted([]), self.runner)
        self.assertEqual(r["status"], "loaded")

    def test_third_party_imports_are_not_checked(self):
        r = check_code(TASK, block("import numpy\ndef add(a, b):\n    return a + b"), Scripted([]), self.runner)
        self.assertEqual(r["status"], "not_checked")

    def test_infinite_loop_is_a_failure_not_a_hang(self):
        m = Scripted([block("def add(a, b):\n    return a + b")])
        r = check_code(TASK, block("def add(a, b):\n    while True:\n        pass"), m, Runner(timeout=2, min_level="hook"))
        self.assertEqual(r["status"], "fixed")


class CheckMath(unittest.TestCase):
    def setUp(self):
        self.runner = Runner(min_level="hook")

    def test_early_exit_when_program_agrees(self):
        m = Scripted([block("print(3 + 4)")])
        r = check_math("Tom has 3 apples and gets 4. How many?", "3 + 4 = 7\nAnswer: 7", m, self.runner)
        self.assertEqual((r["status"], r["changed"], m.calls), ("agreed", False, 1))

    def test_majority_overrides_greedy(self):
        m = Scripted([block("print(7)"), "so Answer: 7", "Answer: 7", "Answer: 9", "Answer: 7"])
        r = check_math("q", "Answer: 8", m, self.runner, k=5)
        self.assertTrue(r["changed"])
        self.assertEqual(r["value"], "7")
        self.assertIn("Answer: 7", r["answer"])

    def test_ties_go_to_greedy(self):
        m = Scripted(["Answer: 5"])
        r = check_math("q", "Answer: 8", m, self.runner, k=2, program=False)
        self.assertFalse(r["changed"])

    def test_trigger(self):
        self.assertTrue(looks_like_math("A shop sells 12 pens at 3 dollars each. How much is the total?"))
        self.assertFalse(looks_like_math("Write a poem about 3 cats and 2 dogs"))
        self.assertFalse(looks_like_math("Explain photosynthesis"))

    def test_trigger_short_number_questions(self):
        # Missed by the two-numbers rule (one number, or no quantity word); now detected.
        for q in ["Is 21 prime?", "is 97 a prime number?", "¿Es 91 primo?", "What is the square root of 144?",
                  "raíz cuadrada de 225", "17 * 23", "What is 2+2?", "12^3 = ?", "cuánto es 45 / 9", "(3+4)*5",
                  "Find the prime factorization of 360", "gcd of 84 and 36", "mcm de 12 y 18",
                  "Is 1001 divisible by 7?", "What is 5 factorial?",
                  "What is the sum of all positive divisors of 360?",
                  "How many ordered triples (a, b, c) of positive integers satisfy a + b + c = 30 and a ≤ b ≤ c?",
                  "Solve 2x + 3 = 7", "Find x if x^2 - 5x + 6 = 0", "Resuelve 3x - 4 = 11",
                  "What is the derivative of f(x) = x^3 * ln(x) at x = e?", "Find the derivative of g(x) = (2x+1)^5 at x = 1.",
                  "Evaluate the integral of sin^2(x) from 0 to pi.",
                  "Show that n^3 - n is divisible by 6 for every integer n, and give its value for n = 7."]:
            self.assertTrue(looks_like_math(q), q)
        # Look-alikes that must not trigger.
        for q in ["Is Optimus Prime 21 feet tall?", "Amazon Prime costs 15 dollars", "Our support is 24/7",
                  "Call me at 555-1234", "Rooms 12-15 are free", "I was born in 1990", "Is 21 a good age to start running?",
                  "Write a python function to check if 21 is prime", "Prime Video season 2",
                  "A key factor in 2024 was inflation", "iPhone 15 or 14?", "Is route 66 open?", "Windows 11",
                  "Top 10 movies", "Plan A + B = 2 options for the trip", "My B-52 = 1 great song",
                  "Integrate these 2 teams into one", "I will show that 3 apples taste better",
                  "The derivative work on season 2", "Prove that the B-52 is 3 times better", "Integrate Slack and Jira in 2 steps",
                  "Is 21 prime? " + "Tell me a long story about it. " * 12]:
            self.assertFalse(looks_like_math(q), q)


class LibraryTests(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.lib = Library(os.path.join(self.dir, "library", "verified.jsonl"), cap=5)

    def test_add_dedupe_cap_and_mode(self):
        self.assertEqual(self.lib.add("Sort a list of intervals by start", "def f(x): return sorted(x)", "assert f([2,1])==[1,2]", "t"), "added")
        self.assertEqual(self.lib.add("sort a list of   intervals by start", "def g(x): pass", "assert 1", "t"), "duplicate")
        self.assertTrue(self.lib.add("x", "y", "", "t").startswith("refused"))
        for i in range(8):
            self.lib.add(f"problem number {i} about graphs and trees {i * 7}", "def f(): pass", "assert 1", "t")
        self.assertLessEqual(len(Library(self.lib.path, cap=5).entries()), 5)
        self.assertEqual(os.stat(self.lib.path).st_mode & 0o777, 0o600)

    def test_search_skips_heldout_and_self(self):
        tasks = [f"merge overlapping intervals in a calendar of meetings variant {i} with rooms" for i in range(40)]
        for t in tasks:
            self.lib.cap = 100
            self.lib.add(t, "def merge(x): return x", "assert merge([])==[]", "t")
        q = "merge overlapping intervals of meetings in a calendar with rooms"
        hits = self.lib.search(q, k=2, min_score=0.1)
        self.assertTrue(hits)
        self.assertTrue(all(not h["heldout"] for h in hits))
        self.assertNotIn(key_of(tasks[0]), [h["key"] for h in self.lib.search(tasks[0], k=40, min_score=0)])
        self.assertTrue(any(is_heldout(key_of(t)) for t in tasks))  # the split exists at this size
        self.assertIn("Checked solution", prompt_block(hits))
        self.assertEqual(prompt_block([]), "")

    def test_cosine_gate_and_formats(self):
        from learn.library import features, select
        self.lib.cap = 100
        self.lib.add("def merge_intervals(intervals):\n    \"\"\"Merge overlapping intervals.\"\"\"", "def merge_intervals(x): return x",
                     "assert merge_intervals([]) == []", "t")
        self.lib.add("def count_vowels(s):\n    \"\"\"Count the vowels in a string.\"\"\"", "def count_vowels(s): return 0",
                     "assert count_vowels('') == 0", "t")
        self.assertIn("sig:merge", features("Write `merge_intervals(intervals)` that merges overlapping intervals"))
        c = self.lib.candidates("Write `merge_intervals(items)` that merges overlapping intervals of a calendar")
        top = max(c, key=lambda e: e["cosine"])
        self.assertTrue(top["task"].startswith("def merge_intervals"))
        self.assertTrue(0 < top["cosine"] <= 1)
        rule = {"signal": "cosine", "min_cosine": 0.99, "min_score": 0, "k": 1, "tests": False, "instruction": "default"}
        self.assertEqual(select(c, rule), [])  # nothing is close enough: no example at all
        rule["min_cosine"] = 0.05
        self.assertEqual(len(select(c, rule)), 1)
        both = dict(rule, signal="both")
        self.assertTrue(all(e["bm25_rank"] <= 3 for e in select(c, both)))
        b = prompt_block(select(c, rule), tests=True, instruction="strict")
        self.assertIn("Tests it passed", b)
        self.assertIn("It may not apply", b)
        self.assertNotIn("Tests it passed", prompt_block(select(c, rule), tests=False))

    def test_shipped_rule_is_the_measured_one(self):
        from learn.library import RETRIEVAL, ROUND1
        # libdev_chosen.json of the second attempt: "both>=0.15/k2/tests0/default"
        self.assertEqual(RETRIEVAL, {"signal": "both", "min_score": 0.0, "min_cosine": 0.15, "k": 2, "tests": False,
                                     "instruction": "default"})
        self.assertEqual(ROUND1["signal"], "bm25")

    def test_delete(self):
        self.lib.add("count words in text", "def c(t): return len(t.split())", "assert c('a b')==2", "t")
        k = self.lib.entries()[0]["key"]
        self.assertEqual(self.lib.delete(k), 1)
        self.assertEqual(Library(self.lib.path).entries(), [])


if __name__ == "__main__":
    unittest.main()
