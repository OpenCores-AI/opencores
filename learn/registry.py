"""Adopted generations, the active pointer, the history, rollback.

active.json is the single source of truth for what the model server loads:
  {"generation": "gen-0003" | null, "adapter": "<abs path of the serving file>" | null,
   "sha256": "<of that file>" | null, "format": "gguf-lora" | "mlx-adapter" | ..., "updated_at": <unix s>}
null means the shipped model with no adapter. The app's start command reads it (APP-INTEGRATION.md) and
must refuse an adapter whose hash does not match (it then starts the shipped model and tells the engine).

history.jsonl is append-only. Every entry carries `prev` (the hash of the previous entry), its own `hash`
(sha256 of the canonical JSON of the entry without hash and hmac) and `hmac` (HMAC-SHA256 of the hash with
a key kept in secret.key, mode 0600). Editing, removing or reordering an entry breaks the chain, and
`learn history --verify` reports where. The key never leaves the machine and is unreadable from the
sandbox (Seatbelt, or Landlock/bwrap on Linux, hide $OPENCORES_HOME).

Rollback targets: any adopted generation still stored, or "base" (the shipped model). A rejected candidate
is never a target: it did not pass the gate."""
import hashlib
import hmac
import os
import shutil
import time

from .jsonio import append_jsonl, atomic_write_json, dumps, read_json, read_jsonl, sha256_file, sha256_text
from .paths import gen_number


class RegistryError(Exception):
    pass


class History:
    def __init__(self, paths):
        self.paths = paths

    def _key(self):
        path = self.paths.secret
        try:
            with open(path, "rb") as f:
                key = f.read()
            if len(key) >= 32:
                return key
        except FileNotFoundError:
            pass
        os.makedirs(os.path.dirname(path), exist_ok=True)
        key = os.urandom(32)
        fd = os.open(path + ".tmp", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "wb") as f:
            f.write(key)
            f.flush()
            os.fsync(f.fileno())
        if os.path.exists(path):  # another process created it first
            os.remove(path + ".tmp")
            return self._key()
        os.replace(path + ".tmp", path)
        return key

    def entries(self):
        return read_jsonl(self.paths.history)

    def append(self, entry):
        rows = self.entries()
        prev = rows[-1]["hash"] if rows else "0" * 64
        e = dict(entry)
        e.update(seq=len(rows) + 1, time=e.get("time") or int(time.time()), prev=prev)
        e.pop("hash", None)
        e.pop("hmac", None)
        h = sha256_text(dumps(e))
        e["hash"] = h
        e["hmac"] = hmac.new(self._key(), h.encode(), hashlib.sha256).hexdigest()
        append_jsonl(self.paths.history, e)
        return e

    def verify(self):
        """Returns {ok, entries, problems}."""
        rows = self.entries()
        problems = []
        prev = "0" * 64
        key = self._key() if rows else None
        for i, e in enumerate(rows):
            body = {k: v for k, v in e.items() if k not in ("hash", "hmac")}
            if e.get("seq") != i + 1:
                problems.append(f"entry {i + 1}: sequence number {e.get('seq')}")
            if e.get("prev") != prev:
                problems.append(f"entry {i + 1}: does not follow the previous entry")
            if sha256_text(dumps(body)) != e.get("hash"):
                problems.append(f"entry {i + 1}: content changed")
            elif not hmac.compare_digest(hmac.new(key, e["hash"].encode(), hashlib.sha256).hexdigest(), e.get("hmac", "")):
                problems.append(f"entry {i + 1}: signature does not match")
            prev = e.get("hash")
        return {"ok": not problems, "entries": len(rows), "problems": problems}

    def find(self, kind, generation):
        return [e for e in self.entries() if e.get("kind") == kind and e.get("generation") == generation]


def device_secret(paths):
    """The per-device secret (secret.key, 0600, created on first use). Also the root of the gate items generated
    on this machine (generators.gate_key derives a separate key from it)."""
    return History(paths)._key()


