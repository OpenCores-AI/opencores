"""Gate statistics: exact sign-test tails, the decision rule, and simulated false-adoption / false-rejection
rates. The simulated rates are printed so they can be reported; the assertions are bounds with margin."""
import math
import random
import sys
import unittest

from .helpers import APP_DIR  # noqa: F401
from learn import gate

AREAS = ["coding", "math", "instruction", "test_writing"]


def sc(**d):
    return {a: d.get(a, 0.0) for a in AREAS}


class Exact(unittest.TestCase):
    def test_binom_tail(self):
        self.assertEqual(gate.binom_tail(0, 5), 1.0)
        self.assertEqual(gate.binom_tail(6, 5), 0.0)
        self.assertAlmostEqual(gate.binom_tail(5, 5), 1 / 32)
        self.assertAlmostEqual(gate.binom_tail(9, 10), 11 / 1024)
        for m in range(1, 25):
            self.assertAlmostEqual(sum(math.comb(m, j) for j in range(m + 1)) / 2 ** m, gate.binom_tail(0, m))

    def test_thresholds_follow_item_count(self):
        self.assertIsNone(gate.min_count(5, 0.0125))  # 5 discordant items can never show a gain at alpha 0.0125
        self.assertEqual(gate.min_count(12, 0.0125), 11)
        self.assertEqual(gate.min_count(20, 0.0125), 16)
        ks = [gate.min_count(m, 0.0125) for m in range(7, 60)]
        self.assertTrue(all(b >= a for a, b in zip(ks, ks[1:])))


class Decide(unittest.TestCase):
    def base(self, n=40, p=0.5):
        rng = random.Random(3)
        return {a: [1.0 if rng.random() < p else 0.0 for _ in range(n)] for a in AREAS}

    def test_identical_is_rejected(self):
        cur = self.base()
        d = gate.decide(cur, {a: list(v) for a, v in cur.items()}, AREAS)
        self.assertFalse(d["adopt"])
        self.assertIn("not better", d["reasons"][0])

    def test_clear_gain_is_adopted(self):
        cur = self.base()
        new = {a: list(v) for a, v in cur.items()}
        new["coding"] = [1.0] * len(cur["coding"])
        d = gate.decide(cur, new, AREAS)
        self.assertTrue(d["adopt"], d["reasons"])
        self.assertEqual(d["better"], ["coding"])

    def test_gain_plus_regression_is_rejected(self):
        cur = self.base()
        new = {a: list(v) for a, v in cur.items()}
        new["coding"] = [1.0] * len(cur["coding"])
        ones = [i for i, x in enumerate(cur["math"]) if x == 1.0]
        for i in ones[:4]:  # lose 4 of 40 maths items, win none
            new["math"][i] = 0.0
        d = gate.decide(cur, new, AREAS)
        self.assertFalse(d["adopt"])
        self.assertEqual(d["worse"], ["math"])

    def test_fractional_scores(self):
        cur = {a: [0.5] * 30 for a in AREAS}
        new = {a: [0.5] * 30 for a in AREAS}
        new["test_writing"] = [0.75] * 30
        self.assertTrue(gate.decide(cur, new, AREAS)["adopt"])

    def test_missing_area_is_rejected(self):
        cur = self.base()
        new = {a: v for a, v in cur.items() if a != "math"}
        self.assertFalse(gate.decide(cur, new, AREAS)["adopt"])

    def test_informational_area_cannot_block_or_adopt_by_default(self):
        cur = self.base()
        cur["own_heldout"] = [0.0] * 30
        new = {a: list(v) for a, v in cur.items()}
        new["own_heldout"] = [1.0] * 30
        self.assertFalse(gate.decide(cur, new, AREAS)["adopt"])
        self.assertTrue(gate.decide(cur, new, AREAS, better_areas=AREAS + ["own_heldout"])["adopt"])
        new["own_heldout"] = [0.0] * 30
        cur["own_heldout"] = [1.0] * 30
        self.assertNotIn("own_heldout", gate.decide(cur, new, AREAS)["worse"])

    def test_record_has_thresholds(self):
        cur = self.base()
        d = gate.decide(cur, cur, AREAS)
        for a in AREAS:
            self.assertIn("k_better", d["areas"][a])
            self.assertIn("p_worse", d["areas"][a])
        self.assertEqual(d["params"]["alpha_worse"], 0.20)


