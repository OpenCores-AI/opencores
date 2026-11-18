"""The verified-solution library: past solutions that passed a check by execution, kept on this computer and
shown to the model as worked examples for similar new requests.

What goes in (add): a task statement, the code that passed, the tests it passed and which check that was:
  "practice"  an exercise the learning engine accepted (verify.judge: agreed tests, mutation score)
  "request"   a request of the user whose code passed the examples written in the request (answer.check_code)
  "bank"      a problem with tests that came with the model (not used in this release)
Nothing that did not pass a run is stored.

Rules:
  - local and private: one file under $OPENCORES_HOME/learn/library/, mode 0600; never shared, never sent to
    the hive, never put into a shared adapter; the user can list and delete entries (`learn library ...`).
  - de-duplication: the same statement (whitespace and case folded) is stored once; a statement whose word
    set overlaps an existing one by 90% or more (Jaccard) replaces it only if it is newer.
  - size cap (default 2,000 entries): the least recently used entries go first.
  - held-out split: 10% of entries, chosen by a hash of the statement, are stored but never retrieved. They
    measure the library's effect on this computer without leakage (`learn library measure`: solve the
    held-out statements with and without the library and compare against their stored tests).
  - retrieval (RETRIEVAL below): a relevance gate decides whether any example is shown at all. Signals:
    "bm25" (BM25 over the statement's words; the first release's rule, which in practice never filtered),
    "cosine" (TF-IDF cosine over words, word pairs and the function signature's name and argument parts, a
    0-1 score that does not grow with the request's length), or "both" (cosine above the threshold AND among
    BM25's top 3). Never the statement itself, never a held-out entry. The threshold, the number of examples
    and the prompt format were chosen on a development split disjoint from every test item
    (RSI-LOG.md, "Library, second attempt").
"""
import hashlib
import math
import os
import re
import time

from .jsonio import atomic_write_jsonl, read_jsonl

DEFAULT_CAP = 2000
HELDOUT_PERCENT = 10
MIN_SCORE = 8.0
# The retrieval rule. ROUND1 is the first release's rule, kept for the record and for the tests.
ROUND1 = {"signal": "bm25", "min_score": MIN_SCORE, "min_cosine": 0.0, "k": 2, "tests": False, "instruction": "default"}
# The rule chosen on the development split in the second attempt (RSI-LOG.md, RSI-RESULTS.md 3.3): cosine of
# at least 0.15 AND among BM25's top 3, at most 2 examples, solutions only, the default instruction. It shows an
# example for about 13-19% of benchmark requests instead of all of them. It did not improve the test pools either,
# so the library ships switched off (config.json checks.library = false).
RETRIEVAL = {"signal": "both", "min_score": 0.0, "min_cosine": 0.15, "k": 2, "tests": False, "instruction": "default"}
MAX_CODE_CHARS = 4000
_STOP = set("""a an and are as at be by for from has have in is it its of on or that the this to was were will with
which into if then else than each any all not no only one two return returns given list string int value values
function write python def should example examples number numbers""".split())


def words(text):
    return [w for w in re.findall(r"[a-z0-9_]+", (text or "").lower()) if len(w) > 1 and w not in _STOP]


def key_of(task):
    return hashlib.sha256(re.sub(r"\s+", " ", (task or "").strip().lower()).encode()).hexdigest()[:20]


def is_heldout(key, percent=HELDOUT_PERCENT):
    return int(key[:8], 16) % 100 < percent


def _identifiers(text):
    """Function names and argument names in a request or a stub: `def name(a, b)` lines and `name(...)` written
    in backticks. Names are split on underscores and case changes."""
    out = []
    for m in re.finditer(r"def\s+(\w+)\s*\(([^)]*)\)", text or ""):
        out.append(m.group(1))
        out += [a.split(":")[0].split("=")[0].strip() for a in m.group(2).split(",")]
    for m in re.finditer(r"`(\w+)\(", text or ""):
        out.append(m.group(1))
    parts = []
    for name in out:
        for p in re.sub(r"([a-z])([A-Z])", r"\1_\2", name).lower().split("_"):
            if len(p) > 1 and p not in _STOP and p not in ("self", "args", "kwargs"):
                parts.append(p)
    return parts