class Registry:
    def __init__(self, paths):
        self.paths = paths
        self.history = History(paths)

    # ---- active pointer
    def active(self):
        return read_json(self.paths.active) or {"generation": None, "adapter": None, "sha256": None, "format": None}

    def _set_active(self, generation):
        if generation is None:
            data = {"generation": None, "adapter": None, "sha256": None, "format": None}
        else:
            meta = self.meta(generation)
            if not meta or meta.get("status") != "adopted":
                raise RegistryError(f"{generation} is not an adopted generation")
            serving = os.path.join(self.paths.adapter_dir(generation), meta["serving"]["file"])
            if not os.path.isfile(serving) or sha256_file(serving) != meta["serving"]["sha256"]:
                raise RegistryError(f"{generation}: adapter file missing or changed")
            data = {"generation": generation, "adapter": serving, "sha256": meta["serving"]["sha256"],
                    "format": meta["serving"]["format"]}
        data["updated_at"] = int(time.time())
        atomic_write_json(self.paths.active, data, mode=0o644)
        return data

    # ---- generations on disk
    def meta(self, generation):
        return read_json(os.path.join(self.paths.adapter_dir(generation), "meta.json"))

    def stored(self):
        """Adopted generations still on disk, oldest first."""
        out = []
        if os.path.isdir(self.paths.adapters):
            for name in sorted(os.listdir(self.paths.adapters)):
                if gen_number(name) is not None and not name.endswith(".tmp"):
                    m = self.meta(name)
                    if m and m.get("status") == "adopted":
                        out.append(name)
        return out

    def adopted_chain(self):
        """Generations in the order they became active through adoption (not rollbacks)."""
        return [e["generation"] for e in self.history.entries() if e.get("kind") == "adopt"]

    def install(self, generation, candidate_dir, serving_file, serving_format, extra_meta):
        """Copies a candidate into adapters/<generation> (atomically: a .tmp folder renamed into place).
        Idempotent: a generation already installed is left as it is."""
        dest = self.paths.adapter_dir(generation)
        if os.path.isdir(dest) and self.meta(generation):
            return self.meta(generation)
        tmp = dest + ".tmp"
        if os.path.exists(tmp):
            shutil.rmtree(tmp)
        shutil.copytree(candidate_dir, tmp)
        meta = dict(extra_meta)
        meta.update(generation=generation, status="adopted", created_at=int(time.time()),
                    serving={"file": serving_file, "format": serving_format,
                             "sha256": sha256_file(os.path.join(tmp, serving_file))})
        atomic_write_json(os.path.join(tmp, "meta.json"), meta)
        if os.path.exists(dest):
            shutil.rmtree(dest)
        os.replace(tmp, dest)
        return meta

    def adopt(self, generation, record):
        """Records the adoption (once) and points active.json at it. Safe to repeat after a crash."""
        if not self.history.find("adopt", generation):
            prev = self.active().get("generation")
            self.history.append({"kind": "adopt", "generation": generation, "from_generation": prev, **record})
        return self._set_active(generation)

    def reject(self, generation, record):
        if not self.history.find("reject", generation):
            self.history.append({"kind": "reject", "generation": generation,
                                 "from_generation": self.active().get("generation"), **record})

    def note(self, kind, generation, record):
        """Other entries: skipped (not enough verified practice), failed (training or conversion failed)."""
        if not self.history.find(kind, generation):
            self.history.append({"kind": kind, "generation": generation, **record})

    def rollback(self, target, reason="user", automatic=False):
        """target: 'base', 'previous', or a generation name. Returns the new active record."""
        cur = self.active().get("generation")
        if target == "previous":
            if cur is None:
                raise RegistryError("already on the shipped model")
            chain = [g for g in self.adopted_chain() if g != cur and g in self.stored()]
            before = [g for g in chain if cur is None or gen_number(g) < gen_number(cur)]
            target = before[-1] if before else "base"
        gen = None if target in ("base", None) else target
        if gen is not None and gen not in self.stored():
            raise RegistryError(f"{gen} is not stored or was never adopted")
        data = self._set_active(gen)
        self.history.append({"kind": "auto_rollback" if automatic else "rollback", "generation": gen,
                             "from_generation": cur, "reason": reason})
        return data

    def enforce_cap(self, keep):
        """Deletes the oldest stored generations beyond `keep`. Never the active one."""
        active = self.active().get("generation")
        stored = self.stored()
        removed = []
        extra = len(stored) - keep
        for g in stored:
            if extra <= 0:
                break
            if g == active:
                continue
            shutil.rmtree(self.paths.adapter_dir(g), ignore_errors=True)
            removed.append(g)
            extra -= 1
        return removed

    def disk_bytes(self):
        """What learning has stored (versions, work folder, caches, history), not the training tools: the venv
        alone is 5.7 GB with torch (measured), which filled the 6 GB default budget before anything was learned."""
        total = 0
        for root, dirs, files in os.walk(self.paths.root):
            if root == self.paths.root:
                dirs[:] = [d for d in dirs if d not in ("venv", "pip-cache", "pack") and not d.startswith("llama.cpp-")]
            for f in files:
                try:
                    total += os.path.getsize(os.path.join(root, f))
                except OSError:
                    pass
        return total
