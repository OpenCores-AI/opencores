"""Training examples from the verified practice of one generation, ported from selfloop.build (which
follows build_sft2.py): own passing solutions (solve_own), the same as a docstring completion (complete),
the accepted tests (verifier), a repair of a failed attempt given its real error (repair), and how often it
succeeded (predict), mixed with replay rows shipped with the model.

Differences from the cloud loop, all on the side of caution:
  - replay_ratio defaults to 1.0 (half the mix is replay) instead of 0.5: round 3 found narrow practice
    made the models worse at general tasks;
  - examples longer than the training preset's sequence length are dropped instead of cut;
  - held-out exercises (verify.is_heldout) never enter training: they measure the practice area at the gate.
Output: train.jsonl and valid.jsonl in the mlx-lm chat format ({"messages": [...]}), which the torch
backend reads too."""
import collections
import os
import random

from .jsonio import atomic_write_jsonl, read_jsonl
from .prompts import COMPLETE, PREDICT, REPAIR, SOLVE, VERIFY
from .textutil import block, label, with_docstring
from .verify import is_heldout


def approx_tokens(row):
    return sum(len(m["content"]) for m in row["messages"]) // 3 + 8 * len(row["messages"])


def own_examples(rows, rng, heldout_percent):
    out, counts, seen = [], collections.Counter(), set()

    def add(kind, user, assistant):
        out.append({"kind": kind, "messages": [{"role": "user", "content": user}, {"role": "assistant", "content": assistant}]})
        counts[kind] += 1

    for t in rows:
        if not t.get("ok") or t["id"] in seen or is_heldout(t["id"], heldout_percent):
            continue
        seen.add(t["id"])
        att = t["attempts"]
        rate = sum(x["ok"] for x in att) / len(att)
        good = [x["code"] for x in att if x["ok"]]
        fails = [x for x in att if not x["ok"] and 20 < len(x["code"]) < 3000]
        target = rng.choice(good)
        if rate < 1.0 or rng.random() < 0.25:
            add("solve_own", SOLVE.format(task=t["task"]), block(target))
        if rng.random() < 0.35:
            d = with_docstring(target, t["task"])
            if d:
                add("complete", rng.choice(COMPLETE).format(stub=block(d[0])), block(d[1]))
        add("verifier", VERIFY.format(task=t["task"]), block(t["tests"]))
        if fails:
            x = rng.choice(fails)
            add("repair", REPAIR.format(task=t["task"], code=x["code"], log=x["log"][-500:]), block(target))
        if rng.random() < 0.5:
            add("predict", PREDICT.format(task=t["task"]), label(rate))
    return out, counts, len(seen)


def build(rows, replay, gen_number, out_dir, replay_ratio=1.0, max_tokens=2048, heldout_percent=10, valid_share=0.05):
    rng = random.Random(100 + gen_number)
    own, counts, tasks = own_examples(rows, rng, heldout_percent)
    dropped = 0
    kept = []
    for r in own:
        if approx_tokens(r) <= max_tokens:
            kept.append(r)
        else:
            dropped += 1
    own = kept
    old = [r for r in replay if approx_tokens(r) <= max_tokens]
    rng.shuffle(old)
    want = int(round(len(own) * replay_ratio))
    mix = own + [{"kind": "replay:" + str(r.get("kind", "general")), "messages": r["messages"]} for r in old[:want]]
    rng.shuffle(mix)
    n_valid = max(1, int(len(mix) * valid_share)) if len(mix) >= 20 else 0
    valid, train = mix[:n_valid], mix[n_valid:]
    os.makedirs(out_dir, exist_ok=True)
    atomic_write_jsonl(os.path.join(out_dir, "train.jsonl"), train)
    atomic_write_jsonl(os.path.join(out_dir, "valid.jsonl"), valid or train[:1])
    return {"tasks": tasks, "own_examples": len(own), "replay_examples": min(want, len(old)),
            "replay_available": len(replay), "dropped_too_long": dropped, "train": len(train), "valid": len(valid),
            "kinds": dict(counts), "approx_train_tokens": sum(approx_tokens(r) for r in train)}


def load_rows(*paths):
    out = []
    for p in paths:
        out += read_jsonl(p)
    return out