class Detection(unittest.TestCase):
    """The detection limit and the honest per-area status (DESIGN-V2 1.3 and change #2)."""

    def test_mde_matches_the_design_table(self):
        # DESIGN-V2 1.3: alpha 0.0125 (four areas, Bonferroni), power 0.8
        for n, q, pts in ((165, 0.07, 6.4), (300, 0.07, 4.7), (1000, 0.07, 2.6), (300, 0.10, 5.6), (2000, 0.15, 2.7)):
            self.assertAlmostEqual(100 * gate.mde(n, q, 0.0125), pts, delta=0.1)
        self.assertEqual(gate.k_min(0.0125), 7)
        self.assertEqual(gate.k_min(0.05), 5)
        self.assertEqual(gate.k_min(0.20), 3)

    def test_status_too_few_changes(self):
        cur = {a: [0.0] * 40 for a in AREAS}
        new = {a: list(v) for a, v in cur.items()}
        for i in range(4):
            new["coding"][i] = 1.0  # 4 wins, 0 losses: impossible to call better at 0.0125 (needs 7)
        d = gate.decide(cur, new, AREAS)
        c = d["areas"]["coding"]
        self.assertFalse(d["adopt"])
        self.assertEqual(c["status"], "too_few_changes")
        self.assertEqual(c["status_text"], "not enough changed items to decide (4 < 7)")
        self.assertTrue(c["q_source"].startswith("assumed"))
        self.assertEqual(c["q"], gate.ASSUMED_Q)
        self.assertAlmostEqual(c["mde_better_points"], round(100 * gate.mde(40, 0.08, 0.0125), 1))
        self.assertEqual(d["detection"]["coding"]["status"], "too_few_changes")

    def test_status_no_detectable_change_uses_observed_q(self):
        n = 300
        cur = {a: [0.0] * n for a in AREAS}
        new = {a: list(v) for a, v in cur.items()}
        for i in range(12):  # 12 wins, 12 losses on coding: q = 24/300 observed
            new["coding"][i] = 1.0
            cur["coding"][100 + i] = 1.0
        d = gate.decide(cur, new, AREAS)
        c = d["areas"]["coding"]
        self.assertEqual(c["q_source"], "observed")
        self.assertAlmostEqual(c["q"], 0.08)
        self.assertEqual(c["status"], "no_detectable_change")
        self.assertEqual(c["status_text"], "no change this check can detect (it can detect changes of about 5 points or more)")

    def test_target_area_drops_bonferroni(self):
        cur = {a: [0.0] * 40 for a in AREAS}
        new = {a: list(v) for a, v in cur.items()}
        for i in range(6):  # 6 wins of 6: p = 1/64 = 0.0156; better at 0.05, not at 0.05/4
            new["coding"][i] = 1.0
        self.assertFalse(gate.decide(cur, new, AREAS)["adopt"])
        d = gate.decide(cur, new, AREAS, target_area="coding")
        self.assertTrue(d["adopt"], d["reasons"])
        self.assertEqual(d["params"]["mode"], "target")
        self.assertEqual(d["areas"]["coding"]["k_better"], 6)  # 6 of 6 needed at m = 6
        self.assertEqual(d["areas"]["math"]["tested_for"], ["worse"])
        self.assertIsNone(d["areas"]["math"].get("mde_better_points"))

    def test_target_area_other_areas_are_regression_checks_only(self):
        cur = {a: [0.0] * 40 for a in AREAS}
        new = {a: list(v) for a, v in cur.items()}
        new["math"] = [1.0] * 40
        d = gate.decide(cur, new, AREAS, target_area="coding")
        self.assertFalse(d["adopt"])
        self.assertEqual(d["better"], [])
        self.assertIn("not better on coding", d["reasons"][0])
        # A regression elsewhere still blocks a target gain.
        new = {a: list(v) for a, v in cur.items()}
        new["coding"] = [1.0] * 40
        cur["instruction"] = [1.0] * 40
        new["instruction"] = [1.0] * 30 + [0.0] * 10
        d = gate.decide(cur, new, AREAS, target_area="coding")
        self.assertFalse(d["adopt"])
        self.assertEqual(d["worse"], ["instruction"])

    def test_unknown_target_falls_back(self):
        cur = self.cur = {a: [0.0] * 40 for a in AREAS}
        d = gate.decide(cur, cur, AREAS, target_area="own_heldout")
        self.assertEqual(d["params"]["mode"], "bonferroni")
        self.assertIsNone(d["target_area"])

    def test_target_mode_false_adoption_and_curtailment(self):
        rng = random.Random(9)
        eq = gate.simulate(rng, 60, sc(), sims=1000, target_area="coding")
        self.assertLessEqual(eq, 0.05)  # one test at alpha 0.05 (the exact test is conservative)
        r = gate.simulate_curtailed(rng, 40, sc(coding=0.15), sims=300, target_area="coding")
        self.assertEqual(r["disagreements"], 0)
        print(f"\n  target mode, 60 items/area, equal candidates adopted: {eq:.3f}", file=sys.stderr)

    def test_paired_summary(self):
        base = [1.0] * 50 + [0.0] * 50
        cur = [1.0] * 50 + [1.0] * 10 + [0.0] * 40
        r = gate.paired_summary(base, cur)
        self.assertEqual(r["diff_points"], 10.0)
        self.assertEqual((r["wins"], r["losses"]), (10, 0))
        self.assertGreater(r["se_points"], 0)
        self.assertEqual(r["q"], 0.1)
        self.assertLess(r["ci95_points"][0], 10.0)


