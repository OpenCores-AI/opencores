"""Shared learning: what this computer offers to its trusted machines, and how it judges what it receives.

The design and the threat model are in SHARED-LEARNING.md. In short:
  - The hive daemon (hive/src/learnshare.mjs) moves bytes and checks signatures and trust. It never loads
    weights. This module never touches the network.
  - `share sync` writes this computer's identity (base model hash, pack hash) for the daemon, puts the
    adapter in use into the outbox when sharing is on and the adapter was learned here, removes anything
    revoked, and cleans the inbox when receiving is off.
  - `receive run` takes one complete bundle from the inbox (written by the daemon after checking the
    signature, the trust group, the hashes and the size), moves it to quarantine, checks it again here
    (identity, size, hashes, structure: it must parse as a LoRA adapter whose every tensor matches a weight
    of this computer's own base model; nothing is ever unpickled or executed), then runs THIS computer's gate
    on its own served model: the shipped suite plus a probe set the trainer cannot have tuned on (see
    probe_items). Only a candidate that passes is installed as a normal generation, marked "received" in the
    HMAC-chained history with its provenance; a health check follows, as for local generations.

Files under <learn>/share/ (all removed by `learn forget`):
  settings.json         {"share": bool, "receive": {"devices": bool, "friends": bool, "project": bool}}; all off by default
  identity.json         what the daemon compares offers against (written by sync)
  outbox/<id>/          manifest.json + the adapter file: the one adapter this computer offers (written by sync)
  inbox/<id>/           written by the daemon: envelope.json, state.json, the adapter file (untrusted bytes)
  received/<id>/        quarantine while checked and gated; deleted afterwards
  results.jsonl         one row per decision on a received bundle (the daemon sends signed adoption records)
  notices.jsonl         what the user is told (adopted, discarded, revoked)
  revocations.json      maintainer-signed revocation list, verified and written by the daemon
  probe-private.jsonl   held-out verified exercises this computer wrote itself (never leaves the machine)
  base.json             cache of the base model's hash and tensor shapes
"""
import argparse
import hashlib
import hmac
import json
import math
import os
import shutil
import struct
import sys
import time

from . import conditions as cond
from . import evaluate, gate, presets
from .jsonio import Busy, FileLock, append_jsonl, atomic_write_json, atomic_write_jsonl, dumps, read_json, read_jsonl, sha256_file, sha256_text
from .paths import Paths, gen_name, gen_number
from .registry import Registry, RegistryError
from .suite import Pack, PackError, validate_items

SHARE_FORMAT = "opencores-adapter/1"
SHARE_VERSION = 1
CHUNK = 256 * 1024
LIMITS = {
    "max_bytes": 128 * 1024 * 1024,  # a rank-64 adapter on every block weight of a 9B model is well under this
    "max_rank": 64,
    "max_scale": 64.0,  # alpha / rank
    "max_tensors": 4096,
    "max_abs_weight": 1000.0,  # catches corrupt or absurd files, not a careful attacker
    "max_mock_bytes": 64 * 1024,
}
PROBE_SIZE = 60  # items drawn from the probe pool for each candidate
PROBE_MIN_REQUIRED = 10  # with fewer probe items the probe area is informational only
PRIVATE_PROBE_KEEP = 300
SERVABLE = ("gguf-lora", "mock")
ADAPTER_FILE = {"gguf-lora": "adapter.gguf", "mock": "adapter.mock.json"}
GROUPS = ("devices", "friends", "project")


class ShareError(Exception):
    pass


# ---------------------------------------------------------------- files

def share_dir(paths, *parts):
    return paths.p("share", *parts)


def settings(paths):
    s = read_json(share_dir(paths, "settings.json"), {}) or {}
    rec = s.get("receive") if isinstance(s.get("receive"), dict) else {}
    return {"share": s.get("share") is True, "receive": {g: rec.get(g) is True for g in GROUPS}}


def set_switch(paths, key, value):
    """key: share | devices | friends | project. Every switch is off until the user turns it on."""
    s = settings(paths)
    if key == "share":
        s["share"] = bool(value)
    elif key in GROUPS:
        s["receive"][key] = bool(value)
    else:
        raise ValueError(f"unknown switch {key} (share, devices, friends, project)")
    os.makedirs(share_dir(paths), exist_ok=True)
    atomic_write_json(share_dir(paths, "settings.json"), s, mode=0o644)
    if key == "share" and not value:
        _clear_outbox(paths)
    if key in GROUPS and not any(s["receive"].values()):
        discard_inbox(paths, "receiving switched off")
    return s


def receiving(paths):
    return any(settings(paths)["receive"].values())


def notices(paths, limit=20):
    return read_jsonl(share_dir(paths, "notices.jsonl"))[-limit:]


def _notice(paths, kind, **data):
    row = {"time": int(time.time()), "kind": kind, **data}
    append_jsonl(share_dir(paths, "notices.jsonl"), row)
    return row


def revocations(paths):
    r = read_json(share_dir(paths, "revocations.json"), {}) or {}
    return {"adapters": {a for a in r.get("adapters") or [] if isinstance(a, str)},
            "trainers": {t for t in r.get("trainers") or [] if isinstance(t, str)}, "ts": r.get("ts")}


def is_revoked(paths, adapter_sha, trainer=None):
    if not adapter_sha and not trainer:
        return False
    r = revocations(paths)
    return (adapter_sha in r["adapters"]) or (trainer is not None and trainer in r["trainers"])


# ---------------------------------------------------------------- identity of this computer's model

def _settings_full(paths):
    from . import settings as settings_mod
    return settings_mod.load(paths)


def _mock(s):
    return s["train"]["backend"] == "mock"


def serving_format(s):
    if _mock(s):
        return "mock"
    return "gguf-lora" if s.get("serve_with", "llama") == "llama" else "mlx-adapter"


def base_info(paths, s=None, with_tensors=True):
    """{sha256, file, tensors?, architecture?}: the exact base model the adapters are served on. Cached by
    path, size and modification time (hashing a 2.5 GB file takes seconds)."""
    s = s or _settings_full(paths)
    if _mock(s):
        pack = Pack(paths.pack)
        return {"sha256": sha256_text("mock-base|" + str(pack.manifest.get("model"))), "file": None, "tensors": None}
    gguf = (s.get("model_files") or {}).get("gguf")
    if not gguf or not os.path.isfile(gguf):
        raise ShareError("this computer's model file is not known (model_files.gguf), so adapters cannot be checked")
    st = os.stat(gguf)
    key = f"{os.path.abspath(gguf)}|{st.st_size}|{st.st_mtime_ns}"
    cache_path = share_dir(paths, "base.json")
    cached = read_json(cache_path) or {}
    if cached.get("key") == key and (cached.get("tensors") is not None or not with_tensors):
        return cached
    info = {"key": key, "file": os.path.abspath(gguf), "sha256": sha256_file(gguf)}
    if with_tensors:
        hdr = read_gguf(gguf, max_header=512 << 20, max_kv=10_000, max_tensors=100_000, max_array=1 << 23)
        info["architecture"] = hdr["kv"].get("general.architecture")
        info["tensors"] = {t["name"]: t["dims"] for t in hdr["tensors"] if len(t["dims"]) == 2}
    os.makedirs(share_dir(paths), exist_ok=True)
    atomic_write_json(cache_path, info)
    return info


def identity(paths, s=None):
    """What this computer serves; the daemon refuses offers that do not match before downloading anything."""
    from .engine import engine_sha256
    s = s or _settings_full(paths)
    pack = Pack(paths.pack)
    pack.verify()
    base = base_info(paths, s, with_tensors=False)
    return {"format": SHARE_FORMAT, "share_version": SHARE_VERSION, "model": pack.manifest.get("model"),
            "base_sha256": base["sha256"], "pack_sha256": sha256_file(os.path.join(paths.pack, "manifest.json")),
            "suite_sha256": pack.suite_sha256, "serving_format": serving_format(s),
            "engine_sha256": engine_sha256(), "limits": dict(LIMITS, chunk_size=CHUNK)}


