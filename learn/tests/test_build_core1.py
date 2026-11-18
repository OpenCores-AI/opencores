"""The Core-1 pack builder (pack/build_core1.py) on small fake inputs: frontier selection, the held-back split,
test-writing mutants that fail the bank tests, the benchmark and replay guards, and a pack that builds, installs
and passes `suite check`."""
import json
import os
import subprocess
import sys
import tempfile
import unittest

from .helpers import APP_DIR, TempHome, rmtree
from learn import admin
from learn.sandbox import Runner
from learn.suite import Pack
from learn.testing import CachingRunner

sys.path.insert(0, os.path.join(APP_DIR, "learn", "pack"))
import build_core1  # noqa: E402

RUNNER = CachingRunner(Runner(min_level="hook"))


def fake_task(i, rate):
    entry = f"shift_{i}"
    sol = (f"def {entry}(xs, k):\n    out = []\n    for x in xs:\n        if x > {i}:\n            out.append(x * k)\n"
           f"        else:\n            out.append(x - k)\n    return out")
    stub = (f"from typing import List\n\ndef {entry}(xs: List[int], k: int) -> List[int]:\n"
            f"    \"\"\"Multiply each value above {i} by k and subtract k from the others.\n"
            f"    >>> {entry}([{i + 1}], 2)\n    [{2 * (i + 1)}]\n    \"\"\"\n")
    tests = [f"assert {entry}([], 3) == []", f"assert {entry}([{i + 1}], 2) == [{2 * (i + 1)}]",
             f"assert {entry}([{i}], 2) == [{i - 2}]", f"assert {entry}([{i + 5}, {i - 1}], 3) == [{3 * (i + 5)}, {i - 4}]",
             f"assert {entry}([{i + 2}], 0) == [0]"]
    return {"id": f"r3-{i:04d}", "entry": entry, "stub": stub, "solution": sol, "tests": tests, "base4b_rate": rate}


