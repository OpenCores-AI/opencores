"""One practice exercise, end to end, with the acceptance rule of opencores-core/train/selfloop.py:

  1. propose   the model writes an exercise (from a topic, from one of the user's own runs, or as an easier
               step toward a task it failed before)
  2. verify    it writes independent test suites for its own exercise (suites with fewer than 6 asserts are
               dropped)
  3. solve     it attempts the exercise n_solve times, independently
  4. accept    a suite is trusted only if at least half of the attempts, and at least two, pass all of it;
               the suite passed by the most attempts is kept; and it must reject at least 70% of the mutants
               of the shortest passing attempt
  5. the row records every attempt and its test log, for the training examples (dataset.py)

Stricter than the cloud loop, and on by default (settings.practice.require_suite_agreement): every other
valid suite must also pass the majority's solutions, which catches a wrong-but-agreeing majority when one
suite read the statement differently (see tests/test_verify.py). The rule never becomes weaker than the
cloud loop; switching it off gives exactly the cloud rule.

Known limit, measured in the tests: if the attempts AND the chosen suite share the same misreading of the
statement, the exercise is accepted with a wrong expectation. Agreement and mutation testing check that
tests and code are consistent and strong, not that they match the author's intent."""
from .jsonio import short_hash
from .prompts import LEVELS, PRACTICE, PROPOSE, SOLVE, VERIFY, from_user
from .textutil import code_blocks, count_asserts, first_code, suite_code


def spec_key(spec):
    return short_hash(f"{spec['kind']}|{spec['i']}|{spec['seed_id']}")


def propose(model, spec, seed):
    """Returns (task statement, suites proposed along with it)."""
    kind = spec["kind"]
    if kind == "practice":
        o = model.chat([{"role": "user", "content": PRACTICE.format(task=spec["task"])}], 1, 0.9, 0.95, 1200, seed)
        text = o[0] if o else ""
        blocks = code_blocks(text)
        return text.split("```")[0].strip(), blocks[:1]
    if kind == "user":
        prompt = from_user(spec["seed"])
    else:
        prompt = PROPOSE.format(topic=spec["topic"], context=spec["context"], level=spec["level"], desc=LEVELS[spec["level"]])
    o = model.chat([{"role": "user", "content": prompt}], 1, 0.9, 0.95, 600, seed)
    return (o[0] if o else "").split("```")[0].strip(), []


def judge(task, suites, codes, runner, cfg):
    """The acceptance rule on given suites and attempts. Returns a dict with ok and the details. Pure apart
    from sandboxed execution, so the tests can feed it hand-written cases."""
    min_asserts = cfg.get("min_asserts", 6)
    threshold = cfg.get("mutation_threshold", 0.7)
    suites = [s for s in dict.fromkeys(suites) if count_asserts(s) >= min_asserts]
    out = {"ok": False, "suites": len(suites), "attempts": len(codes)}
    if not suites or len(codes) < 2:
        out["reason"] = "no valid suite" if not suites else "too few attempts"
        return out
    results = {}
    best = None
    for s in suites:
        res = [runner.passes(c, s) for c in codes]
        results[s] = res
        good = [c for c, (ok, _) in zip(codes, res) if ok]
        if len(good) * 2 >= len(codes) and len(good) >= 2 and (best is None or len(good) > best[0]):
            best = (len(good), s, res)
    if not best:
        out["reason"] = "no suite passed by at least half of the attempts and two of them"
        return out
    _, tests, res = best
    if cfg.get("require_suite_agreement"):
        majority = [i for i, (ok, _) in enumerate(res) if ok]
        for s, r in results.items():
            if s != tests and not all(r[i][0] for i in majority):
                out["reason"] = "the independent suites disagree on the majority's solutions"
                return out
    good = sorted({c for c, (ok, _) in zip(codes, res) if ok}, key=len)
    ms = runner.mutation_score(good[0], tests)
    out["mutation_score"] = ms
    if ms is None or ms < threshold:
        out["reason"] = "suite too weak: no mutants" if ms is None else f"suite too weak: kills {ms:.0%} of mutants"
        return out
    out.update(ok=True, tests=tests, solution=good[0],
               attempts=[{"code": c, "ok": ok, "log": "" if ok else log[-600:]} for c, (ok, log) in zip(codes, res)])
    return out


def practice_one(model, spec, runner, cfg, seed=0):
    """Runs one exercise. Returns the row appended to the practice log (selfgen.jsonl)."""
    n_solve = max(2, int(cfg.get("n_solve", 5)))
    n_verify = max(1, int(cfg.get("n_verify", 2)))
    import time
    t0 = time.time()
    row = {"key": spec_key(spec), "ok": False, "kind": spec["kind"], "source": spec.get("source", spec["kind"])}
    if spec.get("origin"):
        row["origin"] = spec["origin"]
    if spec.get("topic"):
        row["topic"] = spec["topic"]
    task, suites = propose(model, spec, seed)
    if not 80 <= len(task) <= 2000:
        row["reason"] = "statement too short or too long"
        return row
    tid = short_hash(task)
    ver = model.chat([{"role": "user", "content": VERIFY.format(task=task)}], n_verify, 0.5, 0.95, 1500, seed + 100)
    sol = model.chat([{"role": "user", "content": SOLVE.format(task=task)}], n_solve, 0.8, 0.95, 1500, seed + 200)
    suites = suites + [suite_code(v) for v in ver]
    codes = [first_code(s) for s in sol]
    verdict = judge(task, suites, codes, runner, cfg)
    if verdict["ok"]:
        row.update(ok=True, id=tid, task=task, tests=verdict["tests"], mutation_score=verdict["mutation_score"],
                   solution=verdict["solution"], attempts=verdict["attempts"])
    else:
        row.update(id=tid, task=task, reason=verdict.get("reason"))
    row["seconds"] = round(time.time() - t0, 1)
    return row


def pass_rate(row):
    att = row.get("attempts") or []
    return sum(bool(x["ok"]) for x in att) / len(att) if att else None


def is_heldout(tid, percent):
    """Same idea as build_sft.is_heldout: a fixed share of exercise ids never used for training."""
    try:
        return int(tid, 16) % 100 < percent
    except (TypeError, ValueError):
        return False


def origin_of(row):
    """"model" when the exercise descends only from model-written tasks (a topic exercise of the model's own,
    or a practice step toward a task of that kind), else "user" (seeded by the user's work, or unknown)."""
    if row.get("kind") == "topic" and row.get("source", "self") == "self":
        return "model"
    if row.get("kind") == "practice" and row.get("origin") == "model":
        return "model"
    return "user"