# ---------------------------------------------------------------- GGUF reading (no code, bounded)

_KV_SCALARS = {0: ("<B", 1), 1: ("<b", 1), 2: ("<H", 2), 3: ("<h", 2), 4: ("<I", 4), 5: ("<i", 4), 6: ("<f", 4),
               7: ("<?", 1), 10: ("<Q", 8), 11: ("<q", 8), 12: ("<d", 8)}
_STRING, _ARRAY = 8, 9
# ggml tensor types an adapter may use: name, elements per block, bytes per block
GGML_TYPES = {0: ("F32", 1, 4), 1: ("F16", 1, 2), 30: ("BF16", 1, 2), 8: ("Q8_0", 32, 34)}


class _Reader:
    def __init__(self, f, limit):
        self.f, self.pos, self.limit = f, 0, limit

    def read(self, n):
        if n < 0 or self.pos + n > self.limit:
            raise ShareError("GGUF header is larger than allowed")
        b = self.f.read(n)
        if len(b) != n:
            raise ShareError("the file ends inside the GGUF header")
        self.pos += n
        return b

    def skip(self, n):
        if n < 0 or self.pos + n > self.limit:
            raise ShareError("GGUF header is larger than allowed")
        self.f.seek(n, os.SEEK_CUR)
        self.pos += n

    def unpack(self, fmt, size):
        return struct.unpack(fmt, self.read(size))[0]

    def string(self, max_len, keep=True):
        n = self.unpack("<Q", 8)
        if n > max_len:
            raise ShareError("a GGUF string is longer than allowed")
        if not keep:
            self.skip(n)
            return None
        try:
            return self.read(n).decode("utf-8")
        except UnicodeDecodeError:
            raise ShareError("a GGUF string is not UTF-8")


def _kv_value(r, t, max_array, depth=0):
    if t in _KV_SCALARS:
        fmt, size = _KV_SCALARS[t]
        return r.unpack(fmt, size)
    if t == _STRING:
        return r.string(1 << 20)
    if t == _ARRAY and depth == 0:
        et = r.unpack("<I", 4)
        n = r.unpack("<Q", 8)
        if n > max_array:
            raise ShareError("a GGUF array is longer than allowed")
        if et in _KV_SCALARS:
            r.skip(n * _KV_SCALARS[et][1])
        elif et == _STRING:
            for _ in range(n):
                r.string(1 << 16, keep=False)
        else:
            raise ShareError("unsupported GGUF array type")
        return {"array": et, "count": n}
    raise ShareError(f"unsupported GGUF value type {t}")


def read_gguf(path, max_header=1 << 20, max_kv=64, max_tensors=4096, max_array=1024):
    """Parses the header of a GGUF file with every size bounded. Returns {version, kv, tensors, data_start,
    alignment, file_size}. Arrays are skipped (only their type and length are kept)."""
    size = os.path.getsize(path)
    with open(path, "rb") as f:
        r = _Reader(f, min(size, max_header))
        if r.read(4) != b"GGUF":
            raise ShareError("not a GGUF file")
        version = r.unpack("<I", 4)
        if version not in (2, 3):
            raise ShareError(f"unsupported GGUF version {version}")
        n_tensors = r.unpack("<Q", 8)
        n_kv = r.unpack("<Q", 8)
        if n_tensors > max_tensors or n_kv > max_kv:
            raise ShareError("too many tensors or metadata entries")
        kv = {}
        for _ in range(n_kv):
            key = r.string(256)
            t = r.unpack("<I", 4)
            kv[key] = _kv_value(r, t, max_array)
        tensors = []
        for _ in range(n_tensors):
            name = r.string(256)
            nd = r.unpack("<I", 4)
            if not 1 <= nd <= 4:
                raise ShareError(f"tensor {name}: {nd} dimensions")
            dims = [r.unpack("<Q", 8) for _ in range(nd)]
            ttype = r.unpack("<I", 4)
            off = r.unpack("<Q", 8)
            tensors.append({"name": name, "dims": dims, "type": ttype, "offset": off})
        align = kv.get("general.alignment", 32)
        if not isinstance(align, int) or align <= 0 or align > 1 << 16 or align & (align - 1):
            raise ShareError("bad GGUF alignment")
        data_start = (r.pos + align - 1) // align * align
    return {"version": version, "kv": kv, "tensors": tensors, "data_start": data_start, "alignment": align,
            "file_size": size}


def _tensor_bytes(t):
    if t["type"] not in GGML_TYPES:
        raise ShareError(f"tensor {t['name']}: type {t['type']} is not allowed in an adapter")
    _name, block, per = GGML_TYPES[t["type"]]
    n = 1
    for d in t["dims"]:
        n *= d
    if t["dims"][0] % block:
        raise ShareError(f"tensor {t['name']}: shape does not fit its type")
    return n // block * per