def features(text):
    """Bag of features for the cosine signal: words, adjacent word pairs, and signature parts (weighted twice)."""
    w = words(text)
    f = {}
    for t in w + [a + " " + b for a, b in zip(w, w[1:])]:
        f[t] = f.get(t, 0) + 1
    for p in _identifiers(text):
        f["sig:" + p] = f.get("sig:" + p, 0) + 2
    return f


INSTRUCTIONS = {
    "default": ("Solutions to similar problems, checked earlier on this computer by running tests. Use them only if "
                "they help with the request below; the request is what you must solve.\n"),
    "strict": ("Below is a solution to a possibly related problem, checked earlier on this computer. It may not "
               "apply. Use it only if the request asks for the same kind of computation; where they differ, follow "
               "the request exactly. Do not copy names or behaviour the request does not ask for.\n"),
}


def prompt_block(entries, tests=None, instruction=None):
    """The text put before the request. Same function in the app and in the measurement. Defaults: RETRIEVAL."""
    if not entries:
        return ""
    tests = RETRIEVAL["tests"] if tests is None else tests
    parts = [INSTRUCTIONS[instruction or RETRIEVAL["instruction"]]]
    for i, e in enumerate(entries, 1):
        block = (f"Similar problem {i}:\n{e['task'].strip()[:1500]}\n\nChecked solution:\n```python\n"
                 f"{e['code'].strip()[:MAX_CODE_CHARS]}\n```\n")
        if tests and e.get("tests"):
            block += f"\nTests it passed:\n```python\n{e['tests'].strip()[:1200]}\n```\n"
        parts.append(block)
    return "\n".join(parts) + "\nRequest:\n"


