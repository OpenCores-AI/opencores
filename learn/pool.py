"""The verified pool: practice that passed the acceptance rule, kept across generations (DESIGN-V2 3.5, change #3).

memory/verified.jsonl holds every accepted, non-held-out practice row (verify.practice_one rows with ok=True),
de-duplicated by row id and by normalised statement, newest kept, capped (settings train.pool_cap, default
5,000 rows; the oldest go first). Each generation trains a fresh adapter from the shipped base on its own rows
plus the whole pool, plus replay at the configured ratio (dataset.build: the recipe is unchanged, only the rows
grow). Old work is never lost and never replaced by unchecked data.

Rules:
  - a held-out row (verify.is_heldout) never enters the pool, and a pooled row whose statement equals one of the
    current generation's held-out statements is left out of that generation's training (no leak into the
    own_heldout measurement);
  - rows from the user's own code runs are dropped from the pool when use_my_code_runs is off;
  - `learn forget` deletes it (it lives in memory/);
  - memory/pending.jsonl (the carry-over of skipped generations before the pool existed) is read once and folded
    into the pool."""
import os
import re

from .jsonio import atomic_write_jsonl, read_jsonl
from .verify import is_heldout

DEFAULT_CAP = 5000


def path(paths):
    return os.path.join(paths.memory, "verified.jsonl")


def pending_path(paths):
    return os.path.join(paths.memory, "pending.jsonl")


def norm_task(task):
    return re.sub(r"\s+", " ", (task or "").strip().lower())


def load(paths):
    return [r for r in read_jsonl(path(paths)) if r.get("ok") and r.get("id")]


def poolable(row, heldout_percent):
    return bool(row.get("ok") and row.get("id") and row.get("task") and row.get("attempts")
                and not row.get("heldout") and not is_heldout(row["id"], heldout_percent))


def add(paths, rows, heldout_percent, cap=DEFAULT_CAP, generation=None, keep_user=True):
    """Appends the poolable rows (newest wins on a duplicate id or statement), folds in pending.jsonl, applies the
    cap. Returns {"added", "rows"}."""
    old = load(paths) + [r for r in read_jsonl(pending_path(paths)) if r.get("ok")]
    new = []
    for r in rows:
        if poolable(r, heldout_percent):
            r = dict(r)
            if generation and not r.get("generation"):
                r["generation"] = generation
            new.append(r)
    merged, seen_id, seen_task = [], set(), set()
    for r in reversed(old + new):  # newest first
        t = norm_task(r.get("task"))
        if r["id"] in seen_id or t in seen_task or not poolable(r, heldout_percent):
            continue
        if not keep_user and r.get("source") == "user":
            continue
        seen_id.add(r["id"])
        seen_task.add(t)
        merged.append(r)
    merged = list(reversed(merged[: int(cap)]))
    os.makedirs(paths.memory, exist_ok=True)
    atomic_write_jsonl(path(paths), merged)
    if os.path.exists(pending_path(paths)):
        os.remove(pending_path(paths))
    before = {r["id"] for r in old}
    return {"added": sum(1 for r in merged if r["id"] not in before), "rows": len(merged)}


def training_rows(paths, own_rows, heldout_percent):
    """This generation's rows plus the pool (and any pending.jsonl left from an older engine), without duplicates
    and without any pooled row that repeats one of this generation's held-out statements. Returns
    (rows, pooled_count)."""
    own_ids = {r.get("id") for r in own_rows}
    own_tasks = {norm_task(r.get("task")) for r in own_rows if r.get("task")}
    held_tasks = {norm_task(r.get("task")) for r in own_rows if r.get("ok") and (r.get("heldout") or is_heldout(r.get("id"), heldout_percent))}
    extra, seen = [], set()
    for r in reversed(load(paths) + read_jsonl(pending_path(paths))):
        t = norm_task(r.get("task"))
        if not r.get("ok") or r.get("id") in own_ids or t in own_tasks or t in held_tasks or r.get("id") in seen or t in seen:
            continue
        seen.update((r.get("id"), t))
        extra.append(r)
    return list(own_rows) + extra, len(extra)