def _scan_values(f, t, nbytes, max_abs):
    """Every weight must be a finite number of sane size. Q8_0 blocks are checked through their scales."""
    f.seek(t["abs_offset"])
    kind = GGML_TYPES[t["type"]][0]
    left, worst = nbytes, 0.0
    step = 1 << 20
    while left > 0:
        n = min(step, left)
        if kind == "Q8_0":
            n = min(left, (step // 34) * 34)
        buf = f.read(n)
        if len(buf) != n:
            raise ShareError(f"tensor {t['name']}: data is cut short")
        left -= n
        if kind == "F32":
            vals = memoryview(buf).cast("f")
        elif kind == "F16":
            vals = memoryview(buf).cast("e")
        elif kind == "BF16":
            vals = [struct.unpack("<f", b"\0\0" + buf[i:i + 2])[0] for i in range(0, len(buf), 2)]
        else:  # Q8_0: a half-precision scale then 32 int8 values per block
            vals = [struct.unpack("<e", buf[i:i + 2])[0] * 127.0 for i in range(0, len(buf), 34)]
        for v in vals:
            if v != v or v in (math.inf, -math.inf):
                raise ShareError(f"tensor {t['name']}: contains NaN or infinity")
            a = abs(v)
            if a > worst:
                worst = a
        if worst > max_abs:
            raise ShareError(f"tensor {t['name']}: weights larger than {max_abs:g}")
    return worst


def validate_gguf_lora(path, base, limits=LIMITS):
    """The adapter must be a GGUF LoRA (general.type adapter, adapter.type lora) for the same architecture, and
    every tensor must be the lora_a or lora_b half of a pair for one 2-D weight inside a block of THIS
    computer's base model, with shapes llama.cpp would accept (a: [n_in, r], b: [r, n_out] in ggml order) and
    rank at most limits.max_rank. Token embeddings and the output head may not be adapted. Every byte of
    the data region is accounted for. Raises ShareError; returns a summary."""
    size = os.path.getsize(path)
    if size > limits["max_bytes"]:
        raise ShareError(f"adapter is {size} bytes, more than the {limits['max_bytes']} allowed")
    hdr = read_gguf(path, max_header=1 << 20, max_kv=64, max_tensors=limits["max_tensors"], max_array=1024)
    kv = hdr["kv"]
    if kv.get("general.type") != "adapter" or kv.get("adapter.type") != "lora":
        raise ShareError("not a LoRA adapter (general.type / adapter.type)")
    alpha = kv.get("adapter.lora.alpha")
    if not isinstance(alpha, (int, float)) or not math.isfinite(alpha) or alpha <= 0:
        raise ShareError("adapter.lora.alpha is missing or not a positive number")
    if base.get("architecture") and kv.get("general.architecture") != base["architecture"]:
        raise ShareError(f"adapter is for {kv.get('general.architecture')}, this model is {base['architecture']}")
    btensors = base.get("tensors") or {}
    pairs = {}
    for t in hdr["tensors"]:
        name = t["name"]
        if name.endswith(".lora_a"):
            half = "a"
        elif name.endswith(".lora_b"):
            half = "b"
        else:
            raise ShareError(f"unexpected tensor {name}")
        target = name[:-7]
        if not target.startswith("blk.") or target not in btensors:
            raise ShareError(f"{name} does not adapt a block weight of this model")
        if len(t["dims"]) != 2 or len(btensors[target]) != 2:
            raise ShareError(f"{name}: not a matrix")
        if half in pairs.setdefault(target, {}):
            raise ShareError(f"{name} appears twice")
        pairs[target][half] = t
    if not pairs:
        raise ShareError("the adapter has no tensors")
    ranks, modules, layers = set(), set(), set()
    for target, p in pairs.items():
        if set(p) != {"a", "b"}:
            raise ShareError(f"{target}: lora_a and lora_b must come in pairs")
        a, b, w = p["a"]["dims"], p["b"]["dims"], btensors[target]
        if a[0] != w[0] or b[1] != w[1] or a[1] != b[0]:
            raise ShareError(f"{target}: adapter shapes {a} / {b} do not match the model weight {w}")
        r = a[1]
        if not 1 <= r <= limits["max_rank"]:
            raise ShareError(f"{target}: rank {r} is above the limit of {limits['max_rank']}")
        ranks.add(r)
        parts = target.split(".")
        layers.add(int(parts[1]) if parts[1].isdigit() else -1)
        modules.add(".".join(parts[2:-1]) or parts[-1])
    if alpha / min(ranks) > limits["max_scale"]:
        raise ShareError(f"LoRA scale alpha/rank {alpha / min(ranks):g} is above {limits['max_scale']:g}")
    # The data region: aligned, inside the file, no overlap, nothing hidden after the last tensor.
    spans = []
    for t in hdr["tensors"]:
        nb = _tensor_bytes(t)
        if t["offset"] % hdr["alignment"]:
            raise ShareError(f"tensor {t['name']} is not aligned")
        t["abs_offset"] = hdr["data_start"] + t["offset"]
        if t["abs_offset"] + nb > size:
            raise ShareError(f"tensor {t['name']} lies outside the file")
        spans.append((t["offset"], t["offset"] + nb, t, nb))
    spans.sort(key=lambda x: x[0])
    end = 0
    for start, stop, t, _nb in spans:
        if start < end:
            raise ShareError(f"tensor {t['name']} overlaps another")
        end = stop
    if size - (hdr["data_start"] + end) >= hdr["alignment"]:
        raise ShareError("the file has data after the last tensor")
    worst = 0.0
    with open(path, "rb") as f:
        for _start, _stop, t, nb in spans:
            worst = max(worst, _scan_values(f, t, nb, limits["max_abs_weight"]))
    return {"format": "gguf-lora", "rank": max(ranks), "alpha": float(alpha), "tensors": len(hdr["tensors"]),
            "targets": len(pairs), "modules": sorted(modules), "layers": len(layers), "max_abs": round(worst, 4)}


def validate_mock(path, limits=LIMITS):
    """Mock adapters (tests and UI development): a small JSON object with skills per area, nothing else."""
    if os.path.getsize(path) > limits["max_mock_bytes"]:
        raise ShareError("mock adapter is too large")
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError):
        raise ShareError("mock adapter is not JSON")
    if not isinstance(data, dict) or set(data) - {"skills", "healthy", "train_sha256"}:
        raise ShareError("mock adapter has unexpected fields")
    skills = data.get("skills")
    if not isinstance(skills, dict) or len(skills) > 16 or not all(
            isinstance(k, str) and isinstance(v, (int, float)) and 0 <= v <= 1 for k, v in skills.items()):
        raise ShareError("mock adapter skills are not numbers between 0 and 1")
    return {"format": "mock", "rank": 8, "alpha": 16.0, "tensors": 0, "targets": 0, "modules": [], "layers": 0}


def validate_adapter(paths, fmt, path, s=None):
    if fmt == "mock":
        return validate_mock(path)
    if fmt == "gguf-lora":
        return validate_gguf_lora(path, base_info(paths, s))
    raise ShareError(f"adapters in format {fmt} are not shared")


def chunk_hashes(path, size=CHUNK):
    out = []
    with open(path, "rb") as f:
        while True:
            b = f.read(size)
            if not b:
                break
            out.append(hashlib.sha256(b).hexdigest())
    return out


# ---------------------------------------------------------------- sharing (outbox)

def _clear_outbox(paths, keep=None):
    d = share_dir(paths, "outbox")
    if os.path.isdir(d):
        for name in os.listdir(d):
            if name != keep:
                shutil.rmtree(os.path.join(d, name), ignore_errors=True)


def _parent_provenance(reg, gen):
    """The version an adopted generation replaced. Generations are trained from the base model, but the
    model in use at the time wrote the practice answers, so a received parent is part of the provenance."""
    meta = reg.meta(gen) or {}
    parent = meta.get("parent")
    if not parent:
        return None
    pm = reg.meta(parent) or {}
    adopt = reg.history.find("adopt", parent)
    rec = (adopt[-1].get("received") if adopt else None) or pm.get("received")
    out = {"generation": parent, "sha256": (pm.get("serving") or {}).get("sha256") or ((adopt[-1].get("hashes") or {}).get("adapter") if adopt else None),
           "received": bool(rec)}
    if rec:
        out.update(trainer=rec.get("trainer"), group=rec.get("group"), adapter=rec.get("adapter"))
    return out


def build_manifest(paths, gen, s=None):
    """The manifest for one adopted, locally learned generation. Counts only: no task text, no topics, no
    file names; whether the user's own code runs seeded the practice is one flag, which limits the audience
    to the user's own devices."""
    s = s or _settings_full(paths)
    reg = Registry(paths)
    meta = reg.meta(gen)
    if not meta or meta.get("status") != "adopted":
        raise ShareError(f"{gen} is not an adopted generation")
    if meta.get("received"):
        raise ShareError(f"{gen} was received from another machine; received versions are not shared again")
    serving = meta["serving"]
    fmt = serving["format"]
    if fmt not in SERVABLE:
        raise ShareError(f"{gen} is in format {fmt}, which is not shared")
    path = os.path.join(paths.adapter_dir(gen), serving["file"])
    if not os.path.isfile(path) or sha256_file(path) != serving["sha256"]:
        raise ShareError(f"{gen}: adapter file missing or changed")
    lora = validate_adapter(paths, fmt, path, s)
    adopt = reg.history.find("adopt", gen)
    rec = adopt[-1] if adopt else {}
    data = rec.get("data") or {}
    private = int(data.get("from_user") or 0) > 0
    ident = identity(paths, s)
    size = os.path.getsize(path)
    return {
        "format": SHARE_FORMAT, "share_version": SHARE_VERSION,
        "adapter": {"sha256": serving["sha256"], "bytes": size, "format": fmt, "chunk_size": CHUNK,
                    "chunks": chunk_hashes(path)},
        "base": {"model": ident["model"], "base_sha256": ident["base_sha256"], "pack_sha256": ident["pack_sha256"],
                 "suite_sha256": ident["suite_sha256"]},
        "engine": {"share_version": SHARE_VERSION, "sha256": ident["engine_sha256"]},
        "lora": {k: lora.get(k) for k in ("rank", "alpha", "tensors", "targets", "modules", "layers")},
        "generation": gen, "created_at": meta.get("created_at"),
        "parent": _parent_provenance(reg, gen),
        "training": {"examples": data.get("train"), "own_examples": data.get("own_examples"),
                     "replay_examples": data.get("replay_examples"), "valid": data.get("valid"),
                     "kinds": rec.get("kinds") if isinstance(rec.get("kinds"), dict) else None,
                     "backend": rec.get("backend"),
                     "preset": {k: (rec.get("preset") or {}).get(k) for k in ("layers", "rank", "lr", "quant")}},
        "gate": {a: {k: v.get(k) for k in ("before", "after", "wins", "losses")} for a, v in (meta.get("scores") or {}).items()},
        "private_data": private,
        "audience": ["devices"] if private else ["devices", "friends"],
    }


def export(paths, s=None):
    """Puts the adapter in use into the outbox when sharing is on and it was learned here. Returns the offer
    summary or {offer: None, reason}."""
    s = s or _settings_full(paths)
    if not settings(paths)["share"]:
        _clear_outbox(paths)
        return {"offer": None, "reason": "sharing_off"}
    reg = Registry(paths)
    gen = reg.active().get("generation")
    if not gen:
        _clear_outbox(paths)
        return {"offer": None, "reason": "shipped_model"}
    meta = reg.meta(gen) or {}
    if meta.get("received"):
        _clear_outbox(paths)
        return {"offer": None, "reason": "received_version", "generation": gen}
    sha = (meta.get("serving") or {}).get("sha256")
    if is_revoked(paths, sha):
        _clear_outbox(paths)
        return {"offer": None, "reason": "revoked", "generation": gen}
    out = share_dir(paths, "outbox", sha)
    existing = read_json(os.path.join(out, "manifest.json"))
    try:
        if not existing or existing.get("generation") != gen:
            manifest = build_manifest(paths, gen, s)
            tmp = out + ".tmp"
            shutil.rmtree(tmp, ignore_errors=True)
            os.makedirs(tmp)
            fmt = manifest["adapter"]["format"]
            shutil.copy2(os.path.join(paths.adapter_dir(gen), meta["serving"]["file"]), os.path.join(tmp, ADAPTER_FILE[fmt]))
            atomic_write_json(os.path.join(tmp, "manifest.json"), manifest, mode=0o644)
            shutil.rmtree(out, ignore_errors=True)
            os.replace(tmp, out)
            existing = manifest
    except (ShareError, PackError) as e:
        _clear_outbox(paths)
        return {"offer": None, "reason": "not_shareable", "error": str(e), "generation": gen}
    _clear_outbox(paths, keep=sha)
    return {"offer": {"id": sha, "generation": gen, "audience": existing["audience"], "bytes": existing["adapter"]["bytes"],
                      "private_data": existing["private_data"]}}


# ---------------------------------------------------------------- probe items (what the trainer cannot have tuned on)

def keep_probe(paths, rows):
    """Called by the engine when a generation finishes: its held-out verified exercises (never trained on),
    kept as private probe items while receiving is on. Exercises seeded by the user's own requests are
    not kept. The file never leaves this computer."""
    if not receiving(paths):
        return 0
    rows = [r for r in rows if r.get("ok") and r.get("heldout") and r.get("source") != "user" and r.get("task") and r.get("tests")]
    if not rows:
        return 0
    path = share_dir(paths, "probe-private.jsonl")
    old = read_jsonl(path)
    seen = {r["id"] for r in old}
    items = [i for i in evaluate.heldout_items(rows) if i["id"] not in seen]
    atomic_write_jsonl(path, (old + items)[-PRIVATE_PROBE_KEEP:])
    return len(items)


def _node_secret(paths):
    return Registry(paths).history._key()


def probe_items(paths, pack):
    """Items scored as the area "probe", required not to be worse:
      - this computer's own held-out exercises (probe-private.jsonl): the trainer has never seen them;
      - a subset of the pack's optional probe pool (manifest key "probe"), chosen by HMAC with this
        computer's secret key, so another machine cannot know which items are used here.
    Up to PROBE_SIZE items, private ones first. The pack pool is public: a trainer that tunes on the whole
    pool defeats that half; see SHARED-LEARNING.md."""
    key = _node_secret(paths)
    rank = lambda i: hmac.new(key, ("probe|" + i["id"]).encode(), hashlib.sha256).hexdigest()  # noqa: E731
    private = [dict(i, area="probe") for i in read_jsonl(share_dir(paths, "probe-private.jsonl"))
               if isinstance(i, dict) and i.get("kind") == "code_tests"]
    pool = []
    if pack.manifest.get("probe"):
        try:
            pool = read_jsonl(pack._file("probe"))
            problems, _ = validate_items(pool)
            if problems:
                pool = []
        except PackError:
            pool = []
    suite_ids = {i["id"] for i in pack.suite()}
    pool = [dict(i, area="probe") for i in pool if i.get("id") not in suite_ids]
    chosen = sorted(private, key=rank)[:PROBE_SIZE]
    chosen += sorted(pool, key=rank)[:PROBE_SIZE - len(chosen)]
    return chosen


# ---------------------------------------------------------------- receiving

def inbox_entries(paths):
    d = share_dir(paths, "inbox")
    out = []
    if os.path.isdir(d):
        for name in sorted(os.listdir(d)):
            st = read_json(os.path.join(d, name, "state.json")) or {}
            env = read_json(os.path.join(d, name, "envelope.json")) or {}
            out.append({"id": name, "state": st.get("state") or "downloading", "from": st.get("from"), "name": st.get("name"),
                        "group": st.get("group"), "trainer": st.get("trainer"), "received_at": st.get("receivedAt"),
                        "done": st.get("done"), "total": st.get("total"), "manifest": env.get("manifest")})
    return out


def discard_inbox(paths, reason):
    removed = []
    for e in inbox_entries(paths):
        shutil.rmtree(share_dir(paths, "inbox", e["id"]), ignore_errors=True)
        removed.append(e["id"])
    for name in (os.listdir(share_dir(paths, "received")) if os.path.isdir(share_dir(paths, "received")) else []):
        shutil.rmtree(share_dir(paths, "received", name), ignore_errors=True)
        removed.append(name)
    return removed


def pending(paths):
    if not receiving(paths):
        return 0
    n = sum(1 for e in inbox_entries(paths) if e["state"] == "complete")
    d = share_dir(paths, "received")
    return n + (len(os.listdir(d)) if os.path.isdir(d) else 0)


def _check_bundle(paths, qdir, s, ident):
    """Everything that can be checked without running the model. Returns (manifest, adapter path, lora summary)."""
    env = read_json(os.path.join(qdir, "envelope.json"))
    st = read_json(os.path.join(qdir, "state.json")) or {}
    if not isinstance(env, dict) or not isinstance(env.get("manifest"), dict):
        raise ShareError("the bundle has no manifest")
    m = env["manifest"]
    sw = settings(paths)
    group = st.get("group")
    if group not in GROUPS or not sw["receive"][group]:
        raise ShareError(f"receiving from {group or 'this source'} is switched off")
    if m.get("format") != SHARE_FORMAT:
        raise ShareError("unknown bundle format")
    base = m.get("base") or {}
    if base.get("base_sha256") != ident["base_sha256"]:
        raise ShareError("made for a different base model")
    if base.get("pack_sha256") != ident["pack_sha256"] or base.get("suite_sha256") != ident["suite_sha256"]:
        raise ShareError("made with a different learning pack")
    a = m.get("adapter") or {}
    fmt = a.get("format")
    if fmt != ident["serving_format"] or fmt not in SERVABLE:
        raise ShareError(f"format {fmt} cannot be served here")
    if group != "project" and m.get("trainer") != st.get("trainer"):
        raise ShareError("the trainer named in the manifest is not the machine it came from")
    if is_revoked(paths, a.get("sha256"), m.get("trainer")):
        raise ShareError("revoked by the project")
    if group == "friends" and m.get("private_data"):
        raise ShareError("a version learned from someone's own work is only for their own devices")
    path = os.path.join(qdir, ADAPTER_FILE[fmt])
    if not os.path.isfile(path):
        raise ShareError("the adapter file is missing")
    size = os.path.getsize(path)
    if size != a.get("bytes") or size > LIMITS["max_bytes"]:
        raise ShareError("the adapter's size is not the one announced, or too large")
    if sha256_file(path) != a.get("sha256"):
        raise ShareError("the adapter's hash does not match its manifest")
    if chunk_hashes(path, int(a.get("chunk_size") or CHUNK)) != a.get("chunks"):
        raise ShareError("the adapter's chunk hashes do not match its manifest")
    lora = validate_adapter(paths, fmt, path, s)
    _check_origin(paths, env, st, group)
    return m, path, lora


# ---------------------------------------------------------------- signatures and trust, checked again here

_B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
_ED25519_PEER_PREFIX = bytes([0x00, 0x24, 0x08, 0x01, 0x12, 0x20])  # identity multihash of a protobuf Ed25519 key


def _b58decode(s):
    n = 0
    for ch in s:
        i = _B58.find(ch)
        if i < 0:
            raise ValueError("not base58")
        n = n * 58 + i
    body = n.to_bytes((n.bit_length() + 7) // 8, "big") if n else b""
    return b"\0" * (len(s) - len(s.lstrip("1"))) + body


def _b58encode(b):
    n = int.from_bytes(b, "big")
    out = ""
    while n:
        n, r = divmod(n, 58)
        out = _B58[r] + out
    return "1" * (len(b) - len(b.lstrip(b"\0"))) + out


def peer_public_key(peer_id):
    """The raw Ed25519 public key inside a libp2p peer id (12D3KooW...), or None."""
    try:
        raw = _b58decode(peer_id) if isinstance(peer_id, str) and len(peer_id) <= 80 else b""
    except ValueError:
        return None
    return raw[6:] if len(raw) == 38 and raw.startswith(_ED25519_PEER_PREFIX) else None


def peer_id_of(public_key):
    return _b58encode(_ED25519_PEER_PREFIX + bytes(public_key))


def canonical(v):
    """The daemon's canonical JSON (identity.mjs `canonical`): keys sorted, no spaces. Integral floats are
    written as integers, as JavaScript does (the manifest went through JSON.parse in the daemon)."""
    if isinstance(v, bool) or v is None:
        return json.dumps(v)
    if isinstance(v, float):
        return _js_number(v)
    if isinstance(v, (int, str)):
        return json.dumps(v, ensure_ascii=False)
    if isinstance(v, list):
        return "[" + ",".join(canonical(x) for x in v) + "]"
    if isinstance(v, dict):
        return "{" + ",".join(json.dumps(k, ensure_ascii=False) + ":" + canonical(v[k]) for k in sorted(v)) + "}"
    raise ShareError("the manifest holds a value that is not JSON")


def _js_number(x):
    """A float as JavaScript's JSON.stringify writes it (shortest round-trip digits, exponent only below 1e-6
    or from 1e21 on)."""
    if x != x or x in (math.inf, -math.inf):
        return "null"
    if x == 0:
        return "0"
    from decimal import Decimal
    sign, digits, exp = Decimal(repr(abs(x))).normalize().as_tuple()
    ds = "".join(map(str, digits))
    n = len(ds) + exp  # value = 0.ds * 10^n
    if len(ds) <= n <= 21:
        s = ds + "0" * (n - len(ds))
    elif 0 < n <= 21:
        s = ds[:n] + "." + ds[n:]
    elif -6 < n <= 0:
        s = "0." + "0" * (-n) + ds
    else:
        e = n - 1
        s = ds[0] + ("." + ds[1:] if len(ds) > 1 else "") + "e" + ("+" if e > 0 else "-") + str(abs(e))
    return ("-" if x < 0 else "") + s


def offer_digest(manifest):
    return hashlib.sha256(canonical({"kind": "adapter-offer", "v": 1, "manifest": manifest}).encode("utf-8")).digest()


def sign_offer(secret, manifest):
    """Tests and mock bundles: the node signature the daemon would add."""
    from .contribute_ed25519 import sign
    import base64
    return base64.b64encode(sign(secret, offer_digest(manifest))).decode()


def maintainer_public_key():
    """Base64 raw Ed25519 key: OPENCORES_MAINTAINER_PUBKEY (tests), else the daemon's constants.mjs; '' if none."""
    env = os.environ.get("OPENCORES_MAINTAINER_PUBKEY")
    if env:
        return env
    import re
    try:
        with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "hive", "src", "constants.mjs"), encoding="utf-8") as f:
            m = re.search(r"MAINTAINER_PUBLIC_KEY\s*=\s*'([A-Za-z0-9+/=]*)'", f.read())
        return m.group(1) if m else ""
    except OSError:
        return ""