class Library:
    def __init__(self, path, cap=DEFAULT_CAP, heldout_percent=HELDOUT_PERCENT):
        self.path, self.cap, self.heldout_percent = path, int(cap), heldout_percent
        self._entries = None
        self._index_n, self._index_for, self._index = None, None, None

    # ------------------------------------------------------------ storage
    def entries(self):
        if self._entries is None:
            self._entries = [e for e in read_jsonl(self.path) if e.get("key") and e.get("task") and e.get("code")]
        return self._entries

    def _save(self):
        self._index_n = None  # the retrieval index is rebuilt after any change
        os.makedirs(os.path.dirname(self.path), mode=0o700, exist_ok=True)
        atomic_write_jsonl(self.path, self._entries)
        try:
            os.chmod(self.path, 0o600)
        except OSError:
            pass

    def add(self, task, code, tests, check, source="request", topic=None, private=True, now=None):
        """Stores one verified solution. Returns "added", "duplicate", "replaced" or a reason it was refused."""
        task, code = (task or "").strip(), (code or "").strip()
        if not task or not code or len(task) > 6000 or len(code) > MAX_CODE_CHARS:
            return "refused: empty or too long"
        if not tests:
            return "refused: no tests"
        now = now or time.time()
        k = key_of(task)
        es = self.entries()
        if any(e["key"] == k for e in es):
            return "duplicate"
        ws = set(words(task))
        entry = {"key": k, "task": task, "code": code, "tests": tests if isinstance(tests, str) else "\n".join(tests),
                 "check": check, "source": source, "topic": topic, "private": bool(private), "added": now,
                 "used": now, "uses": 0, "heldout": is_heldout(k, self.heldout_percent)}
        for i, e in enumerate(es):
            other = set(words(e["task"]))
            if ws and other and len(ws & other) / len(ws | other) >= 0.9:
                entry["heldout"] = e["heldout"]  # a near copy keeps its split, so it cannot leak across it
                es[i] = entry
                self._save()
                return "replaced"
        es.append(entry)
        if len(es) > self.cap:
            es.sort(key=lambda e: e.get("used", 0))
            del es[: len(es) - self.cap]
        self._save()
        return "added"

    def delete(self, key=None, everything=False):
        es = self.entries()
        n = len(es)
        self._entries = [] if everything else [e for e in es if e["key"] != key]
        self._save()
        return n - len(self._entries)

    def stats(self):
        es = self.entries()
        by = {}
        for e in es:
            by[e.get("source", "?")] = by.get(e.get("source", "?"), 0) + 1
        return {"entries": len(es), "heldout": sum(1 for e in es if e.get("heldout")), "by_source": by,
                "cap": self.cap}

    # ------------------------------------------------------------ retrieval
    def candidates(self, task, n=5):
        """The n best entries by BM25 and by cosine, each with both scores and its BM25 rank (used by search and
        by the calibration on the development split)."""
        es = [e for e in self.entries() if not e.get("heldout")]
        q = words(task)
        if not es or not q:
            return []
        own = key_of(task)
        if getattr(self, "_index_n", None) != len(es) or self._index_for is not self._entries:
            docs = [words(e["task"]) for e in es]
            df = {}
            for d in docs:
                for w in set(d):
                    df[w] = df.get(w, 0) + 1
            feats = [features(e["task"]) for e in es]
            fdf = {}
            for f in feats:
                for t in f:
                    fdf[t] = fdf.get(t, 0) + 1
            nf = len(feats)
            fidf = {t: math.log((1 + nf) / (1 + c)) + 1 for t, c in fdf.items()}
            vecs = []
            for f in feats:
                v = {t: c * fidf[t] for t, c in f.items()}
                norm = math.sqrt(sum(x * x for x in v.values())) or 1.0
                vecs.append((v, norm))
            self._index = (docs, df, sum(len(d) for d in docs) / len(docs) or 1.0, fidf, vecs)
            self._index_n, self._index_for = len(es), self._entries
        docs, df, avg, fidf, vecs = self._index
        n_docs = len(docs)
        k1, b = 1.2, 0.75
        qs = set(q)
        qf = features(task)
        qv = {t: c * fidf.get(t, math.log(1 + n_docs) + 1) for t, c in qf.items()}
        qn = math.sqrt(sum(x * x for x in qv.values())) or 1.0
        rows = []
        for e, d, (v, vn) in zip(es, docs, vecs):
            if e["key"] == own:
                continue
            s = 0.0
            tf = {}
            for w in d:
                if w in qs:
                    tf[w] = tf.get(w, 0) + 1
            for w, f in tf.items():
                idf = math.log(1 + (n_docs - df[w] + 0.5) / (df[w] + 0.5))
                s += idf * f * (k1 + 1) / (f + k1 * (1 - b + b * len(d) / avg))
            cos = sum(x * v.get(t, 0.0) for t, x in qv.items()) / (qn * vn)
            rows.append([s, cos, e])
        by_bm25 = sorted(rows, key=lambda r: -r[0])
        for rank, r in enumerate(by_bm25, 1):
            r.append(rank)
        best = {id(r[2]): r for r in by_bm25[:n]}
        for r in sorted(rows, key=lambda r: -r[1])[:n]:
            best[id(r[2])] = r
        return [dict(e, score=round(s, 2), cosine=round(c, 4), bm25_rank=rk) for s, c, e, rk in best.values()]

    def search(self, task, k=None, min_score=None, touch=True, cfg=None):
        """Entries to show for a new task under the retrieval rule (RETRIEVAL unless cfg is given), best first;
        empty when nothing passes the relevance gate."""
        c = dict(cfg or RETRIEVAL)
        if k is not None:
            c["k"] = k
        if min_score is not None:
            c["min_score"] = min_score
        out = select(self.candidates(task, n=max(5, c["k"])), c)
        if touch and out:
            now = time.time()
            keys = {e["key"] for e in out}
            for e in self._entries:
                if e["key"] in keys:
                    e["used"], e["uses"] = now, e.get("uses", 0) + 1
            self._save()
        return out

    def heldout(self):
        return [e for e in self.entries() if e.get("heldout")]


def select(cands, c):
    """Applies a retrieval rule to candidates (Library.candidates): the relevance gate, then the best k."""
    if c["signal"] == "bm25":
        ok = [e for e in cands if e["score"] >= c["min_score"]]
        ok.sort(key=lambda e: -e["score"])
    elif c["signal"] == "cosine":
        ok = [e for e in cands if e["cosine"] >= c["min_cosine"]]
        ok.sort(key=lambda e: -e["cosine"])
    else:  # both: close by cosine AND among BM25's best three
        ok = [e for e in cands if e["cosine"] >= c["min_cosine"] and e["bm25_rank"] <= 3]
        ok.sort(key=lambda e: -e["cosine"])
    return ok[: c["k"]]


def default_path(paths):
    return os.path.join(paths.root, "library", "verified.jsonl")