class BuildCore1(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="oc-build-core1-")
        rates = [0.25, 0.5, 0.75] * 8 + [0.0, 1.0] * 6 + [None] * 14  # 24 frontier, 12 outside, 14 unknown
        bank = [fake_task(i, r) for i, r in enumerate(rates)]
        bank.append({**fake_task(900, 0.5), "id": "humaneval-12"})  # names a benchmark: refused
        bank.append(fake_task(901, 0.5))  # its function is in the replay set: dropped
        bad = fake_task(902, 0.5)
        bad["tests"] = ["assert shift_902([], 1) == [1]"]  # reference fails: dropped
        bank.append(bad)
        self.bank = os.path.join(self.dir, "bank_code.jsonl")
        with open(self.bank, "w") as f:
            for r in bank:
                f.write(json.dumps(r) + "\n")
        self.replay = os.path.join(self.dir, "replay_4b.jsonl")
        with open(self.replay, "w") as f:
            for i in range(30):
                f.write(json.dumps({"kind": "general_code", "messages": [{"role": "user", "content": f"q{i}"},
                                                                          {"role": "assistant", "content": f"a{i}"}]}) + "\n")
            f.write(json.dumps({"kind": "general_code", "messages": [{"role": "user", "content": "write it"},
                                {"role": "assistant", "content": "def shift_901(xs, k):\n    return xs"}]}) + "\n")
        self.hf = os.path.join(self.dir, "hf-config-mini")
        os.makedirs(self.hf)
        with open(os.path.join(self.hf, "config.json"), "w") as f:
            json.dump({"model_type": "fake"}, f)
        self.out = os.path.join(self.dir, "src")

    def tearDown(self):
        rmtree(self.dir)

    def build(self, **kw):
        args = dict(hf_config=self.hf, model="Core-1-mini", size_b=4, min_coding=20, min_tw=8, heldback_share=0.2,
                    generated_math=40, generated_instruction=40, heldback_items=10, runner=RUNNER, log=lambda *_: None)
        args.update(kw)
        return build_core1.build(self.bank, self.replay, self.out, **args)

    def read(self, name):
        with open(os.path.join(self.out, name)) as f:
            return [json.loads(l) for l in f if l.strip()]

    def test_selection_and_guards(self):
        s = self.build()
        self.assertEqual(s["problems"], [])
        self.assertEqual(s["dropped"]["bank: names a public benchmark"], 1)
        self.assertEqual(s["dropped"]["bank: function defined in a replay row"], 1)
        self.assertEqual(s["dropped"]["bank: reference fails its tests"], 1)
        suite, held = self.read("suite.jsonl"), self.read("heldback.jsonl")
        code = [i for i in suite + held if i["area"] == "coding"]
        # 24 frontier items cover the 25 needed (20 / 0.8) only with one of unknown rate; never a rate of 0 or 1
        self.assertEqual(len(code), 25)
        self.assertTrue(all(i["base4b_rate"] is None or 0.25 <= i["base4b_rate"] <= 0.75 for i in code))
        self.assertEqual(sum(1 for i in code if i["base4b_rate"] is None), 1)
        self.assertEqual(len([i for i in held if i["area"] == "coding"]), 5)  # 20% held back
        self.assertFalse({i["id"] for i in suite} & {i["id"] for i in held})
        for it in code:
            self.assertIn("```python", it["prompt"])
            self.assertEqual(it["max_tokens"], 1200)
            self.assertEqual(it["prefix"], "from typing import List")
            self.assertTrue(RUNNER.passes(it["prefix"] + "\n" + it["reference"], it["tests"])[0])
        tw = [i for i in suite + held if i["area"] == "test_writing"]
        self.assertEqual(len(tw), 10)
        self.assertFalse({i["id"][3:] for i in tw} & {i["id"][5:] for i in code})  # different bank tasks
        for it in tw:
            self.assertGreaterEqual(len(it["buggy"]), 3)
            self.assertTrue(it["reference"].startswith("from typing import List"))  # runs on its own
            self.assertTrue(RUNNER.passes(it["reference"], it["tests"])[0])
            for b in it["buggy"]:
                self.assertFalse(RUNNER.passes(b, it["tests"])[0])
                self.assertIn("List", b)
        self.assertEqual(len(self.read("health.jsonl")), 8)
        self.assertEqual({h["area"] for h in self.read("health.jsonl")}, {"coding", "math", "instruction", "test_writing"})
        self.assertEqual(len(self.read("replay.jsonl")), 31)
        self.assertTrue(os.path.isfile(os.path.join(self.out, "hf-config", "config.json")))

    def test_too_few_items_is_a_problem(self):
        s = self.build(min_coding=200)
        self.assertTrue(any(p.startswith("coding:") for p in s["problems"]))

    def test_pack_builds_installs_and_checks(self):
        s = self.build()
        with open(os.path.join(self.out, "generated.json")) as f:
            gen = json.load(f)
        dest = os.path.join(self.dir, "Core-1-mini")
        res = admin.pack_build("Core-1-mini", 4, os.path.join(self.out, "suite.jsonl"), os.path.join(self.out, "health.jsonl"),
                               os.path.join(self.out, "replay.jsonl"), dest, os.path.join(self.out, "hf-config"),
                               min_per_area=8, generated=gen, heldback=os.path.join(self.out, "heldback.jsonl"))
        self.assertEqual(res["areas"], {"coding": 20, "instruction": 40, "math": 40, "test_writing": 8})
        m = Pack(dest).manifest
        self.assertEqual(m["suite"]["areas"], ["coding", "instruction", "math", "test_writing"])
        self.assertEqual(m["generated"]["math"]["items"], 40)
        self.assertIn("heldback", m)
        h = TempHome(pack=False)
        try:
            code, out, p = h.cli("pack", "install", dest)
            self.assertEqual(code, 0, p.stdout + p.stderr)
            code, out, p = h.cli("suite", "check")
            self.assertEqual(code, 0, out)
            self.assertEqual(out["generated_checked"], 80 + 20)
            self.assertEqual(out["checked"], 25 + 10 + 2 + 2)
        finally:
            h.cleanup()
        # the command line in build.json is the same build
        self.assertIn("--generated", s["pack_build_command"])

    def test_cli(self):
        p = subprocess.run([sys.executable, os.path.join(APP_DIR, "learn", "pack", "build_core1.py"), "--bank", self.bank,
                            "--replay", self.replay, "--out", self.out, "--min-coding", "20", "--min-test-writing", "8",
                            "--generated-math", "40", "--generated-instruction", "40"], capture_output=True, text=True, timeout=600)
        self.assertEqual(p.returncode, 0, p.stderr + p.stdout)
        self.assertIn("pack build learn/pack/Core-1-mini", p.stdout)


if __name__ == "__main__":
    unittest.main()