class Simulation(unittest.TestCase):
    """2,000 simulated candidates per scenario. Rates are printed for the report."""
    SIMS = 2000

    def rates(self, n, scen, keep=0.8):
        rng = random.Random(11)
        return {k: gate.simulate(rng, n, d, keep=keep, sims=self.SIMS) for k, d in scen.items()}

    def test_rates(self):
        scen = {"equal everywhere": sc(), "+5 coding": sc(coding=0.05), "+10 coding": sc(coding=0.10),
                "+15 coding": sc(coding=0.15), "+20 coding": sc(coding=0.20), "-10 maths only": sc(math=-0.10),
                "+15 coding -5 maths": sc(coding=0.15, math=-0.05), "+15 coding -10 maths": sc(coding=0.15, math=-0.10),
                "+20 coding -10 maths": sc(coding=0.20, math=-0.10)}
        table = {}
        for n in (40, 60, 75):
            table[n] = self.rates(n, scen)
        table["60, keep 0.6"] = self.rates(60, scen, keep=0.6)
        lines = ["", "  adoption rate (2,000 simulations each), items per area x 4 areas:",
                 "  scenario                 " + "".join(f"{str(k):>14}" for k in table)]
        for s in scen:
            lines.append(f"  {s:<24} " + "".join(f"{table[k][s]:>14.3f}" for k in table))
        print("\n".join(lines), file=sys.stderr)
        for k in table:
            # False adoption: equal candidates. The Bonferroni bound is 5%; measured far lower (discrete test).
            self.assertLessEqual(table[k]["equal everywhere"], 0.02)
            self.assertLessEqual(table[k]["-10 maths only"], 0.01)
        # A regression of 10 points next to a real gain is adopted in at most ~1 in 8 cases at 60+ items.
        self.assertLessEqual(table[60]["+15 coding -10 maths"], 0.13)
        self.assertLessEqual(table[75]["+15 coding -10 maths"], 0.13)
        # Power grows with the suite: a 20-point gain is adopted more often with more items.
        self.assertGreater(table[75]["+20 coding"], table[40]["+20 coding"])


class Curtailment(unittest.TestCase):
    """Stopping the candidate's evaluation early (gate.curtail) must give exactly the decisions of the full
    evaluation: the same adoption rates, no disagreement, so the false-adoption rate cannot rise."""

    def test_same_decisions_and_items_saved(self):
        rng = random.Random(5)
        lines = ["", "  early stop (checked every 5 items, interleaved areas), 40 items per area, 1,000 simulations:",
                 "  scenario                  adopt full  adopt early  disagree  share of items evaluated"]
        for name, d in (("equal everywhere", sc()), ("+15 coding", sc(coding=0.15)), ("-10 maths only", sc(math=-0.10)),
                        ("-20 maths only", sc(math=-0.20)), ("+15 coding -10 maths", sc(coding=0.15, math=-0.10))):
            r = gate.simulate_curtailed(rng, 40, d, sims=1000)
            lines.append(f"  {name:<24} {r['adoption_full']:>11.3f} {r['adoption_curtailed']:>12.3f} {r['disagreements']:>9} "
                         f"{r['mean_fraction_evaluated']:>25.3f}")
            self.assertEqual(r["disagreements"], 0)
            self.assertEqual(r["adoption_full"], r["adoption_curtailed"])
        print("\n".join(lines), file=sys.stderr)

    def test_interleaved_order(self):
        items = [{"id": f"{a}{i}", "area": a} for a in ("x", "y") for i in range(3)] + [{"id": "z0", "area": "z"}]
        self.assertEqual([i["id"] for i in gate.interleaved(items)], ["x0", "y0", "z0", "x1", "y1", "x2", "y2"])


if __name__ == "__main__":
    unittest.main()
