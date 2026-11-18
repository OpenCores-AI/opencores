"""Builds the source folder of the real Core-1 mini (4B) or Core-1 (9B) learning pack, to pass to `learn pack build`.

Inputs (paths as arguments):
  --bank       bank_code.jsonl: round-3 code tasks {id, entry, stub (signature + docstring with examples),
               solution (reference), tests (asserts), base4b_rate (pass rate of the base 4B over 4 samples, or null)}
  --replay     replay_4b.jsonl or replay_9b.jsonl: {"kind", "messages"} rows, already sampled and contamination-filtered
  --hf-config  hf-config-mini/ or hf-config-9b/: the base model's config and tokenizer files

Suite design (DESIGN-V2 3.6):
  coding        code_tests items from bank tasks whose base4b_rate lies in [0.25, 0.75] (frontier: chosen by another
                model's sampled rate, never by the shipped model's greedy result), filled with tasks of unknown rate
                when there are too few. Prompt: the COMPLETE style the model was trained on (prompts.py) with the
                task's stub; scored by the bank tests; max_tokens 1200. Every reference must pass its tests.
  test_writing  other bank tasks: the reference plus 3-4 buggy versions made by sandbox.mutants(), each of which
                FAILS the bank tests (checked in the sandbox here); mutants that only return None are skipped.
  math, instruction
                generated on each machine (generators.py), declared in the manifest's "generated" section.
  held back     20% of the coding and test-writing items (chosen by a hash of the id) go to heldback.jsonl:
                never used for an adoption decision, only by `learn heldback`.
  health        8 easy hand-written items, 2 per area.

Guards: a bank row that names a public benchmark (HumanEval, MBPP, GSM8K, MATH, IFEval, APPS, LiveCodeBench) in
any field is refused; a coding or test-writing item whose function definition appears in a replay row is dropped
(the gate must be disjoint from the training data).

    python3 learn/pack/build_core1.py --bank bank_code.jsonl --replay replay_4b.jsonl --hf-config hf-config-mini \\
        --model Core-1-mini --out /tmp/core1-mini-src
    # then the command printed in /tmp/core1-mini-src/build.json, e.g.
    python3 -m learn pack build learn/pack/Core-1-mini --model Core-1-mini --size-b 4 \\
        --suite /tmp/core1-mini-src/suite.jsonl --health /tmp/core1-mini-src/health.jsonl \\
        --replay /tmp/core1-mini-src/replay.jsonl --heldback /tmp/core1-mini-src/heldback.jsonl \\
        --generated /tmp/core1-mini-src/generated.json --hf-config /tmp/core1-mini-src/hf-config --min-per-area 150
"""
import argparse
import hashlib
import json
import os
import re
import shutil
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from learn import sandbox  # noqa: E402
from learn.experience import validate_replay_row  # noqa: E402
from learn.prompts import COMPLETE  # noqa: E402
from learn.textutil import block  # noqa: E402

FRONTIER = (0.25, 0.75)
CODE_MAX_TOKENS = 1200
TW_SUFFIX = ("\n\nWrite tests for this function as plain assert statements. They must pass on a correct implementation "
             "and fail on implementations with small mistakes. Do not write the function itself. Answer with only the "
             "tests in one python code block.")
BENCHMARKS = re.compile(r"human[\s_-]?eval|\bmbpp\b|gsm8k|\bifeval\b|hendrycks|\bMATH[\s_-]?500\b|\bapps\b|livecodebench",
                        re.I)
HF_FILES = ("config.json", "generation_config.json", "tokenizer.json", "tokenizer_config.json", "vocab.json",
            "merges.txt", "chat_template.jinja", "special_tokens_map.json", "added_tokens.json", "tokenizer.model")
CODE_SUFFIX = "\n\nAnswer with only the function in one python code block."