def _verify(pub, digest, sig_b64):
    import base64
    from .contribute_ed25519 import verify
    try:
        sig = base64.b64decode(sig_b64, validate=True) if isinstance(sig_b64, str) and len(sig_b64) <= 200 else b""
    except ValueError:
        return False
    return bool(pub) and verify(bytes(pub), digest, sig)


def _hive_state(paths, name):
    return read_json(os.path.join(paths.home, "hive", name), {}) or {}


def _check_origin(paths, env, st, group):
    """The daemon checked the signature and the trust group before downloading; check both again here,
    from the envelope it left, so a fault in the daemon cannot let an unsigned or untrusted file through.
    Devices: signed by the trainer's own key and the trainer is a paired device. Friends: the same, and the
    friend is marked trusted for learning. The project: signed by the maintainer key."""
    m = env["manifest"]
    digest = offer_digest(m)
    sigs = env.get("sigs") if isinstance(env.get("sigs"), list) else []
    if group == "project":
        import base64
        key = maintainer_public_key()
        pub = base64.b64decode(key) if key else b""
        if len(pub) != 32 or not any(isinstance(s, dict) and s.get("by") == "maintainer" and _verify(pub, digest, s.get("sig"))
                                     for s in sigs):
            raise ShareError("the project's signature does not verify")
        return
    trainer = m.get("trainer")
    pub = peer_public_key(trainer)
    if not pub or not any(isinstance(s, dict) and s.get("by") == "node" and _verify(pub, digest, s.get("sig")) for s in sigs):
        raise ShareError("the sender's signature does not verify")
    def trusted():
        if group == "devices":
            return trainer in (_hive_state(paths, "learning.json").get("devices") or {})
        f = (_hive_state(paths, "social.json").get("friends") or {}).get(trainer) or {}
        return f.get("state") == "friend" and f.get("learnTrusted") is True
    # The daemon writes its files a moment after a change: look twice before refusing for good.
    if not trusted() and (time.sleep(1.5) or not trusted()):
        raise ShareError("the sender is not a paired device" if group == "devices" else "the sender is not a friend trusted for learning")


