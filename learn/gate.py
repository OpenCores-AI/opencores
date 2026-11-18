"""The gate: a candidate adapter replaces the current model only if, on the fixed held-out suite shipped with
the model, it is not worse on ANY area beyond noise and better on at least one.

Statistics (per area, paired by item)
-------------------------------------
Both models answer the same n items greedily. For item i, d_i = candidate score - current score. Let
W = #{d_i > 0} (candidate wins), L = #{d_i < 0} (losses), m = W + L (discordant items; ties carry no
information about which model is better). If the two models are equally good on this area, each discordant
item is a win or a loss with probability 1/2, so W ~ Binomial(m, 1/2): the exact sign test (McNemar's exact
test when scores are 0/1). It makes no assumption about item difficulty and works for fractional scores.

  worse   p_worse  = P(Binomial(m, 1/2) >= L). The area counts as worse when p_worse < alpha_worse
          (default 0.20, one-sided, per area, with no multiplicity correction: being quick to call a
          regression is the safe side), or when the mean score drops by more than max_drop (default
          0.05, a floor that matters when few items changed).
  better  p_better = P(Binomial(m, 1/2) >= W). The area counts as better when p_better < alpha_better / K,
          K = the number of areas that may count as better (Bonferroni: the chance that an equal candidate
          looks better somewhere by luck is at most alpha_better, default 0.05).
  overall the mean over all items must not drop.
  adopt   no area worse, at least one area better, overall not worse.

Thresholds therefore follow from the item count: with m discordant items an area needs at least
k_better(m) wins to be "better" and reaches "worse" at k_worse(m) losses; both are reported in the
decision record. The price of a small suite is power: with 60 items per area and about 20% of items
changing between the two models (m = 12), "better" needs 11 or more wins out of 12 (k_better(12) = 11 at
alpha 0.0125), i.e. a gain of roughly 15 points on that area. Smaller real gains are rejected as noise.
That is deliberate: tests/test_gate.py measures the false-adoption and false-rejection rates by simulation.

Target area (DESIGN-V2 3.6, change #2; on by default, settings gate.target_area). A generation declares the
area most of its practice belongs to (coding for code practice). "Better" is then tested only there, at
alpha_better with no Bonferroni split; the other areas are regression checks only. Without a target (or with
the setting off) the rule above applies unchanged.

What the check can see (per area, in the decision record). With n items, m discordant and q = m/n (q = 0.08
assumed when m < 10, and the record says so), the smallest true change it detects 80% of the time is
  MDE = (z_{1-alpha} + z_{0.8}) * sqrt(q / n)        (normal approximation of the paired sign test)
with alpha = alpha_better / K for "better" and alpha_worse for "worse". And "better" needs at least k_min
discordant items whatever happens on them (k_min = 7 at 0.05/4, 5 at 0.05). Each area gets an honest status:
"better", "worse", "not enough changed items to decide (m < k_min)", or "no change this check can detect (it
can detect changes of about N points or more)".

Why alpha_worse = 0.20 and not 0.05 or 0.10 (simulated, 60 items per area, 80% of answers unchanged):
a candidate +15 points on coding but -10 on maths is adopted 17% of the time at 0.10 and 9% at 0.20,
while a candidate +15 on coding and equal elsewhere is adopted 49% and 39% of the time. Missing a regression
hurts the user; missing a gain only delays it, so the default leans to rejection."""
import math
from statistics import NormalDist

DEFAULT_MAX_DROP = 0.05
ASSUMED_Q = 0.08  # discordance assumed when too few items changed to estimate it (measured 0.07-0.09, DESIGN-V2 1.3)
MIN_DISCORDANT_FOR_Q = 10
POWER = 0.8


def binom_tail(k, m):
    """P(X >= k) for X ~ Binomial(m, 1/2), exact."""
    if k <= 0:
        return 1.0
    if k > m:
        return 0.0
    return sum(math.comb(m, j) for j in range(k, m + 1)) / 2 ** m


def min_count(m, alpha):
    """Smallest k with P(X >= k) <= alpha for X ~ Binomial(m, 1/2), or None when even k = m is not enough."""
    for k in range(0, m + 1):
        if binom_tail(k, m) <= alpha:
            return k
    return None


