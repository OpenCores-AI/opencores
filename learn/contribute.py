"""Contribution: send the exercises this computer generated and verified to the OpenCores project server, so
the next version of the Core models can be trained on them. Design, protocol and threat model:
learn/CONTRIBUTION.md. Plain-words privacy text: PRIVACY-CONTRIBUTION.md.

Off until the user says yes. Two tiers, each its own switch:
  Tier 1 (the default once the user says yes): exercises the model wrote for itself from the shipped topic
         list ("topic" rows), checked by its own tests here. They contain no user content.
  Tier 2 (separate switch, off by default): exercises derived from the user's own work: those seeded by the
         user's Code-mode runs ("user" rows) and the easier practice steps toward earlier failures
         ("practice" rows, because a failed task can itself come from the user's work; the engine does not
         record where a failed task came from).
Never sent in any tier: chats, files, file paths, repository names, environment variables, secrets, the
library, personal packs, emergency queries, usage telemetry, and this computer's private probe items
(held-out exercises, see SHARED-LEARNING.md 2.4).

Every item passes contribute_scrub.item_problem (secrets, e-mail, phones, home paths and local names, host
names, IPs, sizes, exercise shape) whatever its tier, and is dropped (never redacted) on any match. The raw
test logs of failed attempts are not sent: only the exception name (they contain interpreter paths).

Identity: a random Ed25519 key made on this computer; the installation id is the first 32 hex digits of the
SHA-256 of its public key. No account, no e-mail. `rotate` makes a new key (the old ones are kept only so
that `forget` can ask the server to delete what they sent).

Files, in $OPENCORES_HOME/contribute/ (outside learn/, so `learn forget` does not lose the key needed to ask
for deletion; `contribute forget` removes all of it):
  settings.json   {"asked", "on", "tier2", "server"?}          all false / absent by default
  identity.json   current key and retired keys (mode 600)
  queue.jsonl     items checked and waiting to be sent (exactly what preview shows)
  seen.json       ids already handled, so nothing is queued twice
  sent.jsonl      the local log: every batch sent, with the exact payload text that was signed
  state.json      counters, backoff, last result, pending deletion
"""
import argparse
import base64
import hashlib
import json
import os
import random
import re
import shutil
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

from . import __version__ as ENGINE_VERSION
from . import contribute_ed25519 as ed
from . import contribute_scrub as scrub
from .jsonio import append_jsonl, atomic_write_json, atomic_write_jsonl, read_json, read_jsonl
from .paths import Paths

PROTOCOL = 1
AUDIENCE = "opencores-ingest"
SIGN_BATCH = b"opencores-contribution/1\n"
SIGN_DELETE = b"opencores-deletion/1\n"
# The project server. Empty until the project runs one: then nothing is ever sent, whatever the switches say.
DEFAULT_SERVER = ""
MAX_BATCH_ITEMS = 50
MAX_BATCH_BYTES = 512 * 1024
MIN_BATCH = 10  # a tick sends only when this many items wait, or the oldest waited a day
MAX_QUEUE = 2000
MAX_LOG_BATCHES = 2000
MAX_BACKOFF = 24 * 3600
TIMEOUT = 30
ERROR_NAME = re.compile(r"^([A-Za-z_][\w.]*(Error|Exception|Exit|Interrupt|Warning))\b")
COMMANDS = ("contribute",)


class ContributeError(Exception):
    pass


# ---------------------------------------------------------------- files

def cdir(paths, *parts):
    root = os.environ.get("OPENCORES_CONTRIBUTE_HOME") or os.path.join(paths.home, "contribute")
    return os.path.join(root, *parts)


def settings(paths):
    s = read_json(cdir(paths, "settings.json"), {}) or {}
    return {"asked": s.get("asked") is True, "on": s.get("on") is True, "tier2": s.get("tier2") is True,
            "server": s.get("server") if isinstance(s.get("server"), str) else None}