def _next_generation(paths, reg):
    nums = [gen_number(e.get("generation") or "") or 0 for e in reg.history.entries()]
    for d in (paths.p("work"), paths.adapters):
        if os.path.isdir(d):
            nums += [gen_number(g.replace(".tmp", "")) or 0 for g in os.listdir(d)]
    st = read_json(paths.state) or {}
    nums += [gen_number(st.get("generation") or "") or 0, gen_number(st.get("last_generation") or "") or 0]
    return gen_name(max(nums) + 1)


def _provenance(m, st, lora):
    return {"adapter": (m.get("adapter") or {}).get("sha256"), "trainer": m.get("trainer"), "from": st.get("from"),
            "name": st.get("name"), "group": st.get("group"), "trainer_generation": m.get("generation"),
            "parent": m.get("parent"), "claimed_gate": m.get("gate"), "training": m.get("training"),
            "lora": {k: lora.get(k) for k in ("rank", "alpha", "tensors", "layers")} if lora else None,
            "received_at": st.get("receivedAt")}


class _Window:
    """Stop rules for a receive run: the same conditions as learning (power, idle, budget), whether or not
    local learning is switched on."""

    def __init__(self, paths, s, ignore_idle, minutes):
        self.paths, self.s, self.ignore_idle = paths, dict(s, enabled=True), ignore_idle
        self.deadline = time.time() + minutes * 60
        self.last, self.reason, self.checks = 0.0, None, 0

    def __call__(self):
        self.checks += 1
        if self.reason:
            return True
        if time.time() >= self.deadline and self.checks > 1:
            self.reason = "time limit for this run"
            return True
        if time.time() - self.last >= float(os.environ.get("OPENCORES_LEARN_RECHECK_SECONDS", 30)):
            self.last = time.time()
            from . import settings as settings_mod
            c = cond.check(self.paths, dict(settings_mod.load(self.paths), enabled=True), ignore_idle=self.ignore_idle)
            if not c["ok"]:
                self.reason = c["reasons"][0]["text"]
                return True
        return False


def _finish(paths, qdir, result):
    append_jsonl(share_dir(paths, "results.jsonl"), result)
    shutil.rmtree(qdir, ignore_errors=True)
    return result