HEALTH = [
    {"id": "health-code-1", "area": "coding", "kind": "code_tests",
     "prompt": "Write a Python function `add(a, b)` that returns the sum of a and b." + CODE_SUFFIX,
     "tests": "assert add(2, 3) == 5\nassert add(-1, 1) == 0\nassert add(0, 0) == 0",
     "reference": "def add(a, b):\n    return a + b", "max_tokens": 300},
    {"id": "health-code-2", "area": "coding", "kind": "code_tests",
     "prompt": "Write a Python function `reverse_string(s)` that returns s reversed." + CODE_SUFFIX,
     "tests": "assert reverse_string('abc') == 'cba'\nassert reverse_string('') == ''\nassert reverse_string('a') == 'a'",
     "reference": "def reverse_string(s):\n    return s[::-1]", "max_tokens": 300},
    {"id": "health-math-1", "area": "math", "kind": "math_answer",
     "prompt": "What is 17 + 25? End with a line 'Answer: <number>'.", "answer": "42", "max_tokens": 200},
    {"id": "health-math-2", "area": "math", "kind": "math_answer",
     "prompt": "A box holds 6 eggs. How many eggs are in 7 boxes? End with a line 'Answer: <number>'.", "answer": "42",
     "max_tokens": 200},
    {"id": "health-inst-1", "area": "instruction", "kind": "instruction",
     "prompt": "Write one sentence about the sea in lowercase letters only.",
     "instructions": [{"id": "change_case:all_lowercase"}], "max_tokens": 120},
    {"id": "health-inst-2", "area": "instruction", "kind": "instruction",
     "prompt": "Name two fruits. Do not use any commas.", "instructions": [{"id": "punctuation:no_comma"}], "max_tokens": 120},
    {"id": "health-tw-1", "area": "test_writing", "kind": "test_writing",
     "prompt": "Here is a Python function `is_even`:\n\n```python\ndef is_even(n):\n    return n % 2 == 0\n```" + TW_SUFFIX,
     "reference": "def is_even(n):\n    return n % 2 == 0",
     "buggy": ["def is_even(n):\n    return n % 2 == 1", "def is_even(n):\n    return n % 3 == 0", "def is_even(n):\n    return True"],
     "max_tokens": 400},
    {"id": "health-tw-2", "area": "test_writing", "kind": "test_writing",
     "prompt": "Here is a Python function `square`:\n\n```python\ndef square(x):\n    return x * x\n```" + TW_SUFFIX,
     "reference": "def square(x):\n    return x * x",
     "buggy": ["def square(x):\n    return x + x", "def square(x):\n    return x * x + 1", "def square(x):\n    return x"],
     "max_tokens": 400},
]


def _h(s):
    return int(hashlib.sha256(str(s).encode()).hexdigest()[:12], 16)


def read_jsonl(path):
    out = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            if line.strip():
                out.append(json.loads(line))
    return out