def _save_settings(paths, s):
    os.makedirs(cdir(paths), mode=0o700, exist_ok=True)
    atomic_write_json(cdir(paths, "settings.json"), s, mode=0o600)


def _state(paths):
    st = read_json(cdir(paths, "state.json"), {}) or {}
    st.setdefault("counters", {})
    return st


def _save_state(paths, st):
    os.makedirs(cdir(paths), mode=0o700, exist_ok=True)
    atomic_write_json(cdir(paths, "state.json"), st, mode=0o600)


def _count(st, key, n=1):
    st["counters"][key] = st["counters"].get(key, 0) + n


def server_url(paths):
    """The server to send to, or None. Override for development and tests: OPENCORES_CONTRIBUTE_URL or
    `contribute server <url>`. Only https, or http to this computer."""
    url = os.environ.get("OPENCORES_CONTRIBUTE_URL") or settings(paths)["server"] or DEFAULT_SERVER
    if not url:
        return None
    u = urllib.parse.urlparse(url)
    if u.scheme == "https" and u.hostname:
        return url.rstrip("/")
    if u.scheme == "http" and u.hostname in ("127.0.0.1", "localhost", "::1"):
        return url.rstrip("/")
    return None


def set_switch(paths, key, value):
    """key: on | tier2 | asked. Turning contribution off empties the queue; turning Tier 2 off drops the
    Tier 2 items waiting. Nothing already sent is affected (that is `forget`)."""
    s = settings(paths)
    if key not in ("on", "tier2", "asked"):
        raise ValueError("unknown switch (on, tier2)")
    s[key] = bool(value)
    if key == "on":
        s["asked"] = True
    _save_settings(paths, {k: v for k, v in s.items() if v is not None})
    if key == "on" and not value:
        atomic_write_jsonl(cdir(paths, "queue.jsonl"), [])
    if key == "tier2" and not value:
        q = read_jsonl(cdir(paths, "queue.jsonl"))
        atomic_write_jsonl(cdir(paths, "queue.jsonl"), [i for i in q if i.get("tier") == 1])
    return settings(paths)


def answer_first_question(paths, yes):
    """The one-time question at first start. Yes means Tier 1 only; Tier 2 is never switched on here."""
    s = settings(paths)
    s.update(asked=True, on=bool(yes), tier2=False)
    _save_settings(paths, {k: v for k, v in s.items() if v is not None})
    return settings(paths)


def set_server(paths, url):
    s = settings(paths)
    s["server"] = url or None
    _save_settings(paths, {k: v for k, v in s.items() if v is not None})
    if url and not server_url(paths):
        raise ValueError("the server must be https://..., or http:// on this computer")
    return server_url(paths)


# ---------------------------------------------------------------- identity

def _b64(b):
    return base64.b64encode(b).decode()


def installation_id(pub):
    return hashlib.sha256(pub).hexdigest()[:32]


def identity(paths, create=True):
    path = cdir(paths, "identity.json")
    ident = read_json(path)
    if ident and ident.get("secret"):
        return ident
    if not create:
        return None
    secret = ed.new_secret()
    pub = ed.public_key(secret)
    ident = {"secret": _b64(secret), "pub": _b64(pub), "id": installation_id(pub), "created": int(time.time()), "retired": []}
    os.makedirs(cdir(paths), mode=0o700, exist_ok=True)
    atomic_write_json(path, ident, mode=0o600)
    return ident


def rotate(paths):
    """A new installation key. Later uploads cannot be linked to earlier ones by the server. The retired key
    stays on this computer only so that `forget` can still prove it and ask for its data to be deleted."""
    old = identity(paths, create=False)
    retired = (old or {}).get("retired", [])
    if old:
        retired.append({"secret": old["secret"], "pub": old["pub"], "id": old["id"], "created": old.get("created"),
                        "retired": int(time.time())})
    if old:
        os.remove(cdir(paths, "identity.json"))
    new = identity(paths)
    new["retired"] = retired
    atomic_write_json(cdir(paths, "identity.json"), new, mode=0o600)
    return {"id": new["id"], "previous": [r["id"] for r in retired]}


