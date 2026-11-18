"""Mock model, provider and trainer, and a synthetic learning pack. Used by the tests, and by app developers to
exercise the Learning page without a model: set settings.train.backend = "mock" and a "mock" section
(see make_mock_settings). Mock mode never loads a model and never trains anything.

The mock model is deterministic: every answer is a function of the prompt and the seed. For gate items,
an item is answered correctly when hash(item id) < skill[area], so a candidate with a higher skill on an
area answers a superset of the items right and equal skills give identical answers."""
import contextlib
import hashlib
import json
import os

from .jsonio import atomic_write_json, sha256_file
from .suite import FORMAT


def h01(*parts):
    return int(hashlib.sha256("|".join(map(str, parts)).encode()).hexdigest()[:12], 16) / 16 ** 12


BANK = [
    {"name": "clamp_sum",
     "statement": "Write a function clamp_sum(values, lo, hi) that returns the sum of the integers in the list values after "
                  "clamping each value into the closed interval [lo, hi]. If lo > hi, raise ValueError. An empty list returns 0.",
     "solution": "def clamp_sum(values, lo, hi):\n    if lo > hi:\n        raise ValueError('lo > hi')\n    total = 0\n"
                 "    for v in values:\n        if v < lo:\n            v = lo\n        elif v > hi:\n            v = hi\n"
                 "        total += v\n    return total",
     "buggy": "def clamp_sum(values, lo, hi):\n    if lo > hi:\n        raise ValueError('lo > hi')\n    total = 0\n"
              "    for v in values:\n        if v < lo:\n            v = lo\n        total += v\n    return total",
     "tests": "assert clamp_sum([], 0, 10) == 0\nassert clamp_sum([1, 2, 3], 0, 10) == 6\nassert clamp_sum([-5, 5, 15], 0, 10) == 15\n"
              "assert clamp_sum([20], 0, 10) == 10\nassert clamp_sum([0, 10], 0, 10) == 10\nassert clamp_sum([-1], -1, -1) == -1\n"
              "assert clamp_sum([3], 1, 1) == 1\ntry:\n    clamp_sum([1], 5, 1)\n    assert False\nexcept ValueError:\n    pass",
     "weak": "assert clamp_sum([], 0, 1) == 0\nassert clamp_sum([], 0, 2) == 0\nassert clamp_sum([], 1, 2) == 0\n"
             "assert clamp_sum([], 0, 3) == 0\nassert clamp_sum([], 2, 3) == 0\nassert clamp_sum([], 0, 9) == 0"},
    {"name": "run_length",
     "statement": "Write a function run_length(s) that returns the run-length encoding of the string s as a list of "
                  "(character, count) tuples, one per maximal run of equal characters, in order. The empty string returns [].",
     "solution": "def run_length(s):\n    out = []\n    for ch in s:\n        if out and out[-1][0] == ch:\n"
                 "            out[-1] = (ch, out[-1][1] + 1)\n        else:\n            out.append((ch, 1))\n    return out",
     "buggy": "def run_length(s):\n    out = []\n    for ch in s:\n        if out and out[-1][0] == ch:\n"
              "            out[-1] = (ch, out[-1][1] + 1)\n        else:\n            out.append((ch, 0))\n    return out",
     "tests": "assert run_length('') == []\nassert run_length('a') == [('a', 1)]\nassert run_length('aaa') == [('a', 3)]\n"
              "assert run_length('aab') == [('a', 2), ('b', 1)]\nassert run_length('abba') == [('a', 1), ('b', 2), ('a', 1)]\n"
              "assert run_length('zzzzzz') == [('z', 6)]",
     "weak": "assert isinstance(run_length(''), list)\nassert isinstance(run_length('a'), list)\nassert isinstance(run_length('ab'), list)\n"
             "assert len(run_length('')) == 0\nassert run_length('') == []\nassert type(run_length('x')) is list"},
    {"name": "second_largest",
     "statement": "Write a function second_largest(nums) that returns the second largest distinct value in the list of integers "
                  "nums, or None when nums has fewer than two distinct values.",
     "solution": "def second_largest(nums):\n    vals = sorted(set(nums))\n    if len(vals) < 2:\n        return None\n    return vals[-2]",
     "buggy": "def second_largest(nums):\n    if len(nums) < 2:\n        return None\n    return sorted(nums)[-2]",
     "tests": "assert second_largest([]) is None\nassert second_largest([5]) is None\nassert second_largest([5, 5]) is None\n"
              "assert second_largest([1, 2]) == 1\nassert second_largest([3, 1, 2]) == 2\nassert second_largest([-1, -5, -3]) == -3\n"
              "assert second_largest([7, 7, 3, 3]) == 3",
     "weak": "assert second_largest([]) is None\nassert second_largest([1]) is None\nassert second_largest([2]) is None\n"
             "assert second_largest([3]) is None\nassert second_largest([4, 4]) is None\nassert second_largest([0]) is None"},
    {"name": "is_leap",
     "statement": "Write a function is_leap(year) that returns True when the positive integer year is a leap year in the "
                  "Gregorian calendar (divisible by 4, except centuries, which must be divisible by 400), else False.",
     "solution": "def is_leap(year):\n    if year % 400 == 0:\n        return True\n    if year % 100 == 0:\n        return False\n"
                 "    return year % 4 == 0",
     "buggy": "def is_leap(year):\n    return year % 4 == 0",
     "tests": "assert is_leap(2000) is True\nassert is_leap(1900) is False\nassert is_leap(2024) is True\nassert is_leap(2023) is False\n"
              "assert is_leap(2100) is False\nassert is_leap(1600) is True\nassert is_leap(4) is True",
     "weak": "assert is_leap(2024) in (True, False)\nassert is_leap(2023) in (True, False)\nassert is_leap(4) in (True, False)\n"
             "assert is_leap(8) in (True, False)\nassert is_leap(12) in (True, False)\nassert is_leap(16) in (True, False)"},
]