def k_min(alpha):
    """Fewest discordant items with which "better" (or "worse") is possible at all at level alpha."""
    m = 0
    while 0.5 ** m > alpha:
        m += 1
    return m


def mde(n, q, alpha, power=POWER):
    """Minimum detectable change of the mean (as a fraction, 0.05 = 5 points), one-sided, normal approximation."""
    if not n:
        return None
    nd = NormalDist()
    return (nd.inv_cdf(1 - alpha) + nd.inv_cdf(power)) * math.sqrt(q / n)


def detection(n, m, alpha_better=None, alpha_worse=0.20):
    """What the paired check on this area can see. alpha_better None: the area is a regression check only."""
    if m >= MIN_DISCORDANT_FOR_Q and n:
        q, src = m / n, "observed"
    else:
        q, src = ASSUMED_Q, f"assumed (only {m} changed items; at least {MIN_DISCORDANT_FOR_Q} needed to estimate it)"
    out = {"q": round(q, 4), "q_source": src, "mde_worse_points": _pts(mde(n, q, alpha_worse)),
           "k_min_worse": k_min(alpha_worse)}
    if alpha_better is not None:
        out.update(mde_better_points=_pts(mde(n, q, alpha_better)), k_min_better=k_min(alpha_better),
                   alpha_better_used=alpha_better)
    return out


def _pts(x):
    return None if x is None else round(100 * x, 1)


def status_of(c):
    """The honest per-area status: (code, text)."""
    if c.get("worse"):
        return "worse", "worse"
    if c.get("better"):
        return "better", "better"
    m = c["discordant"]
    if c.get("gate_role") == "informational" and c.get("mde_better_points") is None:
        return "informational", "informational only (never decides)"
    if c.get("mde_better_points") is not None:
        if m < c["k_min_better"]:
            return "too_few_changes", f"not enough changed items to decide ({m} < {c['k_min_better']})"
        return "no_detectable_change", (f"no change this check can detect (it can detect changes of about "
                                        f"{c['mde_better_points']:g} points or more)")
    if m < c["k_min_worse"]:
        return "too_few_changes", f"not enough changed items to decide ({m} < {c['k_min_worse']})"
    return "no_detectable_change", (f"no regression this check can detect (it can detect drops of about "
                                    f"{c['mde_worse_points']:g} points or more)")


def compare_area(cur, cand):
    if len(cur) != len(cand):
        raise ValueError("paired scores must have the same length")
    d = [b - a for a, b in zip(cur, cand)]
    w = sum(x > 1e-12 for x in d)
    los = sum(x < -1e-12 for x in d)
    n = len(d)
    return {"n": n, "wins": w, "losses": los, "discordant": w + los,
            "current": sum(cur) / n if n else 0.0, "candidate": sum(cand) / n if n else 0.0,
            "diff": sum(d) / n if n else 0.0,
            "p_better": binom_tail(w, w + los), "p_worse": binom_tail(los, w + los)}