def _reject(paths, reg, qid, qdir, st, m, reasons, lora=None, scores=None, decision=None):
    gen = "received:" + qid[:12]
    prov = _provenance(m or {}, st, lora)
    reg.reject(gen, {"received": prov, "scores": scores or {}, "decision": decision or {"adopt": False, "reasons": reasons},
                     "hashes": {"adapter": prov["adapter"]}})
    _notice(paths, "received_rejected", id=qid, name=st.get("name"), group=st.get("group"), reasons=reasons)
    return _finish(paths, qdir, {"id": qid, "time": int(time.time()), "outcome": "rejected", "reasons": reasons,
                                 "trainer": prov["trainer"], "from": st.get("from"), "name": st.get("name"),
                                 "group": st.get("group"), "generation": None})


def _take_from_inbox(paths):
    """Moves the oldest complete inbox bundle into quarantine. Returns its id or None."""
    rdir = share_dir(paths, "received")
    if os.path.isdir(rdir) and os.listdir(rdir):
        return sorted(os.listdir(rdir))[0]
    done = {r.get("id") for r in read_jsonl(share_dir(paths, "results.jsonl"))}
    # Oldest first (by arrival, not by name); a second copy of something already judged is dropped unjudged.
    for e in sorted(inbox_entries(paths), key=lambda e: (e.get("received_at") or 0, e["id"])):
        if e["state"] != "complete":
            continue
        if e["id"] in done:
            shutil.rmtree(share_dir(paths, "inbox", e["id"]), ignore_errors=True)
            continue
        src = share_dir(paths, "inbox", e["id"])
        dst = os.path.join(rdir, e["id"])
        os.makedirs(rdir, exist_ok=True)
        tmp = dst + ".tmp"
        shutil.rmtree(tmp, ignore_errors=True)
        shutil.copytree(src, tmp)
        os.replace(tmp, dst)
        shutil.rmtree(src, ignore_errors=True)
        return e["id"]
    return None


def receive_run(paths, ignore_idle=False, max_minutes=None, engine=None):
    """Judges one received bundle. Returns {status: nothing|busy|waiting|paused|finished|error, ...}."""
    from .cli import build_engine
    enforce_revocations(paths)
    if not receiving(paths):
        removed = discard_inbox(paths, "receiving is off")
        return {"status": "nothing", "reason": "receiving_off", "discarded": removed}
    if not pending(paths):
        return {"status": "nothing"}
    lock = FileLock(paths.lock)
    try:
        lock.acquire()
    except Busy as e:
        return {"status": "busy", "pid": e.args[0] if e.args else None}
    t0 = time.time()
    eng = None
    try:
        eng = engine or build_engine(paths)
        s = eng.settings
        eng.serving.recover()
        c = cond.check(paths, dict(s, enabled=True), eng.registry.disk_bytes(), ignore_idle)
        if not c["ok"]:
            return {"status": "waiting", "reasons": c["reasons"]}
        try:
            pack = Pack(paths.pack)
            pack.verify()
            ident = identity(paths, s)
            eng.runner.check()
        except (PackError, ShareError) as e:
            return {"status": "error", "error": str(e)}
        except Exception as e:  # noqa: BLE001 - SandboxUnavailable and friends
            return {"status": "error", "error": str(e)}
        qid = _take_from_inbox(paths)
        if not qid:
            return {"status": "nothing"}
        minutes = c["facts"]["minutes_left_today"] if max_minutes is None else min(max_minutes, c["facts"]["minutes_left_today"])
        return _judge(paths, eng, pack, ident, qid, _Window(paths, s, ignore_idle, minutes))
    finally:
        try:
            if eng is not None:
                eng.serving.resume()
        finally:
            cond.Usage(paths).add_seconds(time.time() - t0)
            lock.release()


def _judge(paths, eng, pack, ident, qid, should_stop):
    reg = eng.registry
    qdir = share_dir(paths, "received", qid)
    st = read_json(os.path.join(qdir, "state.json")) or {}
    judged = read_json(os.path.join(qdir, "judge.json")) or {}
    m = (read_json(os.path.join(qdir, "envelope.json")) or {}).get("manifest") or {}
    try:
        m, path, lora = _check_bundle(paths, qdir, eng.settings, ident)
    except (ShareError, PackError, OSError) as e:
        return {"status": "finished", **_reject(paths, reg, qid, qdir, st, m, [f"failed the checks before loading: {e}"])}
    fmt = m["adapter"]["format"]
    # Mock mode only: the mock model must know the probe items to answer them.
    probe = probe_items(paths, pack)
    if fmt == "mock" and hasattr(eng.provider, "items"):
        known = {i["id"] for i in eng.provider.items}
        eng.provider.items += [i for i in probe if i["id"] not in known]
    items = pack.suite()
    stop = presets.choose(eng.backend_name() or "none", eng.settings["model_files"].get("size_b") or pack.size_b or 4)
    if not stop.get("supported") or stop.get("stop_serving", True):
        eng.serving.pause("eval")
    active, cur_path = eng._eval_paths(None, pack)
    cur_probe = os.path.join(qdir, "eval_current_probe.jsonl")
    cand_path = os.path.join(qdir, "eval_candidate.jsonl")
    if any(i["id"] not in evaluate.results(cur_path) for i in items) or any(i["id"] not in evaluate.results(cur_probe) for i in probe):
        with eng.provider.served(active.get("format"), active.get("adapter")) as c:
            if not evaluate.run_items(c, items, cur_path, eng.runner, should_stop):
                return {"status": "paused", "id": qid, "stopped_because": should_stop.reason}
            if not evaluate.run_items(c, probe, cur_probe, eng.runner, should_stop):
                return {"status": "paused", "id": qid, "stopped_because": should_stop.reason}
    if any(i["id"] not in evaluate.results(cand_path) for i in items + probe):
        with eng.provider.served(fmt, path) as c:
            if not evaluate.run_items(c, items + probe, cand_path, eng.runner, should_stop):
                return {"status": "paused", "id": qid, "stopped_because": should_stop.reason}
    cur = evaluate.scores_by_area({**evaluate.results(cur_path), **evaluate.results(cur_probe)}, items + probe)
    new = evaluate.scores_by_area(evaluate.results(cand_path), items + probe)
    g = eng.settings["gate"]
    required = list(pack.areas) + (["probe"] if len(probe) >= PROBE_MIN_REQUIRED else [])
    d = gate.decide(cur, new, required, g["alpha_better"], g["alpha_worse"], g.get("max_drop", gate.DEFAULT_MAX_DROP),
                    better_areas=list(pack.areas))
    d["probe"] = {"items": len(probe), "required": "probe" in required,
                  "private": sum(1 for i in probe if i["id"].startswith("own-"))}
    atomic_write_json(os.path.join(qdir, "decision.json"), d)
    scores = {a: {"before": round(v["current"], 4), "after": round(v["candidate"], 4), "wins": v["wins"], "losses": v["losses"],
                  "p_better": round(v["p_better"], 4), "p_worse": round(v["p_worse"], 4), "role": v["gate_role"]}
              for a, v in (d.get("areas") or {}).items()}
    decision = {"adopt": d["adopt"], "reasons": d["reasons"], "params": d["params"], "probe": d["probe"]}
    if not d["adopt"]:
        return {"status": "finished", **_reject(paths, reg, qid, qdir, st, m, d["reasons"], lora, scores, decision)}
    # Adopt: a normal generation, marked as received, with its provenance in meta.json and in the history.
    gen = judged.get("generation") or _next_generation(paths, reg)
    atomic_write_json(os.path.join(qdir, "judge.json"), {"generation": gen})
    cand = os.path.join(qdir, "candidate")
    if not os.path.isdir(cand):
        os.makedirs(cand + ".tmp", exist_ok=True)
        shutil.copy2(path, os.path.join(cand + ".tmp", ADAPTER_FILE[fmt]))
        atomic_write_json(os.path.join(cand + ".tmp", "manifest.json"), m, mode=0o644)
        os.replace(cand + ".tmp", cand)
    from .engine import engine_sha256
    prov = _provenance(m, st, lora)
    hashes = {"adapter": m["adapter"]["sha256"], "suite": pack.suite_sha256, "engine": engine_sha256(), "train_data": None}
    reg.install(gen, cand, ADAPTER_FILE[fmt], fmt, {"parent": reg.active().get("generation"), "scores": scores,
                                                     "hashes": hashes, "received": prov})
    reg.adopt(gen, {"received": prov, "scores": scores, "decision": decision, "hashes": hashes, "model": pack.manifest.get("model")})
    eng.serving.resume()
    eng.serving.reload()
    # The candidate's suite results are now the current model's: keep them as the gate's cache.
    _, new_cur = eng._eval_paths(None, pack)
    if not os.path.exists(new_cur):
        ids = {i["id"] for i in items}
        os.makedirs(paths.evals, exist_ok=True)
        atomic_write_jsonl(new_cur, [r for r in read_jsonl(cand_path) if r["id"] in ids])
    health = _health(eng, pack, gen, qdir)
    if not health["ok"]:
        reason = f"health check failed ({health['passed']}/{health['of']})"
        try:
            reg.rollback("previous", reason=reason, automatic=True)
        except RegistryError:
            reg.rollback("base", reason=reason, automatic=True)
        eng.serving.reload()
        shutil.rmtree(paths.adapter_dir(gen), ignore_errors=True)
        _notice(paths, "received_rejected", id=qid, name=st.get("name"), group=st.get("group"), reasons=[reason])
        res = {"id": qid, "time": int(time.time()), "outcome": "rejected", "reasons": [reason], "trainer": prov["trainer"],
               "from": st.get("from"), "name": st.get("name"), "group": st.get("group"), "generation": None}
        return {"status": "finished", **_finish(paths, qdir, res)}
    reg.enforce_cap(eng.settings["keep_generations"])
    _notice(paths, "received_adopted", id=qid, name=st.get("name"), group=st.get("group"), generation=gen,
            reasons=d["reasons"])
    res = {"id": qid, "time": int(time.time()), "outcome": "adopted", "reasons": d["reasons"], "trainer": prov["trainer"],
           "from": st.get("from"), "name": st.get("name"), "group": st.get("group"), "generation": gen}
    return {"status": "finished", **_finish(paths, qdir, res)}