def _signed(secret_b64, pub_b64, domain, payload_obj, kind):
    payload = json.dumps(payload_obj, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    sig = ed.sign(base64.b64decode(secret_b64), domain + payload.encode("utf-8"))
    return {"v": PROTOCOL, "kind": kind, "pub": pub_b64, "sig": _b64(sig), "payload": payload}


# ---------------------------------------------------------------- collecting

def _context(paths):
    from .registry import Registry
    from .suite import Pack, PackError
    model = None
    try:
        model = Pack(paths.pack).manifest.get("model")
    except (PackError, OSError, TypeError):
        pass
    try:
        adapter = Registry(paths).active().get("sha256")
    except Exception:  # noqa: BLE001
        adapter = None
    app = read_json(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "package.json"), {}) or {}
    return {"model": model if isinstance(model, str) else None, "adapter": adapter, "app_version": app.get("version"),
            "names": scrub.local_names()}


def tier_of(row):
    """1 for an exercise the model wrote from the shipped topic list; 2 for anything derived from the user's
    work or that may be (user-seeded rows and practice steps toward earlier failures)."""
    if row.get("kind") == "topic" and row.get("source", "self") == "self":
        return 1
    return 2


def _error_name(log):
    lines = (log or "").strip().splitlines()
    if not lines:
        return "Failed"
    if lines[-1].strip() == "timeout":
        return "Timeout"
    for line in reversed(lines):
        m = ERROR_NAME.match(line.strip())
        if m:
            return m.group(1).split(".")[-1][:60]
    return "Failed"


def build_item(row, ctx):
    """The item that would be sent for one verified practice row, without any check yet."""
    from .prompts import TOPICS
    atts = []
    for a in (row.get("attempts") or [])[: scrub.MAX_ATTEMPTS]:
        ok = bool(a.get("ok"))
        atts.append({"code": a.get("code") or "", "ok": ok, "error": None if ok else _error_name(a.get("log") or "")})
    rate = sum(a["ok"] for a in atts) / len(atts) if atts else None
    topic = row.get("topic") if row.get("topic") in TOPICS else None
    return {"id": str(row.get("id") or "")[:32], "tier": tier_of(row), "kind": row.get("kind") if row.get("kind") in ("topic", "practice", "user") else "other",
            "topic": topic, "task": row.get("task"), "tests": row.get("tests"), "solution": row.get("solution"),
            "attempts": atts, "mutation_score": row.get("mutation_score"), "pass_rate": round(rate, 4) if rate is not None else None,
            "model": ctx.get("model"), "adapter": ctx.get("adapter"), "engine": ENGINE_VERSION}


def _candidate_rows(paths):
    """(row, spec or None) for every verified, non-held-out practice row still on this computer."""
    from .verify import spec_key
    out = []
    work = paths.p("work")
    if os.path.isdir(work):
        for gen in sorted(os.listdir(work)):
            d = os.path.join(work, gen)
            specs = {spec_key(s): s for s in read_jsonl(os.path.join(d, "specs.jsonl")) if isinstance(s, dict) and "i" in s}
            for r in read_jsonl(os.path.join(d, "selfgen.jsonl")):
                out.append((r, specs.get(r.get("key"))))
    for r in read_jsonl(os.path.join(paths.memory, "pending.jsonl")):
        out.append((r, None))
    return [(r, s) for r, s in out if isinstance(r, dict) and r.get("ok") and not r.get("heldout") and r.get("id")]