def fence(code):
    return f"```python\n{code}\n```"


def with_mock_answers(it):
    """Generated gate items (generators.py) carry no mock answers: a right one is made from the item itself (the
    exact answer, or the instruction witness) and a wrong one that the scorer rejects."""
    if "mock_good" in it:
        return it
    it = dict(it)
    if it["kind"] == "math_answer":
        it["mock_good"], it["mock_bad"] = f"Working.\nAnswer: {it['answer']}", f"Answer: {float(it['answer']) + 1}"
    elif it["kind"] == "instruction":
        from .generators import witness
        it["mock_good"], it["mock_bad"] = witness(it["instructions"]) or "", ""
    else:
        it["mock_good"], it["mock_bad"] = fence(it.get("reference") or ""), "I do not know."
    return it


class MockModel:
    def __init__(self, items=(), skills=None, healthy=True, solve_skill=0.75, adapter="base"):
        self.items = {it["prompt"]: with_mock_answers(it) for it in items}
        self.skills = skills or {}
        self.healthy_flag, self.solve_skill, self.adapter = healthy, solve_skill, adapter
        self.calls = 0

    def identity(self):
        return f"mock:{self.adapter}"

    def healthy(self, timeout=5):
        return True

    def runtime_id(self):
        return "mock"

    def chat(self, messages, n=1, temperature=0.0, top_p=1.0, max_tokens=512, seed=0, think=False):
        self.calls += n
        prompt = messages[-1]["content"]
        return [self._answer(prompt, seed + i) for i in range(n)]

    def _answer(self, prompt, seed):
        it = self.items.get(prompt)
        if it is not None:
            if it["area"] == "health":
                good = self.healthy_flag
            else:
                good = h01(it["id"]) < self.skills.get(it["area"], 0.5)
            return it["mock_good"] if good else it["mock_bad"]
        if prompt.startswith(("Write one new self-contained", "Below is a programming request")):
            return BANK[int(h01("propose", prompt, seed) * len(BANK))]["statement"]
        if prompt.startswith("You failed this task"):
            t = BANK[int(h01("practice", prompt, seed) * len(BANK))]
            return t["statement"] + "\n\n" + fence(t["tests"])
        for t in BANK:
            if t["statement"] in prompt:
                if "Write tests for this task" in prompt:
                    return fence(t["tests"] if h01("verify", prompt, seed) < 0.8 else t["weak"])
                if "Write the solution" in prompt:
                    return fence(t["solution"] if h01("solve", prompt, seed) < self.solve_skill else t["buggy"])
                if "estimate how likely" in prompt:
                    return "likely"
        return "I do not know."


class MockProvider:
    def __init__(self, items, base_skills, solve_skill=0.75):
        self.items, self.base_skills, self.solve_skill = list(items), dict(base_skills), solve_skill

    def _model(self, path):
        skills, healthy, name = self.base_skills, True, "base"
        if path:
            with open(path) as f:
                data = json.load(f)
            skills, healthy, name = data["skills"], data.get("healthy", True), sha256_file(path)[:12]
        return MockModel(self.items, skills, healthy, self.solve_skill, name)

    @contextlib.contextmanager
    def current(self, active):
        yield self._model(active.get("adapter"))

    @contextlib.contextmanager
    def served(self, serving_format, path):
        yield self._model(path)