def decide(cur_by_area, cand_by_area, required_areas, alpha_better=0.05, alpha_worse=0.20, max_drop=DEFAULT_MAX_DROP,
           better_areas=None, target_area=None):
    """cur_by_area / cand_by_area: {area: [scores in item order]}. required_areas: the shipped suite's areas,
    which must all be present and none worse. better_areas: areas that may count as better (default: the
    required ones; an extra informational area such as own_heldout may be added by the caller).
    target_area: when given (and one of required_areas), "better" is tested only on it, at alpha_better with no
    Bonferroni split, and better_areas is ignored; the other areas are regression checks only.
    Returns the decision record (a dict)."""
    mode = "bonferroni"
    if target_area is not None and target_area in required_areas:
        better_areas, mode = [target_area], "target"
    else:
        target_area = None
    better_areas = list(better_areas or required_areas)
    k = len(better_areas)
    per, reasons = {}, []
    missing = [a for a in required_areas if a not in cur_by_area or a not in cand_by_area]
    if missing:
        return {"adopt": False, "reasons": [f"no scores for area {a}" for a in missing], "areas": {}}
    for area in sorted(set(cur_by_area) & set(cand_by_area)):
        c = compare_area(cur_by_area[area], cand_by_area[area])
        m = c["discordant"]
        c["k_better"] = min_count(m, alpha_better / k) if area in better_areas else None
        c["k_worse"] = min_count(m, alpha_worse)
        c["worse"] = area in required_areas and (c["p_worse"] < alpha_worse or c["diff"] < -max_drop)
        c["better"] = area in better_areas and c["p_better"] < alpha_better / k and c["diff"] > 0
        c["gate_role"] = "required" if area in required_areas else "informational"
        c["tested_for"] = (["better"] if area in better_areas else []) + (["worse"] if area in required_areas else [])
        c.update(detection(c["n"], m, alpha_better / k if area in better_areas else None, alpha_worse))
        c["status"], c["status_text"] = status_of(c)
        per[area] = c
    worse = [a for a in per if per[a]["worse"]]
    better = [a for a in per if per[a]["better"]]
    allc = [x for a in required_areas for x in cur_by_area[a]]
    alln = [x for a in required_areas for x in cand_by_area[a]]
    overall = {"current": sum(allc) / len(allc), "candidate": sum(alln) / len(alln)}
    overall["diff"] = overall["candidate"] - overall["current"]
    for a in worse:
        reasons.append(f"worse on {a}: {per[a]['current']:.3f} -> {per[a]['candidate']:.3f} "
                       f"({per[a]['wins']} wins, {per[a]['losses']} losses, p={per[a]['p_worse']:.3f})")
    if not better:
        if target_area is not None:
            reasons.append(f"not better on {target_area} (the area this generation practised) beyond noise: "
                           f"{per[target_area]['status_text']}")
        else:
            reasons.append("not better on any area beyond noise")
    if overall["diff"] < 0:
        reasons.append(f"overall mean drops {overall['current']:.3f} -> {overall['candidate']:.3f}")
    adopt = not worse and bool(better) and overall["diff"] >= 0
    if adopt:
        reasons = [f"better on {', '.join(better)}; not worse on any area"]
    detection_summary = {a: {"status": c["status"], "text": c["status_text"],
                             "detects_points": c.get("mde_better_points") if c.get("mde_better_points") is not None
                             else c["mde_worse_points"], "q": c["q"], "q_source": c["q_source"],
                             "changed": c["discordant"], "n": c["n"]} for a, c in per.items()}
    return {"adopt": adopt, "reasons": reasons, "areas": per, "better": better, "worse": worse, "overall": overall,
            "target_area": target_area, "detection": detection_summary,
            "params": {"alpha_better": alpha_better, "alpha_worse": alpha_worse, "max_drop": max_drop,
                       "better_areas": better_areas, "required_areas": list(required_areas), "mode": mode,
                       "target_area": target_area, "power": POWER, "assumed_q": ASSUMED_Q,
                       "test": "exact sign test on paired item scores (McNemar exact for 0/1)"}}


def paired_summary(cur, cand, alpha=0.05):
    """Paired difference of two models on the same items (informational; never an adoption decision): mean
    difference, its standard error, a 95% interval, the sign-test counts and the detection limit."""
    c = compare_area(cur, cand)
    n = c["n"]
    d = [b - a for a, b in zip(cur, cand)]
    mean = c["diff"]
    var = sum((x - mean) ** 2 for x in d) / (n - 1) if n > 1 else 0.0
    se = math.sqrt(var / n) if n else 0.0
    det = detection(n, c["discordant"], alpha_better=alpha / 2)  # two-sided at alpha
    return {"n": n, "base": round(c["current"], 4), "current": round(c["candidate"], 4),
            "diff_points": round(100 * mean, 2), "se_points": round(100 * se, 2),
            "ci95_points": [round(100 * (mean - 1.96 * se), 2), round(100 * (mean + 1.96 * se), 2)],
            "wins": c["wins"], "losses": c["losses"], "p_two_sided": round(min(1.0, 2 * min(c["p_better"], c["p_worse"])), 4),
            "detects_points": det["mde_better_points"], "q": det["q"], "q_source": det["q_source"]}


# ---------------------------------------------------------------- stopping the evaluation early (curtailment)

def best_completion(partial_by_area, best=1.0):
    """{area: [score or None]} -> the same with every missing candidate score set to the best possible."""
    return {a: [best if x is None else x for x in xs] for a, xs in partial_by_area.items()}


