"""The learning pack shipped with a model, and the formats of its files.

pack/manifest.json
  {
    "format": "opencores-learn-pack/1",
    "model": "Core-1-mini",                    model name, shown in the UI
    "size_b": 4,                               parameters in billions (chooses the training preset)
    "suite":  {"file": "suite.jsonl",  "sha256": "...", "areas": ["coding", "math", "instruction", "test_writing"],
               "min_items_per_area": 30},
    "health": {"file": "health.jsonl", "sha256": "...", "min_pass": 4},
    "replay": {"file": "replay.jsonl", "sha256": "..."},
    "hf_config_dir": "hf-config",              optional: the base model's config.json and tokenizer files,
                                               needed to convert a PEFT adapter to GGUF
    "generated": {"math": {"generator": "math", "items": 400, "levels": [1, 2, 3]},
                  "instruction": {"generator": "instruction", "items": 400},
                  "heldback_items": 300},      optional: gate items generated on the machine (generators.py),
                                               added to the suite's items of that area; heldback_items per
                                               generated area come from a separate stream for `learn heldback`
    "heldback": {"file": "heldback.jsonl", "sha256": "..."}
                                               optional: shipped items held back from every adoption decision
                                               (same item format as the suite), used only by `learn heldback`
  }

min_items_per_area counts the generated items of an area too.

suite.jsonl and health.jsonl: one item per line.
  common:       id (unique), area (one of the manifest's areas; health items may use any), kind, prompt,
                max_tokens (default 512), think (default false)
  code_tests:   tests (assert statements), prefix (optional code put before the answer, e.g. imports or a
                stub), strip_model_tests (default true), reference (optional; `learn suite check` runs it)
  math_answer:  answer (a number, or a LaTeX answer with "format": "latex")
  instruction:  instructions: [{"id": "<one of scorers.INSTRUCTION_CHECKERS>", "kwargs": {...}}]
  test_writing: reference (a correct solution), buggy (list of wrong solutions, at least 3)

replay.jsonl: {"messages": [{"role": "user", "content": ...}, {"role": "assistant", "content": ...}],
               "kind": "general_code|math|instruction|...", "source": "...", "license": "..."}

The pack is installed read-only (files 0444, folder 0555) and its hashes are checked against the manifest
every time it is loaded; a mismatch stops the engine. The engine never writes to it."""
import os
import shutil
import stat

from .experience import validate_replay_row
from .jsonio import read_json, read_jsonl, sha256_file
from .scorers import INSTRUCTION_CHECKERS

KINDS = {"code_tests": ("tests",), "math_answer": ("answer",), "instruction": ("instructions",),
         "test_writing": ("reference", "buggy")}
FORMAT = "opencores-learn-pack/1"


class PackError(Exception):
    pass


def validate_items(items, areas=None, min_per_area=0, extra_counts=None):
    """extra_counts: {area: items generated on the machine}, counted towards min_per_area."""
    problems, ids, per_area = [], set(), {}
    for n, it in enumerate(items):
        where = f"item {n + 1} ({it.get('id', '?')})"
        if not isinstance(it, dict):
            problems.append(f"{where}: not an object")
            continue
        for k in ("id", "area", "kind", "prompt"):
            if not isinstance(it.get(k), str) or not it.get(k):
                problems.append(f"{where}: missing {k}")
        if it.get("id") in ids:
            problems.append(f"{where}: duplicate id")
        ids.add(it.get("id"))
        kind = it.get("kind")
        if kind not in KINDS:
            problems.append(f"{where}: unknown kind {kind}")
            continue
        for k in KINDS[kind]:
            if k not in it:
                problems.append(f"{where}: {kind} needs {k}")
        if kind == "instruction":
            for ins in it.get("instructions") or []:
                if ins.get("id") not in INSTRUCTION_CHECKERS:
                    problems.append(f"{where}: unsupported instruction {ins.get('id')}")
            if not it.get("instructions"):
                problems.append(f"{where}: no instructions")
        if kind == "test_writing" and len(it.get("buggy") or []) < 3:
            problems.append(f"{where}: test_writing needs at least 3 buggy versions")
        if kind == "math_answer" and it.get("format", "number") == "number":
            try:
                float(it.get("answer"))
            except (TypeError, ValueError):
                problems.append(f"{where}: answer is not a number (use format latex)")
        if areas is not None and it.get("area") not in areas:
            problems.append(f"{where}: area {it.get('area')} is not in the manifest")
        per_area[it.get("area")] = per_area.get(it.get("area"), 0) + 1
    for a in areas or []:
        have = per_area.get(a, 0) + int((extra_counts or {}).get(a, 0))
        if have < min_per_area:
            problems.append(f"area {a}: {have} items, at least {min_per_area} needed")
    return problems, per_area


def generated_counts(manifest):
    from .generators import areas_of
    return {a: int(c.get("items", 0)) for a, c in areas_of(manifest.get("generated")).items()}