def _health(eng, pack, gen, qdir):
    items = pack.health()
    path = os.path.join(qdir, "health.jsonl")
    ok = True
    try:
        with eng.provider.current(eng.registry.active()) as c:
            if not c.healthy():
                ok = False
            elif not evaluate.run_items(c, items, path, eng.runner, lambda: False):
                ok = False
    except Exception:  # noqa: BLE001 - any failure to serve the new adapter counts as unhealthy
        ok = False
    res = evaluate.results(path)
    passed = sum(1 for i in items if res.get(i["id"], {}).get("score") == 1.0)
    return {"ok": ok and passed >= pack.health_min_pass, "passed": passed, "of": len(items)}


# ---------------------------------------------------------------- revocation

def enforce_revocations(paths, serving=None):
    """Rolls back from, and deletes, every stored generation whose adapter or trainer the project revoked.
    Also drops revoked bundles from the inbox, quarantine and outbox. Returns what it did."""
    r = revocations(paths)
    if not r["adapters"] and not r["trainers"]:
        return {"rolled_back": None, "removed": []}
    reg = Registry(paths)
    revoked = []
    for g in reg.stored():
        meta = reg.meta(g) or {}
        sha = (meta.get("serving") or {}).get("sha256")
        trainer = (meta.get("received") or {}).get("trainer")
        if sha in r["adapters"] or (trainer and trainer in r["trainers"]):
            revoked.append(g)
    rolled = None
    active = reg.active().get("generation")
    if revoked:
        lock = None
        try:
            from .cli import _stop_running
            lock = _stop_running(paths, wait=60)
        except Busy:
            return {"rolled_back": None, "removed": [], "busy": True}
        try:
            if active in revoked:
                # Back to what was in use before the revoked version (if it is still stored and not revoked
                # itself), else the most recently adopted version that is fine, else the original model.
                ok = [g for g in reg.stored() if g not in revoked and g != active]
                came = [e for e in reg.history.entries() if e.get("generation") == active and e.get("kind") in ("adopt", "rollback", "auto_rollback")]
                before = came[-1].get("from_generation") if came else None
                chain = [g for g in reg.adopted_chain() if g in ok]
                target = before if before in ok else ("base" if came and before is None else (chain[-1] if chain else "base"))
                reg.rollback(target, reason="revoked by the project", automatic=True)
                rolled = {"from": active, "to": None if target == "base" else target}
                try:
                    if serving is None:
                        from .cli import build_engine
                        serving = build_engine(paths).serving
                    serving.reload()
                except Exception:  # noqa: BLE001 - serve-args refuses a revoked adapter at the next start anyway
                    pass
            for g in revoked:
                meta = reg.meta(g) or {}
                shutil.rmtree(paths.adapter_dir(g), ignore_errors=True)
                _notice(paths, "revoked", generation=g, name=(meta.get("received") or {}).get("name"),
                        was_active=(g == active))
        finally:
            lock.release()
    for e in inbox_entries(paths):
        m = e.get("manifest") or {}
        if is_revoked(paths, (m.get("adapter") or {}).get("sha256") or e["id"], m.get("trainer")):
            shutil.rmtree(share_dir(paths, "inbox", e["id"]), ignore_errors=True)
    rdir = share_dir(paths, "received")
    for name in (os.listdir(rdir) if os.path.isdir(rdir) else []):
        m = (read_json(os.path.join(rdir, name, "envelope.json")) or {}).get("manifest") or {}
        if is_revoked(paths, name, m.get("trainer")):
            shutil.rmtree(os.path.join(rdir, name), ignore_errors=True)
    odir = share_dir(paths, "outbox")
    for name in (os.listdir(odir) if os.path.isdir(odir) else []):
        if name in r["adapters"]:
            shutil.rmtree(os.path.join(odir, name), ignore_errors=True)
    return {"rolled_back": rolled, "removed": revoked}


# ---------------------------------------------------------------- sync and status

def sync(paths):
    """Run by the app every few minutes: identity for the daemon, revocations, the outbox, the inbox."""
    out = {"switches": settings(paths)}
    out["revocations"] = enforce_revocations(paths)
    if not out["switches"]["share"] and not receiving(paths):
        _clear_outbox(paths)
        discard_inbox(paths, "off")
        return out
    try:
        s = _settings_full(paths)
        ident = identity(paths, s)
        atomic_write_json(share_dir(paths, "identity.json"), ident, mode=0o644)
        out["identity"] = {k: ident[k] for k in ("model", "base_sha256", "pack_sha256", "serving_format")}
    except (PackError, ShareError) as e:
        try:
            os.remove(share_dir(paths, "identity.json"))
        except FileNotFoundError:
            pass
        out["identity"] = {"error": str(e)}
        _clear_outbox(paths)
        return out
    out["export"] = export(paths, s)
    if not receiving(paths):
        discard_inbox(paths, "receiving is off")
    out["pending"] = pending(paths)
    return out