def write_jsonl(path, rows):
    with open(path, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")


def tests_text(t):
    return t if isinstance(t, str) else "\n".join(t)


def imports_of(stub):
    """Import lines at the top of a stub: the item's prefix, so an answer without them still runs."""
    return "\n".join(l for l in stub.splitlines() if re.match(r"\s*(import|from)\s+\w", l) and not l.startswith(" "))


def check_bank_row(r):
    for k in ("id", "entry", "stub", "solution", "tests"):
        if not r.get(k):
            return f"missing {k}"
    if BENCHMARKS.search(json.dumps(r)):
        return "names a public benchmark"
    return None


def replay_index(replay):
    """All replay text, to drop gate items whose function definition the model will be trained on."""
    return "\n".join(m.get("content") or "" for r in replay for m in r.get("messages") or [])


def in_replay(entry, text):
    return bool(entry) and re.search(r"def\s+" + re.escape(entry) + r"\s*\(", text) is not None


def coding_item(r, i):
    stub = r["stub"].rstrip()
    return {"id": f"code-{r['id']}", "area": "coding", "kind": "code_tests",
            "prompt": COMPLETE[i % len(COMPLETE)].format(stub=block(stub)), "tests": tests_text(r["tests"]),
            "prefix": imports_of(stub), "reference": r["solution"], "max_tokens": CODE_MAX_TOKENS,
            "base4b_rate": r.get("base4b_rate")}


def test_writing_item(r, runner, seed):
    """None when fewer than 3 mutants fail the bank tests. The reference and the buggy versions carry the stub's
    imports, so each runs on its own (the scorer runs the model's tests against them as they are)."""
    imports = imports_of(r["stub"])
    ref = r["solution"].strip()
    if imports and imports not in ref:
        ref = imports + "\n\n" + ref
    tests = tests_text(r["tests"])
    buggy = []
    for m in sandbox.mutants(ref, limit=40, seed=seed):
        if len(buggy) >= 4:
            break
        if m.count("return None") > ref.count("return None") or m.strip() == ref.strip():
            continue  # a mutant that just returns None is too easy to catch
        if not runner.passes(m, tests)[0]:
            buggy.append(m)
    if len(buggy) < 3:
        return None
    return {"id": f"tw-{r['id']}", "area": "test_writing", "kind": "test_writing",
            "prompt": f"Here is a Python function `{r['entry']}`:\n\n```python\n{ref.strip()}\n```" + TW_SUFFIX,
            "reference": ref, "buggy": buggy, "tests": tests, "max_tokens": CODE_MAX_TOKENS}


def split_heldback(items, share):
    order = sorted(items, key=lambda it: _h("heldback|" + it["id"]))
    k = int(round(len(order) * share))
    held = {it["id"] for it in order[:k]}
    return [it for it in items if it["id"] not in held], [it for it in items if it["id"] in held]


def build(bank_path, replay_path, out, hf_config=None, model="Core-1-mini", size_b=None, min_coding=300, min_tw=150,
          max_coding=None, max_tw=None, heldback_share=0.2, generated_math=400, generated_instruction=400,
          heldback_items=300, runner=None, log=print):
    """Writes suite.jsonl, health.jsonl, replay.jsonl, heldback.jsonl, generated.json, hf-config/ and build.json into
    out. Returns the summary (also in build.json); summary["problems"] is empty when the pack can be built."""
    runner = runner or sandbox.Runner(min_level="hook")
    problems, dropped = [], {}

    def drop(why):
        dropped[why] = dropped.get(why, 0) + 1

    replay = []
    for n, r in enumerate(read_jsonl(replay_path)):
        err = validate_replay_row(r)
        if err:
            problems.append(f"replay row {n + 1}: {err}")
            continue
        replay.append({"messages": r["messages"], "kind": r.get("kind", "general"),
                       "source": r.get("source", f"{model} training data"), "license": r.get("license", "apache-2.0")})
    rtext = replay_index(replay)

    bank, seen = [], set()
    for r in read_jsonl(bank_path):
        why = check_bank_row(r)
        if why:
            drop(f"bank: {why}")
            continue
        if r["id"] in seen or r["entry"] in seen:
            drop("bank: duplicate id or entry")
            continue
        seen.update((r["id"], r["entry"]))
        if in_replay(r["entry"], rtext):
            drop("bank: function defined in a replay row")
            continue
        if not runner.passes(imports_of(r["stub"]) + "\n" + r["solution"], tests_text(r["tests"]))[0]:
            drop("bank: reference fails its tests")
            continue
        bank.append(r)
    bank.sort(key=lambda r: _h("order|" + str(r["id"])))

    def rate(r):
        x = r.get("base4b_rate")
        return x if isinstance(x, (int, float)) else None

    frontier = [r for r in bank if rate(r) is not None and FRONTIER[0] <= rate(r) <= FRONTIER[1]]
    unknown = [r for r in bank if rate(r) is None]
    need_code = -(-min_coding * 100 // int(round((1 - heldback_share) * 100)))  # suite >= min after the hold-back
    chosen = list(frontier)
    if len(chosen) < need_code:
        chosen += unknown[: need_code - len(chosen)]
    if max_coding:
        chosen = chosen[:max_coding]
    chosen_ids = {r["id"] for r in chosen}
    coding = [coding_item(r, i) for i, r in enumerate(chosen)]

    need_tw = -(-min_tw * 100 // int(round((1 - heldback_share) * 100)))
    tw = []
    rest = [r for r in bank if r["id"] not in chosen_ids]
    target_tw = max_tw or need_tw
    for i, r in enumerate(rest):
        if len(tw) >= target_tw:
            break
        item = test_writing_item(r, runner, seed=i)
        if item is None:
            drop("test_writing: fewer than 3 mutants fail the tests")
            continue
        tw.append(item)

    code_suite, code_held = split_heldback(coding, heldback_share)
    tw_suite, tw_held = split_heldback(tw, heldback_share)
    if len(code_suite) < min_coding:
        problems.append(f"coding: {len(code_suite)} suite items, {min_coding} needed ({len(frontier)} frontier, "
                        f"{len(unknown)} of unknown rate in the bank)")
    if len(tw_suite) < min_tw:
        problems.append(f"test_writing: {len(tw_suite)} suite items, {min_tw} needed")

    os.makedirs(out, exist_ok=True)
    write_jsonl(os.path.join(out, "suite.jsonl"), code_suite + tw_suite)
    write_jsonl(os.path.join(out, "heldback.jsonl"), code_held + tw_held)
    write_jsonl(os.path.join(out, "health.jsonl"), HEALTH)
    write_jsonl(os.path.join(out, "replay.jsonl"), replay)
    generated = {"math": {"generator": "math", "items": generated_math},
                 "instruction": {"generator": "instruction", "items": generated_instruction},
                 "heldback_items": heldback_items}
    with open(os.path.join(out, "generated.json"), "w") as f:
        json.dump(generated, f, indent=1)
    if hf_config:
        dst = os.path.join(out, "hf-config")
        if os.path.exists(dst):
            shutil.rmtree(dst)
        os.makedirs(dst)
        for name in HF_FILES:
            if os.path.exists(os.path.join(hf_config, name)):
                shutil.copy2(os.path.join(hf_config, name), dst)
        if not os.path.exists(os.path.join(dst, "config.json")):
            problems.append("hf-config: no config.json")
    min_per_area = min(min_coding, min_tw, generated_math, generated_instruction)
    cmd = ["python3", "-m", "learn", "pack", "build", f"learn/pack/{model}", "--model", model, "--size-b", str(size_b or 4),
           "--suite", os.path.join(out, "suite.jsonl"), "--health", os.path.join(out, "health.jsonl"),
           "--replay", os.path.join(out, "replay.jsonl"), "--heldback", os.path.join(out, "heldback.jsonl"),
           "--generated", os.path.join(out, "generated.json"), "--min-per-area", str(min_per_area)]
    if hf_config:
        cmd += ["--hf-config", os.path.join(out, "hf-config")]
    rates = [rate(r) for r in chosen]
    summary = {"model": model, "size_b": size_b, "bank_rows_usable": len(bank), "frontier_in_bank": len(frontier),
               "unknown_rate_in_bank": len(unknown),
               "coding": {"suite": len(code_suite), "heldback": len(code_held),
                          "frontier": sum(1 for x in rates if x is not None), "unknown_rate": sum(1 for x in rates if x is None)},
               "test_writing": {"suite": len(tw_suite), "heldback": len(tw_held)},
               "generated": generated, "health": len(HEALTH), "replay_rows": len(replay), "dropped": dropped,
               "problems": problems, "pack_build_command": cmd}
    with open(os.path.join(out, "build.json"), "w") as f:
        json.dump(summary, f, indent=1)
    log(json.dumps({k: v for k, v in summary.items() if k != "pack_build_command"}, indent=1))
    return summary


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--bank", required=True)
    ap.add_argument("--replay", required=True)
    ap.add_argument("--hf-config")
    ap.add_argument("--out", required=True)
    ap.add_argument("--model", default="Core-1-mini")
    ap.add_argument("--size-b", type=float)
    ap.add_argument("--min-coding", type=int, default=300)
    ap.add_argument("--min-test-writing", type=int, default=150)
    ap.add_argument("--max-coding", type=int)
    ap.add_argument("--max-test-writing", type=int)
    ap.add_argument("--heldback-share", type=float, default=0.2)
    ap.add_argument("--generated-math", type=int, default=400)
    ap.add_argument("--generated-instruction", type=int, default=400)
    ap.add_argument("--heldback-items", type=int, default=300, help="generated held-back items per generated area")
    a = ap.parse_args(argv)
    size = a.size_b or (9 if a.model == "Core-1" else 4)
    s = build(a.bank, a.replay, a.out, a.hf_config, a.model, size, a.min_coding, a.min_test_writing, a.max_coding,
              a.max_test_writing, a.heldback_share, a.generated_math, a.generated_instruction, a.heldback_items)
    print(" ".join(s["pack_build_command"]))
    return 1 if s["problems"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