class Pack:
    def __init__(self, folder):
        self.dir = folder
        self.manifest = read_json(os.path.join(folder, "manifest.json"))
        if not isinstance(self.manifest, dict) or self.manifest.get("format") != FORMAT:
            raise PackError(f"no valid learning pack in {folder}")

    def _file(self, key):
        entry = self.manifest.get(key)
        if not entry:
            return None
        path = os.path.join(self.dir, entry["file"])
        if not os.path.isfile(path):
            raise PackError(f"pack file missing: {entry['file']}")
        if sha256_file(path) != entry.get("sha256"):
            raise PackError(f"pack file changed since it was installed: {entry['file']}")
        return path

    def verify(self):
        """Checks every hash and the item formats. Returns a summary; raises PackError on any problem."""
        areas = self.areas
        suite = read_jsonl(self._file("suite"))
        problems = []
        if self.manifest.get("generated") is not None:
            from .generators import validate_config
            problems += validate_config(self.manifest["generated"])
            problems += [f"generated area {a} is not in the manifest's areas" for a in generated_counts(self.manifest)
                         if a not in areas]
        gen_counts = generated_counts(self.manifest) if not problems else {}
        p, per_area = validate_items(suite, areas, int(self.manifest["suite"].get("min_items_per_area", 0)), gen_counts)
        problems += p
        held = self.heldback()
        hb, _ = validate_items(held, areas)
        problems += ["heldback " + x for x in hb]
        shared = {i.get("id") for i in held} & {i.get("id") for i in suite}
        if shared:
            problems.append(f"heldback and suite share ids: {sorted(shared)[:5]}")
        hp = self._file("health")
        health = read_jsonl(hp) if hp else []
        hprob, _ = validate_items(health)
        problems += ["health " + p for p in hprob]
        rp = self._file("replay")
        replay = read_jsonl(rp) if rp else []
        for i, r in enumerate(replay):
            err = validate_replay_row(r)
            if err:
                problems.append(f"replay row {i + 1}: {err}")
                break
        if problems:
            raise PackError("; ".join(problems[:10]))
        out = {"model": self.manifest.get("model"), "areas": per_area, "suite_items": len(suite),
               "health_items": len(health), "replay_rows": len(replay), "suite_sha256": self.suite_sha256}
        if gen_counts:
            out["generated"] = gen_counts
            out["areas"] = {a: per_area.get(a, 0) + gen_counts.get(a, 0) for a in sorted(set(per_area) | set(gen_counts))}
        if held or self.manifest.get("generated", {}).get("heldback_items"):
            out["heldback_items"] = len(held) + int((self.manifest.get("generated") or {}).get("heldback_items", 0)) * len(gen_counts)
        return out

    @property
    def areas(self):
        return list(self.manifest["suite"]["areas"])

    @property
    def suite_sha256(self):
        return self.manifest["suite"]["sha256"]

    def suite(self):
        return read_jsonl(self._file("suite"))

    def heldback(self):
        """Shipped held-back items (never used for an adoption decision)."""
        p = self._file("heldback")
        return read_jsonl(p) if p else []

    @property
    def generated(self):
        return self.manifest.get("generated") or {}

    def health(self):
        p = self._file("health")
        return read_jsonl(p) if p else []

    @property
    def health_min_pass(self):
        return int((self.manifest.get("health") or {}).get("min_pass", 0))

    def replay(self):
        p = self._file("replay")
        return [r for r in read_jsonl(p) if validate_replay_row(r) is None] if p else []

    @property
    def hf_config_dir(self):
        d = self.manifest.get("hf_config_dir")
        return os.path.join(self.dir, d) if d else None

    @property
    def size_b(self):
        return self.manifest.get("size_b")


def install(src, dest):
    """Copies a pack into the state folder and makes it read-only. Verifies before and after."""
    Pack(src).verify()
    if os.path.exists(dest):
        _make_writable(dest)
        shutil.rmtree(dest)
    tmp = dest + ".tmp"
    if os.path.exists(tmp):
        _make_writable(tmp)
        shutil.rmtree(tmp)
    shutil.copytree(src, tmp)
    os.replace(tmp, dest)
    _make_readonly(dest)
    return Pack(dest).verify()


def _make_readonly(folder):
    for root, dirs, files in os.walk(folder):
        for f in files:
            os.chmod(os.path.join(root, f), stat.S_IRUSR | stat.S_IRGRP | stat.S_IROTH)
        os.chmod(root, stat.S_IRUSR | stat.S_IXUSR | stat.S_IRGRP | stat.S_IXGRP)


def _make_writable(folder):
    for root, dirs, files in os.walk(folder):
        os.chmod(root, stat.S_IRWXU)
        for f in files:
            os.chmod(os.path.join(root, f), stat.S_IRUSR | stat.S_IWUSR)
