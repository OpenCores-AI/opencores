"""Where practice comes from, in order of value:

  (a) user   the user's own Code-mode runs in the app database: a request whose Python failed and was then
             fixed, failed and never fixed, or ran first time. Read-only, local only, opt-out
             (settings.use_my_code_runs). The request is never trained on directly: it only seeds a new,
             self-contained exercise that must pass the same verification as everything else.
  (b) self   exercises the model proposes for itself: easier steps toward tasks it failed in earlier
             generations (memory/failed.jsonl), and topic exercises to fill the generation.
  (c) replay a fixed set shipped with the model (pack/replay.jsonl), mixed into training so it does not
             forget what it already knows.

The database query (app schema of lib/server/db.ts, inspected on 2026-11-15):
  messages(id, chat_id, role, content, steps JSON, created_at ms, meta JSON). An assistant message's
  `steps` is a list of {type: "search"|"fetch"|"python", label, input, output, error, startedAt, ms};
  for python steps `input` is the code that ran and `error` is true when it exited non-zero. The task
  is the closest earlier user message of the same chat.
The connection is opened with mode=ro and PRAGMA query_only; nothing is ever written to the app database."""
import json
import os
import random
import sqlite3
import time

from .jsonio import read_jsonl, short_hash
from .prompts import CONTEXTS, TOPICS

USER_QUERY = """
SELECT a.id, a.chat_id, a.created_at, a.steps,
       (SELECT u.content FROM messages u
         WHERE u.chat_id = a.chat_id AND u.role = 'user' AND u.created_at <= a.created_at
         ORDER BY u.created_at DESC LIMIT 1) AS request
  FROM messages a
 WHERE a.role = 'assistant'
   AND a.created_at >= ?
   AND a.steps LIKE '%"python"%'
 ORDER BY a.created_at DESC
 LIMIT ?
"""

MAX_REQUEST = 3000
MAX_CODE = 4000
MAX_ERROR = 800


def open_readonly(db_path):
    uri = "file:" + os.path.abspath(db_path) + "?mode=ro"
    con = sqlite3.connect(uri, uri=True, timeout=5)
    con.execute("PRAGMA query_only = 1")
    return con


def classify(steps):
    """From the python steps of one answer: (outcome, failed code, error, final code) or None.
    fixed  = at least one failed run followed later by a run that succeeded
    failed = every run failed
    ok     = the first run succeeded"""
    runs = [s for s in steps if isinstance(s, dict) and s.get("type") == "python" and isinstance(s.get("input"), str)]
    runs = [s for s in runs if s["input"].strip()]
    if not runs:
        return None
    errs = [bool(s.get("error")) for s in runs]
    last_ok = max((i for i, e in enumerate(errs) if not e), default=None)
    if last_ok is None:
        r = runs[-1]
        return "failed", r["input"], str(r.get("output") or ""), None
    first_fail = next((i for i, e in enumerate(errs) if e), None)
    if first_fail is not None and first_fail < last_ok:
        f = max(i for i in range(last_ok) if errs[i])
        return "fixed", runs[f]["input"], str(runs[f].get("output") or ""), runs[last_ok]["input"]
    return "ok", None, None, runs[last_ok]["input"]


def user_seeds(db_path, days=90, limit=60, now_ms=None):
    """Seeds from the user's own Code-mode runs, best first: fixed, failed, ok. Empty when the database
    is missing or unreadable (the engine then practises on its own topics)."""
    if not db_path or not os.path.exists(db_path):
        return []
    now_ms = now_ms or int(time.time() * 1000)
    since = now_ms - days * 86400_000
    try:
        con = open_readonly(db_path)
        try:
            rows = con.execute(USER_QUERY, (since, limit * 4)).fetchall()
        finally:
            con.close()
    except sqlite3.Error:
        return []
    out = []
    for mid, chat_id, created, steps, request in rows:
        try:
            steps = json.loads(steps or "[]")
        except json.JSONDecodeError:
            continue
        c = classify(steps)
        if not c or not (request or "").strip():
            continue
        outcome, failed_code, error, final_code = c
        out.append({"id": short_hash(f"user|{mid}"), "outcome": outcome, "created_at": created,
                    "request": request.strip()[:MAX_REQUEST],
                    "failed_code": (failed_code or "")[:MAX_CODE] or None,
                    "error": (error or "")[-MAX_ERROR:] or None,
                    "final_code": (final_code or "")[:MAX_CODE] or None})
    rank = {"fixed": 0, "failed": 1, "ok": 2}
    out.sort(key=lambda s: (rank[s["outcome"]], -s["created_at"]))
    return out[:limit]


def preview(db_path, days=90, limit=60):
    """Counts only, no text: what the Learning page shows under 'learn from my own code runs'."""
    seeds = user_seeds(db_path, days, limit)
    counts = {"fixed": 0, "failed": 0, "ok": 0}
    for s in seeds:
        counts[s["outcome"]] += 1
    return {"available": len(seeds), **counts, "days": days}


def build_specs(gen_number, n_tasks, user, failed, rng_seed=1000):
    """The list of exercises for one generation, in order. User seeds first (most valuable), then
    practice toward failed tasks alternating with topic exercises, as in selfloop.main."""
    rng = random.Random(rng_seed + gen_number)
    specs = []
    for s in user[:n_tasks]:
        specs.append({"kind": "user", "source": "user", "seed": s, "seed_id": s["id"]})
    failed = list(failed)
    rng.shuffle(failed)
    i = len(specs)
    j = 0
    while len(specs) < n_tasks:
        if failed and i % 2 == 0:
            t = failed[j % len(failed)]
            j += 1
            specs.append({"kind": "practice", "source": "self", "task": t, "seed_id": short_hash(t)})
        else:
            topic, context, level = rng.choice(TOPICS), rng.choice(CONTEXTS), rng.choice([2, 3, 3, 4, 4, 5])
            specs.append({"kind": "topic", "source": "self", "topic": topic, "context": context, "level": level,
                          "seed_id": short_hash(f"{topic}|{context}|{level}|{i}")})
        i += 1
    for k, s in enumerate(specs):
        s["i"] = k
    return specs


def failed_tasks(memory_dir, limit=500):
    """Tasks the model mostly failed in earlier generations (pass rate of its attempts <= 0.5)."""
    rows = read_jsonl(os.path.join(memory_dir, "failed.jsonl"))
    seen, out = set(), []
    for r in reversed(rows):
        if r.get("task") and r["task"] not in seen:
            seen.add(r["task"])
            out.append(r["task"])
        if len(out) >= limit:
            break
    return out


def failed_origins(memory_dir):
    """{task: "model" | "user"} from memory/failed.jsonl; rows written before origins were recorded count as "user"."""
    out = {}
    for r in read_jsonl(os.path.join(memory_dir, "failed.jsonl")):
        if r.get("task"):
            out[r["task"]] = "model" if r.get("origin") == "model" else "user"
    return out


def validate_replay_row(r):
    msgs = r.get("messages") if isinstance(r, dict) else None
    if not isinstance(msgs, list) or len(msgs) < 2:
        return "messages must be a list of at least two turns"
    roles = [m.get("role") for m in msgs if isinstance(m, dict)]
    if len(roles) != len(msgs) or any(not isinstance(m.get("content"), str) for m in msgs):
        return "every turn needs a role and a text content"
    if roles[-1] != "assistant":
        return "the last turn must be the assistant's"
    if any(x not in ("system", "user", "assistant") for x in roles):
        return "roles must be system, user or assistant"
    return None
