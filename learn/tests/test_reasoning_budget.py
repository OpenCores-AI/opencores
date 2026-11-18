"""Thinking budget and 'land the answer' (reasoning_budget.py) with a scripted raw-completion model."""
import unittest

from learn.reasoning_budget import LAND, MODES, NEXT, PLAN_FIRST, RawClient, answer_with_budget, candidate, continue_budget, fit_context, render_chat, with_plan_first


class Scripted:
    """Each call pops (text, tokens, finished); records the prompts and budgets it was given."""

    def __init__(self, outs):
        self.outs, self.calls = list(outs), []

    def complete(self, prompt, max_tokens):
        self.calls.append((prompt, max_tokens))
        return self.outs.pop(0)


MSG = [{"role": "user", "content": "What is 2+2?"}]


class Budget(unittest.TestCase):
    def test_render(self):
        p = render_chat(MSG)
        self.assertTrue(p.endswith("<|im_start|>assistant\n<think>\n"))
        self.assertIn("<|im_start|>user\nWhat is 2+2?<|im_end|>", p)

    def test_finished_first_try(self):
        m = Scripted([("2 plus 2 is 4.\n</think>\n\nThe answer is \\boxed{4}.", 20, True)])
        r = answer_with_budget(m, MSG, first=100, extend_to=200)
        self.assertEqual(r.answer, "The answer is \\boxed{4}.")
        self.assertFalse(r.landed or r.extended)
        self.assertEqual((r.tokens, len(m.calls), m.calls[0][1]), (20, 1, 100))

    def test_extend_then_finish(self):
        m = Scripted([("Let me think about this carefully", 100, False), (" ... ok.\n</think>\n\n\\boxed{4}", 30, True)])
        r = answer_with_budget(m, MSG, first=100, extend_to=300)
        self.assertTrue(r.extended and not r.landed)
        self.assertEqual(r.tokens, 130)
        self.assertEqual(m.calls[1][1], 200)
        self.assertTrue(m.calls[1][0].endswith("Let me think about this carefully"))

    def test_converged_lands_without_extending(self):
        m = Scripted([("so x = \\boxed{4}. Wait, let me double check by another", 100, False), ("\\boxed{4}", 8, True)])
        r = answer_with_budget(m, MSG, first=100, extend_to=300)
        self.assertTrue(r.landed and not r.extended)
        self.assertEqual(r.answer, "\\boxed{4}")
        self.assertTrue(m.calls[1][0].endswith(LAND))
        self.assertEqual(m.calls[1][1], 400)

    def test_extend_then_land(self):
        m = Scripted([("hmm", 100, False), (" still going", 200, False), ("Final: \\boxed{5}", 9, True)])
        r = answer_with_budget(m, MSG, first=100, extend_to=300, land_tokens=50)
        self.assertTrue(r.landed and r.extended)
        self.assertEqual((r.tokens, r.answer), (309, "Final: \\boxed{5}"))
        self.assertTrue(m.calls[2][0].endswith("hmm still going" + LAND))

    def test_answer_cut_after_think_closed(self):
        m = Scripted([("done.\n</think>\n\nThe answer", 100, False), (" is \\boxed{4}.", 6, True)])
        r = answer_with_budget(m, MSG, first=100, extend_to=100)
        self.assertEqual(r.answer, "The answer is \\boxed{4}.")
        self.assertTrue(r.landed)
        self.assertFalse(m.calls[1][0].endswith(LAND))

    def test_candidate(self):
        self.assertEqual(candidate("thus \\boxed{\\frac{1}{2}} hmm"), "\\frac{1}{2}")
        self.assertEqual(candidate("So the answer is 42.\nWait"), "42")
        self.assertIsNone(candidate("let x be the number of apples"))
        self.assertIsNone(candidate("\\boxed{unclosed"))

    def test_app_modes_are_fixed_budgets_with_landing(self):
        # Extended / Fast as the app runs them: extend_to == first, so no extension step, landing at the budget.
        for mode, budget in (("extended", 8192), ("fast", 4096)):
            self.assertEqual(MODES[mode], budget)
            m = Scripted([("still working", budget, False), ("\\boxed{3}", 5, True)])
            r = answer_with_budget(m, with_plan_first(MSG), first=MODES[mode], extend_to=MODES[mode])
            self.assertTrue(r.landed and not r.extended)
            self.assertEqual([c[1] for c in m.calls], [budget, 400])
            self.assertIn(PLAN_FIRST, m.calls[0][0])

    def test_keep_thinking_continues_the_same_reasoning(self):
        self.assertEqual((MODES["long"], NEXT), (16384, {"fast": 8192, "extended": 16384}))
        m = Scripted([("step one, step two", 100, False), ("\\boxed{3}", 5, True)])
        r = answer_with_budget(m, MSG, first=100, extend_to=100)
        self.assertTrue(r.landed)
        self.assertEqual((r.raw, r.reasoning_tokens), ("step one, step two", 100))
        # Finishes this time: the prompt is the original prompt + the reasoning so far, the budget the rest.
        m2 = Scripted([(" step three.\n</think>\n\n\\boxed{4}", 40, True)])
        r2 = continue_budget(m2, MSG, r.raw, r.reasoning_tokens, 300)
        self.assertEqual(m2.calls[0], (render_chat(MSG) + "step one, step two", 200))
        self.assertEqual((r2.answer, r2.tokens, r2.landed, r2.extended), ("\\boxed{4}", 140, False, True))
        # Runs out again: landed again, and can be continued again.
        m3 = Scripted([(" more", 200, False), ("\\boxed{5}", 6, True)])
        r3 = continue_budget(m3, MSG, r.raw, r.reasoning_tokens, 300)
        self.assertTrue(r3.landed)
        self.assertTrue(m3.calls[1][0].endswith("step one, step two more" + LAND))
        self.assertEqual((r3.raw, r3.reasoning_tokens, r3.tokens), ("step one, step two more", 300, 306))

    def test_plan_first(self):
        self.assertEqual(with_plan_first(MSG)[0], {"role": "system", "content": PLAN_FIRST})
        out = with_plan_first([{"role": "system", "content": "You are Core."}] + MSG)
        self.assertEqual(out[0]["content"], "You are Core.\n\n" + PLAN_FIRST)
        self.assertEqual(len(out), 2)

    def test_fit_context_arithmetic(self):
        count = len  # one token per character, for the test
        sys_ = {"role": "system", "content": "s" * 100}
        hist = [{"role": "user" if i % 2 == 0 else "assistant", "content": "h" * 1000} for i in range(8)]
        last = {"role": "user", "content": "Is 21 prime?"}
        # Fits: prompt + 8,192 + 400 (landing) + 64 (LAND and rounding) <= 16,384.
        msgs, first, n, dropped = fit_context([sys_] + hist[:2] + [last], count, 16384, 8192)
        self.assertEqual((first, dropped), (8192, 0))
        self.assertLessEqual(n + first + 400 + 64, 16384)
        # Too long: the oldest messages after the system message go first; the system and the question stay.
        msgs, first, n, dropped = fit_context([sys_] + hist + [last], count, 16384, 8192)
        self.assertEqual(first, 8192)
        self.assertGreater(dropped, 0)
        self.assertEqual((msgs[0], msgs[-1]), (sys_, last))
        self.assertLessEqual(n + first + 400 + 64, 16384)
        # The question alone does not leave room for the full budget: the budget is lowered (not below 1,024).
        huge = {"role": "user", "content": "q" * 12000}
        msgs, first, n, dropped = fit_context([sys_, huge], count, 16384, 8192)
        self.assertEqual(first, 16384 - n - 400 - 64)
        self.assertLess(first, 8192)

    def test_local_only(self):
        with self.assertRaises(ValueError):
            RawClient("http://example.com:8080/v1")
        RawClient("http://127.0.0.1:8080/v1")


if __name__ == "__main__":
    unittest.main()