def check_item(item, row, spec, names):
    """None when the item may be queued, else the reason it is dropped."""
    if not isinstance(item.get("mutation_score"), (int, float)) or item["mutation_score"] < 0.7:
        return "weak_tests"
    p = scrub.item_problem(item, names)
    if p:
        return p
    if item["tier"] == 2 and item["kind"] == "user":
        seed = (spec or {}).get("seed") if isinstance(spec, dict) else None
        if not isinstance(seed, dict):
            return "source_unknown"  # cannot check it against the original request: not sent
        texts = [item["task"], item["tests"], item["solution"]] + [a["code"] for a in item["attempts"]]
        if scrub.overlaps_source(texts, [seed.get("request"), seed.get("failed_code"), seed.get("final_code"), seed.get("error")]):
            return "repeats_your_request_or_code"
    return None


def collect(paths):
    """Adds every new verified row that passes the checks to the queue, for the tiers switched on. Rows of
    a tier that is off are not marked as seen, so they can still be queued if the tier is switched on later
    (while they are still on this computer)."""
    s = settings(paths)
    if not s["on"]:
        return {"queued": 0, "dropped": {}, "skipped": "off"}
    ctx = _context(paths)
    seen_path = cdir(paths, "seen.json")
    seen = read_json(seen_path, {}) or {}
    queue = read_jsonl(cdir(paths, "queue.jsonl"))
    queued_ids = {i["id"] for i in queue}
    st = _state(paths)
    dropped, added = {}, 0
    for row, spec in _candidate_rows(paths):
        rid = str(row["id"])[:32]
        if rid in seen or rid in queued_ids:
            continue
        item = build_item(row, ctx)
        if item["tier"] == 2 and not s["tier2"]:
            continue
        why = check_item(item, row, spec, ctx["names"])
        if why:
            reason = why.split(":")[0]
            dropped[reason] = dropped.get(reason, 0) + 1
            _count(st, "dropped_" + reason)
            seen[rid] = "dropped"
            continue
        if len(queue) >= MAX_QUEUE:
            break
        item["queued_at"] = int(time.time())
        queue.append(item)
        queued_ids.add(rid)
        seen[rid] = "queued"
        added += 1
    if len(seen) > 20000:
        seen = dict(list(seen.items())[-20000:])
    os.makedirs(cdir(paths), mode=0o700, exist_ok=True)
    atomic_write_jsonl(cdir(paths, "queue.jsonl"), queue)
    atomic_write_json(seen_path, seen, mode=0o600)
    _count(st, "queued", added)
    _save_state(paths, st)
    return {"queued": added, "dropped": dropped, "waiting": len(queue)}


# ---------------------------------------------------------------- batches

def _wire_item(item):
    return {k: v for k, v in item.items() if k != "queued_at"}


def next_payload(paths, ident=None):
    """The payload of the next batch, exactly as it would be signed and sent, and the ids it carries."""
    s = settings(paths)
    ident = ident or identity(paths)
    ctx_app = _context(paths)["app_version"]
    items, size = [], 0
    for it in read_jsonl(cdir(paths, "queue.jsonl")):
        if it.get("tier") == 2 and not s["tier2"]:
            continue
        w = _wire_item(it)
        n = len(json.dumps(w, ensure_ascii=False).encode("utf-8"))
        if items and (len(items) >= MAX_BATCH_ITEMS or size + n > MAX_BATCH_BYTES):
            break
        items.append(w)
        size += n
    payload = {"v": PROTOCOL, "aud": AUDIENCE, "installation": ident["id"], "batch": os.urandom(8).hex(),
               "ts": int(time.time()), "app_version": ctx_app, "items": items}
    return payload


def preview(paths):
    """What the next upload would contain, item by item, before anything is sent. Collects first."""
    s = settings(paths)
    if s["on"]:
        collect(paths)
    ident = identity(paths) if s["on"] else None
    payload = next_payload(paths, ident) if ident else None
    queue = read_jsonl(cdir(paths, "queue.jsonl"))
    return {"on": s["on"], "tier2": s["tier2"], "server": server_url(paths), "installation": ident["id"] if ident else None,
            "waiting": len(queue), "payload": payload,
            "note": "This is the exact text that would be signed with this installation's key and sent. Nothing has been sent."}


