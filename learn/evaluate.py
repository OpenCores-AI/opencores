"""Runs gate items against a served model. Greedy decoding (temperature 0, fixed seed), thinking off unless
the item asks for it. Each finished item is appended to the results file, so an evaluation split over
several idle windows, or killed, resumes at the next item."""
from .jsonio import append_jsonl, read_jsonl
from .scorers import score
from .prompts import SOLVE


def results(path):
    """Last row per item id."""
    return {r["id"]: r for r in read_jsonl(path) if "id" in r}


def run_items(client, items, path, runner, should_stop=lambda: False, on_item=lambda: None):
    """Returns True when every item has a result."""
    done = results(path)
    for it in items:
        if it["id"] in done:
            continue
        if should_stop():
            return False
        answer = client.chat([{"role": "user", "content": it["prompt"]}], 1, 0.0, 1.0, int(it.get("max_tokens", 512)),
                             0, bool(it.get("think", False)))[0]
        s, note = score(it, answer, runner)
        append_jsonl(path, {"id": it["id"], "area": it["area"], "score": s, "note": note})
        on_item()
    return True


def heldout_items(rows):
    """Gate items made from the generation's held-out verified exercises (area own_heldout): the same SOLVE
    prompt it practised with, scored by the accepted tests."""
    out = []
    for r in rows:
        out.append({"id": "own-" + r["id"], "area": "own_heldout", "kind": "code_tests", "prompt": SOLVE.format(task=r["task"]),
                    "tests": r["tests"], "max_tokens": 1200})
    return out


def scores_by_area(res, items):
    """{area: [score of each item in suite order]}; None when an item has no result."""
    out = {}
    for it in items:
        r = res.get(it["id"])
        if r is None:
            return None
        out.setdefault(it["area"], []).append(float(r["score"]))
    return out