class MockTrainer:
    """Pretends to train in `steps` steps (checkpointed), then writes adapter.mock.json with the skills the
    test wants the candidate to have."""
    name = "mock"
    output_format = "mock"

    def __init__(self, candidate_skills=None, healthy=True, steps=3, fail=False):
        self.candidate_skills, self.healthy, self.steps, self.fail = candidate_skills or {}, healthy, steps, fail

    def available(self):
        return True, ""

    def train(self, data_dir, out_dir, preset, n_train, should_stop, epochs=1):
        from .engine import checkpoint
        final = os.path.join(out_dir, "final")
        if os.path.isfile(os.path.join(final, "adapter.mock.json")):
            return {"status": "done", "adapter_dir": final, "format": "mock"}
        if self.fail:
            return {"status": "failed", "log": ""}
        os.makedirs(out_dir, exist_ok=True)
        prog_path = os.path.join(out_dir, "progress.json")
        try:
            with open(prog_path) as f:
                done = json.load(f)["done"]
        except (OSError, ValueError, KeyError):
            done = 0
        while done < self.steps:
            if should_stop():
                return {"status": "stopped"}
            done += 1
            atomic_write_json(prog_path, {"done": done, "total": self.steps})
            checkpoint("train:step")
        tmp = final + ".tmp"
        os.makedirs(tmp, exist_ok=True)
        atomic_write_json(os.path.join(tmp, "adapter.mock.json"),
                          {"skills": self.candidate_skills, "healthy": self.healthy,
                           "train_sha256": sha256_file(os.path.join(data_dir, "train.jsonl"))})
        os.replace(tmp, final)
        return {"status": "done", "adapter_dir": final, "format": "mock"}


# ---------------------------------------------------------------- synthetic pack

AREAS = ["coding", "math", "instruction", "test_writing"]


def synthetic_items(per_area=12):
    items = []
    for i in range(per_area):
        k = i + 2
        items.append({"id": f"code-{i:03d}", "area": "coding", "kind": "code_tests",
                      "prompt": f"Write a Python function times_{i}(x) that returns x multiplied by {k}. Answer with the function in one python code block.",
                      "tests": f"assert times_{i}(3) == {3 * k}\nassert times_{i}(0) == 0\nassert times_{i}(-2) == {-2 * k}",
                      "max_tokens": 200,
                      "mock_good": fence(f"def times_{i}(x):\n    return x * {k}"),
                      "mock_bad": fence(f"def times_{i}(x):\n    return x + {k}")})
        a, b = 3 + i, 7 + 2 * i
        items.append({"id": f"math-{i:03d}", "area": "math", "kind": "math_answer",
                      "prompt": f"What is {a} times {b}? Reason briefly, then end with 'Answer: <number>'.",
                      "answer": str(a * b), "max_tokens": 200,
                      "mock_good": f"{a} x {b} = {a * b}.\nAnswer: {a * b}", "mock_bad": f"Answer: {a * b + 1}"})
        items.append({"id": f"inst-{i:03d}", "area": "instruction", "kind": "instruction",
                      "prompt": f"Describe the number {i} in one sentence, in lowercase letters only and without any commas.",
                      "instructions": [{"id": "change_case:all_lowercase"}, {"id": "punctuation:no_comma"}], "max_tokens": 100,
                      "mock_good": f"the number {i} is a small whole number", "mock_bad": f"The number {i}, a small number."})
        items.append({"id": f"tw-{i:03d}", "area": "test_writing", "kind": "test_writing",
                      "prompt": f"Write assert-based tests for a function add_{i}(x) that returns x + {k}. Answer with the tests in one python code block.",
                      "reference": f"def add_{i}(x):\n    return x + {k}",
                      "buggy": [f"def add_{i}(x):\n    return x + {k + 1}", f"def add_{i}(x):\n    return x", f"def add_{i}(x):\n    return x - {k}"],
                      "max_tokens": 200,
                      "mock_good": fence(f"assert add_{i}(1) == {1 + k}\nassert add_{i}(0) == {k}"),
                      "mock_bad": fence(f"assert add_{i}(1) > -100")})
    return items