def curtail(cur_by_area, partial_by_area, required_areas, **kw):
    """Exact early stop for the candidate's evaluation. Returns the decision record if the candidate would be
    rejected even if it answered every item not yet evaluated perfectly, else None.

    This never changes a decision: every rule of decide() is monotone in the candidate's scores (a higher score
    can only turn a loss into a tie or a tie into a win, which lowers p_worse's evidence, raises the wins and
    the means), so if the best possible completion is rejected, every completion is. The false-adoption rate
    is therefore exactly that of the full evaluation (simulate_curtailed checks it); only time is saved, and
    only when the candidate is already clearly worse somewhere."""
    d = decide(cur_by_area, best_completion(partial_by_area), required_areas, **kw)
    return None if d["adopt"] else d


def interleaved(items):
    """Item order for the candidate's evaluation: round robin over the areas, so that an early stop can
    happen as soon as any one area is decided."""
    by_area = {}
    for it in items:
        by_area.setdefault(it["area"], []).append(it)
    out, i = [], 0
    while any(i < len(v) for v in by_area.values()):
        for a in sorted(by_area):
            if i < len(by_area[a]):
                out.append(by_area[a][i])
        i += 1
    return out


# ---------------------------------------------------------------- simulation (used by the tests and `learn gate simulate`)

def simulate(rng, n_per_area, deltas, base_mean=0.7, keep=0.8, sims=2000, **kw):
    """Fraction of simulated candidates adopted. deltas: {area: true change of the mean score}.
    Item difficulty varies (per-item probability p_i drawn around base_mean). The current model answers item
    i correctly when U_i < p_i. The candidate reuses the same U_i with probability `keep` (a small adapter
    leaves most answers unchanged) and draws a fresh one otherwise, and answers correctly when
    V_i < p_i + delta. Under delta = 0 the two models are exactly equally good."""
    areas = list(deltas)
    adopted = 0
    for _ in range(sims):
        cur, cand = {}, {}
        for a in areas:
            cs, ns = [], []
            for _i in range(n_per_area):
                p = min(0.98, max(0.02, rng.betavariate(base_mean * 4, (1 - base_mean) * 4)))
                u = rng.random()
                v = u if rng.random() < keep else rng.random()
                cs.append(1.0 if u < p else 0.0)
                ns.append(1.0 if v < min(1.0, max(0.0, p + deltas[a])) else 0.0)
            cur[a], cand[a] = cs, ns
        if decide(cur, cand, areas, **kw)["adopt"]:
            adopted += 1
    return adopted / sims


def simulate_curtailed(rng, n_per_area, deltas, base_mean=0.7, keep=0.8, sims=2000, check_every=5, **kw):
    """Same candidates as simulate(); evaluates them item by item in interleaved order with curtail() checked
    every `check_every` items. Returns {"adoption_full", "adoption_curtailed", "disagreements",
    "mean_fraction_evaluated"}: the two adoption rates must be equal and disagreements 0."""
    areas = list(deltas)
    full = cut = disagree = 0
    fractions = []
    for _ in range(sims):
        cur, cand = {}, {}
        for a in areas:
            cs, ns = [], []
            for _i in range(n_per_area):
                p = min(0.98, max(0.02, rng.betavariate(base_mean * 4, (1 - base_mean) * 4)))
                u = rng.random()
                v = u if rng.random() < keep else rng.random()
                cs.append(1.0 if u < p else 0.0)
                ns.append(1.0 if v < min(1.0, max(0.0, p + deltas[a])) else 0.0)
            cur[a], cand[a] = cs, ns
        d_full = decide(cur, cand, areas, **kw)["adopt"]
        order = [(a, i) for i in range(n_per_area) for a in areas]
        partial = {a: [None] * n_per_area for a in areas}
        stopped_at = len(order)
        for k, (a, i) in enumerate(order, 1):
            partial[a][i] = cand[a][i]
            if k % check_every == 0 and k < len(order) and curtail(cur, partial, areas, **kw) is not None:
                stopped_at = k
                break
        d_cut = False if stopped_at < len(order) else decide(cur, cand, areas, **kw)["adopt"]
        full += d_full
        cut += d_cut
        disagree += d_full != d_cut
        fractions.append(stopped_at / len(order))
    return {"adoption_full": full / sims, "adoption_curtailed": cut / sims, "disagreements": disagree,
            "mean_fraction_evaluated": round(sum(fractions) / sims, 3)}