def _post(url, body, timeout=TIMEOUT):
    data = json.dumps(body, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(url, data=data, method="POST", headers={"Content-Type": "application/json",
                                                                           "User-Agent": f"opencores-learn/{ENGINE_VERSION}"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:  # noqa: S310 - https or loopback only (server_url)
            raw = r.read(1 << 20)
            return r.status, json.loads(raw.decode("utf-8") or "{}"), None
    except urllib.error.HTTPError as e:
        try:
            data = json.loads(e.read(1 << 16).decode("utf-8") or "{}")
        except (ValueError, OSError):
            data = {}
        return e.code, data, e.headers.get("Retry-After") if e.headers else None
    except (urllib.error.URLError, OSError, ValueError) as e:
        return None, {"error": str(getattr(e, "reason", e))}, None


def _backoff(st, retry_after=None):
    st["failures"] = st.get("failures", 0) + 1
    delay = min(MAX_BACKOFF, 60 * (2 ** min(st["failures"], 12)))
    delay = delay * (0.75 + random.random() / 2)
    if retry_after:
        try:
            delay = max(delay, min(MAX_BACKOFF, float(retry_after)))
        except ValueError:
            pass
    st["next_attempt"] = int(time.time() + delay)


def send(paths, now=False):
    """Sends one batch if contribution is on, a server is known, and either `now` or enough is waiting and
    the backoff allows it. Returns what happened."""
    s = settings(paths)
    if not s["on"]:
        return {"sent": 0, "status": "off"}
    url = server_url(paths)
    if not url:
        return {"sent": 0, "status": "no_server"}
    st = _state(paths)
    if not now and st.get("next_attempt", 0) > time.time():
        return {"sent": 0, "status": "waiting", "next_attempt": st["next_attempt"]}
    collect(paths)
    st = _state(paths)
    queue = read_jsonl(cdir(paths, "queue.jsonl"))
    eligible = [i for i in queue if i.get("tier") == 1 or s["tier2"]]
    if not eligible:
        return {"sent": 0, "status": "empty"}
    oldest = min(i.get("queued_at", 0) for i in eligible)
    if not now and len(eligible) < MIN_BATCH and time.time() - oldest < 86400:
        return {"sent": 0, "status": "collecting", "waiting": len(eligible)}
    ident = identity(paths)
    payload = next_payload(paths, ident)
    env = _signed(ident["secret"], ident["pub"], SIGN_BATCH, payload, "contribution-batch")
    code, data, retry = _post(url + "/v1/contributions", env)
    ids = {i["id"] for i in payload["items"]}
    if code == 200 and isinstance(data, dict) and data.get("ok"):
        log = {"time": int(time.time()), "server": url, "batch": payload["batch"], "installation": ident["id"],
               "items": len(ids), "result": {k: data.get(k) for k in ("stored", "rejected") if k in data},
               "payload": env["payload"]}
        append_jsonl(cdir(paths, "sent.jsonl"), log)
        _trim_log(paths)
        atomic_write_jsonl(cdir(paths, "queue.jsonl"), [i for i in queue if i["id"] not in ids])
        seen = read_json(cdir(paths, "seen.json"), {}) or {}
        seen.update({i: "sent" for i in ids})
        atomic_write_json(cdir(paths, "seen.json"), seen, mode=0o600)
        st.update(failures=0, next_attempt=0, last_sent=log["time"], last_error=None)
        _count(st, "sent", len(ids))
        _count(st, "batches")
        _save_state(paths, st)
        return {"sent": len(ids), "status": "sent", "batch": payload["batch"], "result": log["result"]}
    if code in (400, 413, 422) or (code == 403 and isinstance(data, dict) and data.get("error") == "deleted_installation"):
        # The server will never take this batch as it is: do not retry it forever. Logged without payload.
        append_jsonl(cdir(paths, "sent.jsonl"), {"time": int(time.time()), "server": url, "batch": payload["batch"],
                                                 "installation": ident["id"], "items": len(ids), "refused": data.get("error") if isinstance(data, dict) else code})
        atomic_write_jsonl(cdir(paths, "queue.jsonl"), [i for i in queue if i["id"] not in ids])
        seen = read_json(cdir(paths, "seen.json"), {}) or {}
        seen.update({i: "refused" for i in ids})
        atomic_write_json(cdir(paths, "seen.json"), seen, mode=0o600)
        _count(st, "refused", len(ids))
        st["last_error"] = f"refused: {data.get('error') if isinstance(data, dict) else code}"
        _save_state(paths, st)
        return {"sent": 0, "status": "refused", "error": st["last_error"]}
    _backoff(st, retry)
    st["last_error"] = f"{code or 'network'}: {(data or {}).get('error', '')}".strip()
    _save_state(paths, st)
    return {"sent": 0, "status": "retry_later", "error": st["last_error"], "next_attempt": st["next_attempt"]}


def _trim_log(paths):
    p = cdir(paths, "sent.jsonl")
    rows = read_jsonl(p)
    if len(rows) > MAX_LOG_BATCHES:
        atomic_write_jsonl(p, rows[-MAX_LOG_BATCHES:])


def log(paths, limit=20, full=False):
    rows = read_jsonl(cdir(paths, "sent.jsonl"))[-limit:]
    if not full:
        rows = [{k: v for k, v in r.items() if k != "payload"} for r in rows]
    return {"batches": rows, "file": cdir(paths, "sent.jsonl")}


# ---------------------------------------------------------------- deletion

def _delete_one(url, key):
    payload = {"v": PROTOCOL, "aud": AUDIENCE, "installation": key["id"], "ts": int(time.time()), "nonce": os.urandom(8).hex()}
    env = _signed(key["secret"], key["pub"], SIGN_DELETE, payload, "deletion-request")
    code, data, _ = _post(url + "/v1/contributions/delete", env)
    return code == 200 and isinstance(data, dict) and data.get("ok"), code, data


def forget(paths):
    """Switches contribution off, asks the server to delete everything sent with the current and every
    retired key (each request signed by that key), then deletes everything on this computer. If the server
    cannot be reached, the keys are kept until a later `forget` or `tick` succeeds."""
    s = settings(paths)
    s.update(on=False, tier2=False, asked=True)
    _save_settings(paths, {k: v for k, v in s.items() if v is not None})
    atomic_write_jsonl(cdir(paths, "queue.jsonl"), [])
    ident = identity(paths, create=False)
    sent_any = bool(read_jsonl(cdir(paths, "sent.jsonl")))
    keys = ([ident] if ident else []) + list((ident or {}).get("retired", []))
    url = server_url(paths)
    results = []
    if keys and sent_any:
        if not url:
            st = _state(paths)
            st["deletion_pending"] = True
            _save_state(paths, st)
            return {"ok": False, "status": "server_unknown", "pending": True,
                    "note": "Contribution is off. The server address is not known, so the deletion request is kept and sent later."}
        for k in keys:
            ok, code, data = _delete_one(url, k)
            results.append({"installation": k["id"], "ok": ok, "code": code})
        if not all(r["ok"] for r in results):
            st = _state(paths)
            st["deletion_pending"] = True
            st["last_error"] = "deletion request failed; it will be retried"
            _save_state(paths, st)
            return {"ok": False, "status": "pending", "results": results}
    root = cdir(paths)
    shutil.rmtree(root, ignore_errors=True)
    _save_settings(paths, {"asked": True, "on": False, "tier2": False})
    return {"ok": True, "status": "deleted", "results": results,
            "note": "Deleted on this computer" + (" and requested on the server." if results else ".")}


# ---------------------------------------------------------------- status and the app's tick

def status(paths):
    s = settings(paths)
    st = _state(paths)
    ident = identity(paths, create=False)
    queue = read_jsonl(cdir(paths, "queue.jsonl"))
    sent = read_jsonl(cdir(paths, "sent.jsonl"))
    return {"asked": s["asked"], "on": s["on"], "tier2": s["tier2"], "server": server_url(paths),
            "available": server_url(paths) is not None,
            "installation": ident["id"] if ident else None, "retired_keys": len((ident or {}).get("retired", [])),
            "waiting": {"tier1": sum(1 for i in queue if i.get("tier") == 1), "tier2": sum(1 for i in queue if i.get("tier") == 2)},
            "sent_items": sum(r.get("items", 0) for r in sent if "payload" in r), "sent_batches": sum(1 for r in sent if "payload" in r),
            "last_sent": st.get("last_sent"), "next_attempt": st.get("next_attempt") or None, "last_error": st.get("last_error"),
            "deletion_pending": bool(st.get("deletion_pending")), "counters": st.get("counters", {}),
            "log_file": cdir(paths, "sent.jsonl")}


def tick(paths):
    """Called by the app every 10 minutes: retry a pending deletion, else collect and maybe send one batch."""
    st = _state(paths)
    if st.get("deletion_pending"):
        return {"forget": forget(paths)}
    if not settings(paths)["on"]:
        return {"status": "off"}
    return {"collect": collect(paths), "send": send(paths)}  # send collects again: cheap, nothing new


# ---------------------------------------------------------------- CLI

def wants(argv):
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
    ap = argparse.ArgumentParser(prog="python -m learn contribute", description="contribution (see learn/CONTRIBUTION.md)")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--home")
    sub = ap.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("contribute")
    c.add_argument("action", choices=["status", "preview", "on", "off", "tier", "send", "forget", "collect", "tick",
                                      "log", "rotate", "ask", "server"])
    c.add_argument("value", nargs="?")
    c.add_argument("--now", action="store_true")
    c.add_argument("--full", action="store_true", help="log: include the exact payloads")
    c.add_argument("--limit", type=int, default=20)
    a = ap.parse_args(argv)
    paths = Paths(a.home)

    def done(obj, code=0):
        print(json.dumps(obj, ensure_ascii=False, default=str, indent=None if a.json else 2))
        return code

    try:
        act = a.action
        if act == "status":
            return done(status(paths))
        if act == "preview":
            return done(preview(paths))
        if act in ("on", "off"):
            set_switch(paths, "on", act == "on")
            return done(status(paths))
        if act == "ask":
            if a.value not in ("yes", "no"):
                return done({"error": "contribute ask yes|no"}, 1)
            answer_first_question(paths, a.value == "yes")
            return done(status(paths))
        if act == "tier":
            if a.value not in ("1", "2"):
                return done({"error": "contribute tier 1|2  (2 also sends exercises derived from your own work)"}, 1)
            if a.value == "2" and not settings(paths)["on"]:
                return done({"error": "switch contribution on first"}, 1)
            set_switch(paths, "tier2", a.value == "2")
            return done(status(paths))
        if act == "send":
            res = send(paths, now=True)
            return done(res, 0 if res["status"] in ("sent", "empty") else 2)
        if act == "collect":
            return done(collect(paths))
        if act == "tick":
            return done(tick(paths))
        if act == "forget":
            res = forget(paths)
            return done(res, 0 if res["ok"] else 2)
        if act == "log":
            return done(log(paths, a.limit, a.full))
        if act == "rotate":
            return done(rotate(paths))
        if act == "server":
            return done({"server": set_server(paths, a.value)})
    except (ContributeError, ValueError) as e:
        return done({"error": str(e)}, 1)
    return 1


if __name__ == "__main__":
    sys.exit(main())