def health_items():
    return [
        {"id": "h-code", "area": "health", "kind": "code_tests", "prompt": "Write a Python function inc(x) that returns x + 1.",
         "tests": "assert inc(1) == 2", "max_tokens": 120, "mock_good": fence("def inc(x):\n    return x + 1"), "mock_bad": "..."},
        {"id": "h-math", "area": "health", "kind": "math_answer", "prompt": "What is 2 + 2? End with 'Answer: <number>'.",
         "answer": "4", "max_tokens": 50, "mock_good": "Answer: 4", "mock_bad": "Answer: 5"},
        {"id": "h-inst", "area": "health", "kind": "instruction", "prompt": "Say hello in lowercase.",
         "instructions": [{"id": "change_case:all_lowercase"}], "max_tokens": 20, "mock_good": "hello", "mock_bad": "HELLO"},
    ]


def replay_rows(n=40):
    return [{"messages": [{"role": "user", "content": f"What is {i} + {i}?"}, {"role": "assistant", "content": f"{2 * i}"}],
             "kind": "math", "source": "synthetic", "license": "CC0"} for i in range(n)]


def make_pack(folder, per_area=12, min_items_per_area=10, health_min_pass=2, placeholder=False, generated=None,
              heldback=0):
    """generated: a manifest "generated" section (generators.py); heldback: number of synthetic items per area
    moved from the suite into heldback.jsonl."""
    os.makedirs(folder, exist_ok=True)
    items = synthetic_items(per_area + heldback)
    held = []
    if heldback:
        per = {}
        keep = []
        for it in items:
            per[it["area"]] = per.get(it["area"], 0) + 1
            (held if per[it["area"]] > per_area else keep).append(it)
        items = keep
    if generated:
        gen_areas = {a for a in generated if a != "heldback_items"}
        items = [it for it in items if it["area"] not in gen_areas or int(it["id"].split("-")[1]) < 2]
    files = {"suite": ("suite.jsonl", items), "health": ("health.jsonl", health_items()),
             "replay": ("replay.jsonl", replay_rows())}
    if held:
        files["heldback"] = ("heldback.jsonl", held)
    manifest = {"format": FORMAT, "model": "PLACEHOLDER" if placeholder else "Mock-1", "size_b": 4}
    if placeholder:
        manifest["placeholder"] = True
        manifest["note"] = ("PLACEHOLDER: a synthetic suite for tests and UI development. It cannot judge a real "
                            "model; the engine refuses to use it outside mock mode.")
    for key, (name, rows) in files.items():
        p = os.path.join(folder, name)
        with open(p, "w") as f:
            for r in rows:
                f.write(json.dumps(r) + "\n")
        manifest[key] = {"file": name, "sha256": sha256_file(p)}
    manifest["suite"].update(areas=AREAS, min_items_per_area=min_items_per_area)
    if generated:
        manifest["generated"] = generated
    manifest["health"]["min_pass"] = health_min_pass
    atomic_write_json(os.path.join(folder, "manifest.json"), manifest)
    return folder


def make_mock_settings(base=None, candidate=None, healthy=True, tasks=4, hooks_log=None):
    """Settings for a mock run: no idle/power restrictions, tiny practice, mock backend."""
    return {"enabled": True, "max_minutes_per_day": 600, "max_load_per_cpu": 1e9, "idle_minutes": 1,
            "practice": {"tasks_per_generation": tasks, "n_solve": 5, "n_verify": 2, "max_user_seeds": 2},
            "train": {"backend": "mock", "min_examples": 1},
            "sandbox": {"min_level": "hook"},
            "mock": {"base_skills": base or {a: 0.6 for a in AREAS},
                     "candidate_skills": candidate or {a: 0.6 for a in AREAS}, "healthy": healthy},
            "hooks": {k: ["/bin/sh", "-c", f"echo {k} >> '{hooks_log}'"] for k in ("stop_serving", "start_serving")} if hooks_log else {}}


class CachingRunner:
    """The real sandbox runner with a memo of results by program text (tests only: the mock model repeats
    the same programs many times). Never used by the engine in normal operation."""

    def __init__(self, inner):
        self.inner, self.memo, self.min_level = inner, {}, inner.min_level

    def check(self):
        return self.inner.check()

    def run(self, code, timeout=None):
        key = (code, timeout)
        if key not in self.memo:
            self.memo[key] = self.inner.run(code, timeout)
        return self.memo[key]

    def passes(self, solution, tests, timeout=None):
        return self.run(solution + "\n\n" + tests + "\n", timeout)

    def mutation_score(self, solution, tests, limit=10):
        from .sandbox import mutation_score
        return mutation_score(solution, tests, limit, self)