def status(paths):
    reg = Registry(paths)
    received = []
    for e in reg.history.entries():
        if e.get("received") and e.get("kind") in ("adopt", "reject"):
            p = e["received"]
            received.append({"time": e.get("time"), "kind": e["kind"], "generation": e.get("generation"),
                             "name": p.get("name"), "group": p.get("group"), "trainer": p.get("trainer"),
                             "adapter": p.get("adapter"), "trainer_generation": p.get("trainer_generation"),
                             "parent_received": bool((p.get("parent") or {}).get("received")),
                             "claimed_gate": p.get("claimed_gate"), "scores": e.get("scores"),
                             "reasons": (e.get("decision") or {}).get("reasons"),
                             "stored": e.get("generation") in reg.stored()})
    outbox = None
    odir = share_dir(paths, "outbox")
    for name in (os.listdir(odir) if os.path.isdir(odir) else []):
        m = read_json(os.path.join(odir, name, "manifest.json"))
        if m:
            outbox = {"id": name, "generation": m.get("generation"), "audience": m.get("audience"),
                      "private_data": m.get("private_data"), "bytes": (m.get("adapter") or {}).get("bytes")}
    active = reg.active()
    meta = reg.meta(active["generation"]) if active.get("generation") else None
    reason = None
    if outbox is None and settings(paths)["share"]:
        sha = ((meta or {}).get("serving") or {}).get("sha256")
        reason = ("shipped_model" if not meta else "received_version" if meta.get("received")
                  else "revoked" if is_revoked(paths, sha) else "not_shareable")
    queue = []
    for e in inbox_entries(paths):
        queue.append({k: e[k] for k in ("id", "state", "name", "group", "done", "total", "received_at")})
    rdir = share_dir(paths, "received")
    for name in (os.listdir(rdir) if os.path.isdir(rdir) else []):
        st = read_json(os.path.join(rdir, name, "state.json")) or {}
        queue.append({"id": name, "state": "checking", "name": st.get("name"), "group": st.get("group")})
    return {"switches": settings(paths), "offer": outbox, "offer_reason": reason,
            "active_received": (meta or {}).get("received") is not None if meta else False,
            "identity": read_json(share_dir(paths, "identity.json")), "queue": queue,
            "received": received[-50:], "notices": notices(paths),
            "revocations": {k: (sorted(v) if isinstance(v, set) else v) for k, v in revocations(paths).items()},
            "private_probe_items": len(read_jsonl(share_dir(paths, "probe-private.jsonl")))}


# ---------------------------------------------------------------- mock bundles (tests and UI development)

def mock_offer(paths, name="Test device", group="devices", skills=None, trainer=None, healthy=True):
    """Writes a bundle into the inbox as the daemon would after a transfer from a paired device. Mock mode only."""
    s = _settings_full(paths)
    if not _mock(s):
        raise ShareError("mock offers exist only in mock mode")
    ident = identity(paths, s)
    data = json.dumps({"skills": skills or {"coding": 0.97, "math": 0.6, "instruction": 0.6, "test_writing": 0.6},
                       "healthy": healthy}, sort_keys=True).encode()
    sha = hashlib.sha256(data).hexdigest()
    # A real key, so the bundle carries a signature the checks here accept, as one from the daemon would.
    from .contribute_ed25519 import public_key
    secret = hashlib.sha256(b"mock trainer|" + (trainer or name).encode()).digest()
    trainer = peer_id_of(public_key(secret))
    manifest = {"format": SHARE_FORMAT, "share_version": SHARE_VERSION,
                "adapter": {"sha256": sha, "bytes": len(data), "format": "mock", "chunk_size": CHUNK,
                            "chunks": [hashlib.sha256(data).hexdigest()]},
                "base": {k: ident[k] for k in ("base_sha256", "pack_sha256", "suite_sha256")} | {"model": ident["model"]},
                "engine": {"share_version": SHARE_VERSION, "sha256": ident["engine_sha256"]},
                "lora": {"rank": 8, "alpha": 16.0, "tensors": 0}, "generation": "gen-0003", "created_at": int(time.time()),
                "parent": None, "training": {"examples": 120, "own_examples": 60, "replay_examples": 60},
                "gate": {"coding": {"before": 0.5, "after": 0.9, "wins": 20, "losses": 1}}, "private_data": False,
                "audience": ["devices", "friends"], "trainer": trainer}
    d = share_dir(paths, "inbox", sha)
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, ADAPTER_FILE["mock"]), "wb") as f:
        f.write(data)
    atomic_write_json(os.path.join(d, "envelope.json"), {"v": 1, "kind": "adapter-offer", "manifest": manifest,
                                                         "sigs": [{"by": "node", "sig": sign_offer(secret, manifest)}],
                                                         "attestations": []})
    # As if paired (devices) or marked trusted (friends) in the daemon's files, which the checks read.
    hive = os.path.join(paths.home, "hive")
    os.makedirs(hive, exist_ok=True)
    if group == "devices":
        ls = read_json(os.path.join(hive, "learning.json"), {}) or {}
        ls.setdefault("devices", {})[trainer] = {"name": name, "pairedAt": int(time.time() * 1000), "addrs": []}
        atomic_write_json(os.path.join(hive, "learning.json"), ls)
    elif group == "friends":
        so = read_json(os.path.join(hive, "social.json"), {}) or {}
        so.setdefault("friends", {})[trainer] = {"state": "friend", "name": name, "learnTrusted": True}
        atomic_write_json(os.path.join(hive, "social.json"), so)
    atomic_write_json(os.path.join(d, "state.json"), {"state": "complete", "from": trainer, "name": name, "group": group,
                                                      "trainer": trainer, "receivedAt": int(time.time() * 1000),
                                                      "done": 1, "total": 1})
    return {"id": sha, "trainer": trainer}


# ---------------------------------------------------------------- command line

COMMANDS = ("share", "receive")


def wants(argv):
    """True when the first command word is `share` or `receive` (used by __main__)."""
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--home":
            i += 2
            continue
        if a.startswith("--"):
            i += 1
            continue
        return a in COMMANDS
    return False


def main(argv=None):
    ap = argparse.ArgumentParser(prog="python -m learn", description="shared learning (see learn/SHARED-LEARNING.md)")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--home")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sh = sub.add_parser("share", help="status | sync | export | set <share|devices|friends|project> <on|off>")
    sh.add_argument("action", choices=["status", "sync", "export", "set", "identity"])
    sh.add_argument("key", nargs="?")
    sh.add_argument("value", nargs="?")
    rc = sub.add_parser("receive", help="status | run [--now] | discard | mock-offer")
    rc.add_argument("action", choices=["status", "run", "discard", "mock-offer"])
    rc.add_argument("--now", action="store_true")
    rc.add_argument("--max-minutes", type=float)
    rc.add_argument("--name", default="Test device")
    rc.add_argument("--group", default="devices", choices=list(GROUPS))
    rc.add_argument("--worse", action="store_true", help="mock-offer: a candidate worse than the current model")
    rc.add_argument("--unhealthy", action="store_true", help="mock-offer: a candidate that fails the health check")
    a = ap.parse_args(argv)
    paths = Paths(a.home)

    def done(obj, code=0):
        if a.json:
            print(json.dumps(obj, ensure_ascii=False, default=str))
        else:
            from .cli import _human
            print(_human(obj))
        return code

    try:
        if a.cmd == "share":
            if a.action == "status":
                return done(status(paths))
            if a.action == "sync":
                return done(sync(paths))
            if a.action == "export":
                return done(export(paths))
            if a.action == "identity":
                return done(identity(paths))
            if a.key is None or a.value not in ("on", "off"):
                return done({"error": "share set <share|devices|friends|project> <on|off>"}, 1)
            s = set_switch(paths, a.key, a.value == "on")
            res = sync(paths)
            return done({"ok": True, "switches": s, "export": res.get("export")})
        if a.action == "status":
            return done(status(paths))
        if a.action == "run":
            import signal
            signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
            res = receive_run(paths, ignore_idle=a.now, max_minutes=a.max_minutes)
            return done(res, 0 if res["status"] in ("finished", "paused", "nothing") else 1 if res["status"] == "error" else 2)
        if a.action == "discard":
            return done({"ok": True, "discarded": discard_inbox(paths, "user")})
        if a.action == "mock-offer":
            skills = {"coding": 0.97, "math": 0.6, "instruction": 0.6, "test_writing": 0.6}
            if a.worse:
                skills = {"coding": 0.2, "math": 0.2, "instruction": 0.2, "test_writing": 0.2}
            return done({"ok": True, **mock_offer(paths, a.name, a.group, skills, healthy=not a.unhealthy)})
    except (ShareError, PackError, RegistryError, ValueError) as e:
        return done({"error": str(e)}, 1)
    except Busy as e:
        return done({"error": "the engine is busy", "pid": e.args[0] if e.args else None}, 2)
    return 1
