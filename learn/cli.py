"""python -m learn <command> [--json]

  status                     what it is doing, the active generation, conditions, limits
  on | off                   switch learning on or off (off also stops a run in progress)
  pause | resume             pause without switching off
  run [--dry-run] [--max-minutes N] [--now]
                             do one window of work (the app's scheduler calls this; --now ignores idle)
  rollback <gen-NNNN|previous|base>
  history [--verify] [--limit N]
  report <gen-NNNN>          what one generation practised and how the gate decided
  set <key> <value>          use_my_code_runs on|off, max_minutes_per_day, max_disk_mb, keep_generations, idle_minutes
  experience                 how many of the user's own code runs are usable (counts only, never text)
  pack install <dir> | pack verify | pack auto [--model <file>] | pack build ...   (see APP-INTEGRATION.md)
  setup [--dry-run]          creates the training tools' virtual environment (download; the app warns first)
  stop                       stops a run in progress (it saves its place); does not switch anything off
  forget                     deletes everything learned and recorded; keeps the pack and the tools
  suite check                checks the installed suite: references pass their tests, buggy versions fail
  health                     runs the health set on the current model now
  serve-args                 the model-server arguments for the active adapter (shell-quoted; --json for details)
  recover                    restarts the model server if a killed engine left it stopped
  heldback                   compares the current model with the shipped one on the held-back items only (never used
                             for a decision): per area the paired difference, its SE and the detection limit
  gate-simulate [--n N] [--sims S]
                             false-adoption and false-rejection rates of the gate for N items per area

Exit status: 0 done, 1 error, 2 refused or nothing to do (busy, waiting for conditions)."""
import argparse
import json
import os
import random
import shlex
import signal
import sys
import time

from . import conditions as cond
from . import admin, experience, gate, sandbox, settings as settings_mod
from .jsonio import Busy, FileLock, read_json
from .paths import Paths
from .registry import Registry, RegistryError
from .suite import Pack, PackError, install


def build_engine(paths):
    from .engine import Engine
    s = settings_mod.load(paths)
    if s["train"]["backend"] == "mock":
        from .testing import MockProvider, MockTrainer
        m = s.get("mock") or {}
        provider = MockProvider([], m.get("base_skills") or {}, m.get("solve_skill", 0.75))
        trainer = MockTrainer(m.get("candidate_skills") or {}, m.get("healthy", True), m.get("steps", 3), m.get("fail", False))
        eng = Engine(paths, provider=provider, trainer=trainer)
        try:
            pack = Pack(paths.pack)
            provider.items = pack.suite() + pack.health() + pack.heldback()
            if pack.generated:  # generated items need the device secret: only when the pack declares them
                provider.items += eng.gate_items(pack)[len(pack.suite()):] + eng.heldback_items(pack)[len(pack.heldback()):]
        except PackError:
            pass
        return eng
    return Engine(paths)


def _stop_running(paths, wait=90):
    """Asks a running engine to stop (SIGTERM: it gives the model back and saves its place). Returns a held lock."""
    lock = FileLock(paths.lock)
    deadline = time.time() + wait
    signalled = False
    while True:
        try:
            return lock.acquire()
        except Busy as e:
            pid = e.args[0] if e.args else None
            if pid and pid > 0 and not signalled:
                try:
                    os.kill(pid, signal.SIGTERM)
                except (ProcessLookupError, PermissionError):
                    pass
                signalled = True
            if time.time() > deadline:
                raise
            time.sleep(0.5)


def status(paths):
    s = settings_mod.load(paths)
    reg = Registry(paths)
    eng = build_engine(paths)
    out = {"enabled": s["enabled"], "paused": s["paused"], "use_my_code_runs": s["use_my_code_runs"],
           "share_with_hive": False, "running_pid": FileLock(paths.lock).holder(), "handover": read_json(paths.handover),
           "progress": eng.progress(), "active": reg.active()}
    gens = []
    for g in reg.stored():
        m = reg.meta(g) or {}
        gens.append({"generation": g, "created_at": m.get("created_at"), "scores": m.get("scores")})
    out["generations"] = gens
    reports = sorted(os.listdir(paths.reports)) if os.path.isdir(paths.reports) else []
    reports = [r for r in reports if r.startswith("gen-")]
    out["last_report"] = read_json(os.path.join(paths.reports, reports[-1])) if reports else None
    out["heldback"] = read_json(paths.p("heldback.json"))  # last `learn heldback` result, or null
    c = cond.check(paths, s, reg.disk_bytes() if os.path.isdir(paths.root) else 0)
    out["conditions"] = {"ok": c["ok"], "reasons": c["reasons"]}
    out["usage"] = {"minutes_today": c["facts"]["minutes_today"], "max_minutes_per_day": s["max_minutes_per_day"]}
    out["limits"] = {k: s[k] for k in ("max_minutes_per_day", "max_disk_mb", "keep_generations")}
    out["disk"] = {"used_mb": c["facts"].get("disk_used_mb", 0), "max_mb": s["max_disk_mb"], "free_mb": c["facts"]["disk_free_mb"]}
    out["sandbox"] = sandbox.describe()
    out["model"] = admin.app_model(paths)
    try:
        p = Pack(paths.pack)
        out["pack"] = {**p.verify(), "placeholder": bool(p.manifest.get("placeholder"))}
    except PackError as e:
        out["pack"] = {"error": "missing" if not os.path.exists(paths.pack) else str(e), "installed": os.path.exists(paths.pack)}
    out["backend"] = eng.backend_name()
    out["setup"] = admin.setup_state(paths, s, out["backend"])
    out["history"] = reg.history.verify() if os.path.exists(paths.history) else {"ok": True, "entries": 0, "problems": []}
    return out


def suite_check(paths):
    pack = Pack(paths.pack)
    pack.verify()
    r = sandbox.Runner(min_level="hook")
    problems, checked = [], 0
    out = {}
    if pack.generated:
        # Generated items (this machine's select and heldback streams): formats, and every instruction item must
        # have a response its checkers accept (generators.witness).
        from .generators import witness
        from .suite import validate_items
        eng = build_engine(paths)
        gen = eng.gate_items(pack)[len(pack.suite()):] + eng.heldback_items(pack)[len(pack.heldback()):]
        problems += ["generated " + p for p in validate_items(gen, pack.areas)[0]]
        for it in gen:
            if it["kind"] == "instruction" and witness(it["instructions"]) is None:
                problems.append(f"{it['id']}: no response satisfies its instructions")
        out["generated_checked"] = len(gen)
    for it in pack.suite() + pack.health() + pack.heldback():
        if it["kind"] == "code_tests" and it.get("reference"):
            checked += 1
            if not r.passes((it.get("prefix") or "") + "\n" + it["reference"], it["tests"])[0]:
                problems.append(f"{it['id']}: the reference fails its tests")
        if it["kind"] == "test_writing":
            checked += 1
            for i, b in enumerate(it["buggy"]):
                if b.strip() == it["reference"].strip():
                    problems.append(f"{it['id']}: buggy version {i + 1} equals the reference")
            for i, b in enumerate(it["buggy"]):
                if it.get("tests") and r.passes(b, it["tests"])[0]:
                    problems.append(f"{it['id']}: buggy version {i + 1} passes the hidden tests")
    return {"ok": not problems, "checked": checked, "problems": problems, **out}


def health(paths):
    from . import evaluate
    eng = build_engine(paths)
    pack = Pack(paths.pack)
    items = pack.health()
    import tempfile
    with tempfile.TemporaryDirectory() as d:
        with eng.provider.current(eng.registry.active()) as c:
            up = c.healthy()
            if up:
                evaluate.run_items(c, items, os.path.join(d, "h.jsonl"), eng.runner)
            res = evaluate.results(os.path.join(d, "h.jsonl"))
    passed = sum(1 for i in items if res.get(i["id"], {}).get("score") == 1.0)
    return {"ok": up and passed >= pack.health_min_pass, "server_up": up, "passed": passed, "of": len(items),
            "needed": pack.health_min_pass}


def heldback(paths):
    """The current model vs the shipped base on the held-back pool (pack heldback file + the generated heldback
    stream). Informational only: nothing here feeds an adoption decision. Results are cached per model in evals/,
    so a run that is interrupted resumes. The last result is kept in heldback.json (state folder; `status` shows it)."""
    from . import evaluate
    from .jsonio import atomic_write_json, sha256_text
    lock = FileLock(paths.lock)
    lock.acquire()  # Busy if the engine is working: exit status 2
    try:
        eng = build_engine(paths)
        pack = Pack(paths.pack)
        pack.verify()
        items = eng.heldback_items(pack)
        if not items:
            return {"error": "the installed pack has no held-back items"}
        active = eng.registry.active()
        if not active.get("generation"):
            return {"ok": True, "generation": None, "note": "the shipped model is in use: nothing to compare", "items": len(items)}
        tag = sha256_text("|".join([pack.suite_sha256, str(eng.settings.get("runtime_tag")),
                                    repr((eng.settings.get("hooks") or {}).get("eval_server"))]))[:16]
        os.makedirs(paths.evals, exist_ok=True)
        base_path = os.path.join(paths.evals, f"heldback-base-{tag}.jsonl")
        cur_path = os.path.join(paths.evals, f"heldback-{(active.get('sha256') or '')[:16]}-{tag}.jsonl")
        if any(i["id"] not in evaluate.results(base_path) for i in items):
            with eng.provider.served(None, None) as c:
                evaluate.run_items(c, items, base_path, eng.runner)
        if any(i["id"] not in evaluate.results(cur_path) for i in items):
            with eng.provider.served(active.get("format"), active.get("adapter")) as c:
                evaluate.run_items(c, items, cur_path, eng.runner)
        base = evaluate.scores_by_area(evaluate.results(base_path), items)
        cur = evaluate.scores_by_area(evaluate.results(cur_path), items)
        areas = {}
        for a in sorted(base):
            r = gate.paired_summary(base[a], cur[a])
            r["regression_flag"] = gate.binom_tail(r["losses"], r["wins"] + r["losses"]) < 0.2 and r["diff_points"] < 0
            areas[a] = r
        out = {"ok": True, "generation": active.get("generation"), "items": len(items), "time": int(time.time()),
               "areas": areas,
               "note": ("held-back items: never used for an adoption decision. diff = current minus shipped, in points; "
                        "detects_points = the smallest change this many items detect 80% of the time (two-sided, 0.05). "
                        "regression_flag = worse at one-sided 0.2 (the drift rule of DESIGN-V2 3.6; reported only)")}
        atomic_write_json(paths.p("heldback.json"), out, mode=0o644)
        return out
    finally:
        lock.release()


def serve_args(paths):
    from .jsonio import sha256_file
    from .serving import adapter_args
    a = Registry(paths).active()
    if not a.get("generation"):
        return {"generation": None, "args": []}
    if not a.get("adapter") or not os.path.isfile(a["adapter"]) or sha256_file(a["adapter"]) != a.get("sha256"):
        return {"generation": a.get("generation"), "args": [], "error": "adapter missing or changed; serve the shipped model"}
    from .share import is_revoked
    if is_revoked(paths, a.get("sha256")):  # the project revoked it (share.py); `share sync` rolls back
        return {"generation": a.get("generation"), "args": [], "error": "adapter revoked; serve the shipped model"}
    return {"generation": a["generation"], "format": a["format"], "args": adapter_args(a["format"], a["adapter"])}


def simulate(n, sims, seed=7):
    rng = random.Random(seed)
    areas = ["coding", "math", "instruction", "test_writing"]
    scen = {
        "equal everywhere": {a: 0.0 for a in areas},
        "+5 points on coding": {**{a: 0.0 for a in areas}, "coding": 0.05},
        "+10 points on coding": {**{a: 0.0 for a in areas}, "coding": 0.10},
        "+15 points on coding": {**{a: 0.0 for a in areas}, "coding": 0.15},
        "+20 points on coding": {**{a: 0.0 for a in areas}, "coding": 0.20},
        "-5 points on math": {**{a: 0.0 for a in areas}, "math": -0.05},
        "-10 points on math": {**{a: 0.0 for a in areas}, "math": -0.10},
        "+15 coding, -5 math": {**{a: 0.0 for a in areas}, "coding": 0.15, "math": -0.05},
        "+15 coding, -10 math": {**{a: 0.0 for a in areas}, "coding": 0.15, "math": -0.10},
        "+20 coding, -10 math": {**{a: 0.0 for a in areas}, "coding": 0.20, "math": -0.10},
    }
    return {"n_per_area": n, "sims": sims, "adoption_rate": {k: gate.simulate(rng, n, d, sims=sims) for k, d in scen.items()}}


def answer_cmd(paths, kind, raw):
    """Check before answering, for the app (lib/server/agent.ts). Input JSON: {"task", "answer", "base_url",
    "model", "repairs", "k", "program", "library": {"use": bool, "add": bool}, "message"}. The model server must
    be local (model.OpenAIClient refuses anything else). Never raises: errors come back as {"error": ...}."""
    from .answer import check_code, check_math
    from .library import Library, default_path, prompt_block
    from .model import ModelError, OpenAIClient
    from .sandbox import Runner, SandboxUnavailable
    try:
        req = json.loads(raw or "{}")
    except json.JSONDecodeError:
        return {"error": "input is not JSON"}
    if kind == "detect":
        from .answer import looks_like_math
        return {"math": looks_like_math(req.get("task") or "")}
    if kind == "budget":
        return budget_cmd(paths, req)
    lib_cfg = req.get("library") or {}
    lib = Library(default_path(paths))
    if kind == "library":
        entries = lib.search(req.get("task") or "", k=2) if lib_cfg.get("use", True) else []
        return {"entries": [{"key": e["key"], "score": e["score"], "task": e["task"][:300]} for e in entries],
                "block": prompt_block(entries)}
    s = settings_mod.load(paths)
    try:
        client = OpenAIClient(req.get("base_url") or s["model"]["base_url"], req.get("model") or s["model"]["name"],
                              timeout=300, retries=1)
        runner = Runner(s["sandbox"]["timeout_sec"], s["sandbox"]["memory_mb"], s["sandbox"]["min_level"])
        runner.check()
        if kind == "code":
            res = check_code(req.get("task") or "", req.get("answer") or "", client, runner,
                             repairs=int(req.get("repairs", 2)), max_tokens=int(req.get("max_tokens", 1500)))
            res.pop("history", None)
            if lib_cfg.get("add") and res["status"] in ("passed", "fixed") and res["tests"] > 0:
                from .answer import derive_tests
                tests = "\n".join(f"assert {c} == {e}" if k == "eq" else c for k, c, e in derive_tests(req["task"], res["code"]))
                res["library"] = lib.add(req["task"], res["code"], tests, check="request_examples", source="request")
            return res
        from .answer import looks_like_math
        if not req.get("force") and not looks_like_math(req.get("task") or ""):
            return {"status": "not_math"}
        res = check_math(req.get("task") or "", req.get("answer") or "", client, runner,
                         sample_prompt=req.get("message"), k=int(req.get("k", 5)), program=bool(req.get("program", True)),
                         max_tokens=int(req.get("max_tokens", 1024)))
        return res
    except (ModelError, SandboxUnavailable, OSError) as e:
        return {"error": str(e)[:300], "status": "not_checked"}


def budget_cmd(paths, req):
    """The maths reasoning setting (lib/server/agent.ts): plan-first + a fixed thinking budget + landing, from
    reasoning_budget.py. Input: {"messages", "mode": "extended"|"long"|"fast", "ctx", "base_url", "model", "save"}.
    The context is the running server's (/props), else "ctx". "long" keeps the conversation and, when the context
    has no room for 16,384 tokens, uses what fits (never less than 8,192: then old messages are left out, as for the
    other modes). When the answer was landed and "save" names a file, the prompt and the reasoning so far are kept
    there (0600) for "Keep thinking": {"continue": <that file>, "extend_to": N} continues the same reasoning to N.
    Output: the module's Result plus mode, budget, capped, prompt_tokens, dropped, ctx, and when landed "next" (the
    budget "Keep thinking" would offer, or null) and "can_continue" (it fits in this context)."""
    from . import reasoning_budget as rb
    from .model import ModelError
    s = settings_mod.load(paths)
    try:
        # 8,192 tokens at 2-4 tokens/s on a slow CPU take over an hour; the app's own limit is 3 hours.
        client = rb.RawClient(req.get("base_url") or s["model"]["base_url"], req.get("model") or s["model"]["name"],
                              timeout=3 * 3600, stream=True)
        ctx = client.n_ctx() or int(req.get("ctx") or 16384)
        if req.get("continue"):
            return _budget_continue(rb, client, ctx, req)
        mode = req.get("mode") if req.get("mode") in rb.MODES else "extended"
        msgs = [{"role": m.get("role"), "content": str(m.get("content") or "")} for m in req.get("messages") or []
                if m.get("role") in ("system", "user", "assistant")]
        if not msgs or msgs[-1]["role"] != "user":
            return {"error": "the last message must be the user's", "status": "not_run"}
        want = rb.MODES[mode]
        msgs, first, n, dropped = rb.fit_context(rb.with_plan_first(msgs), client.count, ctx,
                                                 min(want, rb.MODES["extended"]) if mode == "long" else want)
        if mode == "long":
            first = max(first, min(want, ctx - n - rb.DEFAULT_LAND_TOKENS - rb.LAND_RESERVE))
        r = rb.answer_with_budget(client, msgs, first=first, extend_to=first)
    except (ValueError, OSError, KeyError, ModelError) as e:
        return {"error": str(e)[:300], "status": "not_run"}
    out = {**r.to_dict(), "status": "ok", "mode": mode, "budget": first, "capped": first < want, "prompt_tokens": n,
           "dropped": dropped, "ctx": ctx}
    return {**out, **_budget_next(rb, paths, req, r, msgs, mode, n, ctx)}


def _budget_next(rb, paths, req, r, msgs, mode, n, ctx):
    """After a landed answer: what "Keep thinking" can offer, and the saved state it needs."""
    nxt = rb.NEXT.get(mode)
    if not (r.landed and r.raw and nxt):
        _forget(req.get("save"))
        return {"next": None, "can_continue": False}
    room = ctx - n - rb.DEFAULT_LAND_TOKENS - rb.LAND_RESERVE
    offer = min(nxt, room)
    if req.get("save"):
        path = req["save"]
        os.makedirs(os.path.dirname(path), exist_ok=True)
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w") as f:
            json.dump({"messages": msgs, "text": r.raw, "used": r.reasoning_tokens, "mode": mode, "next": nxt}, f)
    # Worth offering only when it adds at least 1,024 tokens of thinking.
    return {"next": nxt, "next_fits": offer, "can_continue": offer >= r.reasoning_tokens + 1024}


def _forget(path):
    if path:
        try:
            os.remove(path)
        except OSError:
            pass


def _budget_continue(rb, client, ctx, req):
    try:
        with open(req["continue"]) as f:
            st = json.load(f)
    except (OSError, ValueError):
        return {"status": "not_run", "error": "nothing to continue"}
    n = client.count(rb.render_chat(st["messages"], think=True))
    target = int(req.get("extend_to") or st["next"])
    room = ctx - n - rb.DEFAULT_LAND_TOKENS - rb.LAND_RESERVE
    extend_to = min(target, room)
    if extend_to < st["used"] + 1024:
        return {"status": "no_room", "need": n + target + rb.DEFAULT_LAND_TOKENS + rb.LAND_RESERVE, "ctx": ctx}
    r = rb.continue_budget(client, st["messages"], st["text"], st["used"], extend_to)
    mode = "long" if st["next"] >= rb.MODES["long"] else "extended"
    out = {**r.to_dict(), "status": "ok", "mode": mode, "budget": extend_to, "capped": extend_to < target,
           "prompt_tokens": n, "dropped": 0, "ctx": ctx, "continued": True}
    return {**out, **_budget_next(rb, None, {"save": req["continue"]}, r, st["messages"], mode, n, ctx)}


def _print(obj, as_json):
    if as_json:
        print(json.dumps(obj, ensure_ascii=False, indent=None if as_json == "compact" else 1, default=str))
    else:
        print(_human(obj))


def _human(obj, indent=0):
    pad = "  " * indent
    if isinstance(obj, dict):
        lines = []
        for k, v in obj.items():
            if isinstance(v, (dict, list)) and v:
                lines.append(f"{pad}{k}:")
                lines.append(_human(v, indent + 1))
            else:
                lines.append(f"{pad}{k}: {v}")
        return "\n".join(lines)
    if isinstance(obj, list):
        return "\n".join(_human(x, indent) if isinstance(x, (dict, list)) else f"{pad}- {x}" for x in obj)
    return f"{pad}{obj}"


def main(argv=None):
    ap = argparse.ArgumentParser(prog="python -m learn", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--json", action="store_true", help="machine-readable output")
    ap.add_argument("--home", help="state folder (default $OPENCORES_HOME/learn)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("status")
    sub.add_parser("on")
    sub.add_parser("off")
    sub.add_parser("pause")
    sub.add_parser("resume")
    r = sub.add_parser("run")
    r.add_argument("--dry-run", action="store_true")
    r.add_argument("--max-minutes", type=float)
    r.add_argument("--now", action="store_true", help="do not wait for the machine to be idle (power rules still apply)")
    rb = sub.add_parser("rollback")
    rb.add_argument("target")
    h = sub.add_parser("history")
    h.add_argument("--verify", action="store_true")
    h.add_argument("--limit", type=int, default=50)
    rp = sub.add_parser("report")
    rp.add_argument("generation")
    st = sub.add_parser("set")
    st.add_argument("key")
    st.add_argument("value")
    sub.add_parser("experience")
    pk = sub.add_parser("pack")
    pk.add_argument("action", choices=["install", "verify", "auto", "build"])
    pk.add_argument("dir", nargs="?", help="install: the pack folder; build: the output folder")
    pk.add_argument("--model", help="auto: the model file (default: modelPath in config.json); build: the model name")
    pk.add_argument("--size-b", type=float, help="build: parameters in billions")
    pk.add_argument("--suite", help="build: suite.jsonl")
    pk.add_argument("--health", help="build: health.jsonl")
    pk.add_argument("--replay", help="build: replay.jsonl")
    pk.add_argument("--hf-config", help="build: folder with the base model's config.json and tokenizer files")
    pk.add_argument("--min-per-area", type=int, default=40, help="build: fewest items allowed in an area")
    pk.add_argument("--provisional", action="store_true", help="build: label the pack as provisional")
    pk.add_argument("--heldback", help="build: held-back items (never used for a decision; `learn heldback`)")
    pk.add_argument("--generated", help="build: the manifest's generated section, as JSON or a JSON file (see suite.py)")
    su = sub.add_parser("setup")
    su.add_argument("--dry-run", action="store_true")
    sub.add_parser("stop")
    sub.add_parser("forget")
    sc = sub.add_parser("suite")
    sc.add_argument("action", choices=["check"])
    sub.add_parser("health")
    sub.add_parser("serve-args")
    sub.add_parser("recover")
    sub.add_parser("heldback")
    an = sub.add_parser("answer", help="check before answering (reads one JSON object from stdin)")
    an.add_argument("kind", choices=["code", "math", "library", "detect", "budget"])
    lb = sub.add_parser("library", help="the verified-solution library on this computer")
    lb.add_argument("action", choices=["stats", "list", "delete", "clear"])
    lb.add_argument("key", nargs="?")
    gs = sub.add_parser("gate-simulate")
    gs.add_argument("--n", type=int, default=60)
    gs.add_argument("--sims", type=int, default=2000)
    a = ap.parse_args(argv)
    paths = Paths(a.home)
    as_json = "compact" if a.json else False

    def done(obj, code=0):
        _print(obj, as_json)
        return code

    try:
        if a.cmd == "status":
            return done(status(paths))
        if a.cmd in ("on", "off", "pause", "resume"):
            key, val = ("enabled", a.cmd == "on") if a.cmd in ("on", "off") else ("paused", a.cmd == "pause")
            settings_mod.set_flag(paths, key, val)
            if a.cmd in ("off", "pause"):
                pid = FileLock(paths.lock).holder()
                if pid and pid > 0:
                    try:
                        os.kill(pid, signal.SIGTERM)  # the run saves its place and gives the model back
                    except (ProcessLookupError, PermissionError):
                        pass
            return done({"ok": True, key: val})
        if a.cmd == "run":
            # A polite kill (SIGTERM from the app, `learn pause`, logout) unwinds through the engine's
            # finally blocks: the model server is started again and the place is saved.
            signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
            res = build_engine(paths).run(a.max_minutes, a.now, a.dry_run)
            return done(res, 0 if res["status"] in ("finished", "paused", "dry-run") else 1 if res["status"] == "error" else 2)
        if a.cmd == "rollback":
            lock = _stop_running(paths)
            try:
                eng = build_engine(paths)
                data = eng.registry.rollback(a.target, reason="user")
                eng.serving.reload()
            finally:
                lock.release()
            return done({"ok": True, "active": data})
        if a.cmd == "history":
            reg = Registry(paths)
            out = {"entries": reg.history.entries()[-a.limit:]}
            if a.verify:
                out["verify"] = reg.history.verify()
            return done(out, 0 if not a.verify or out["verify"]["ok"] else 1)
        if a.cmd == "report":
            rep = read_json(os.path.join(paths.reports, f"{a.generation}.json"))
            return done(rep or {"error": "no such report"}, 0 if rep else 1)
        if a.cmd == "set":
            val = settings_mod.set_value(paths, a.key, a.value)
            return done({"ok": True, a.key: val})
        if a.cmd == "experience":
            s = settings_mod.load(paths)
            if not s["use_my_code_runs"]:
                return done({"use_my_code_runs": False})
            return done({"use_my_code_runs": True, **experience.preview(paths.app_db, s["practice"]["user_seed_days"],
                                                                        s["practice"]["max_user_seeds"])})
        if a.cmd == "pack":
            if a.action == "auto":
                return done(admin.pack_auto(paths, a.model))
            if a.action == "build":
                if not (a.dir and a.model and a.size_b and a.suite):
                    return done({"error": "pack build needs <out dir>, --model, --size-b and --suite"}, 1)
                gen = None
                if a.generated:
                    gen = read_json(a.generated) if os.path.isfile(a.generated) else json.loads(a.generated)
                res = admin.pack_build(a.model, a.size_b, a.suite, a.health, a.replay, a.dir, a.hf_config,
                                       min_per_area=a.min_per_area, provisional=a.provisional, generated=gen,
                                       heldback=a.heldback)
                return done({"ok": True, **res})
            if a.action == "install":
                if not a.dir:
                    return done({"error": "pack install needs a folder"}, 1)
                return done({"ok": True, **install(a.dir, paths.pack)})
            return done({"ok": True, **Pack(paths.pack).verify()})
        if a.cmd == "suite":
            res = suite_check(paths)
            return done(res, 0 if res["ok"] else 1)
        if a.cmd == "health":
            res = health(paths)
            return done(res, 0 if res["ok"] else 1)
        if a.cmd == "serve-args":
            res = serve_args(paths)
            if not a.json:  # for bin/opencores: the flags, shell-quoted, or nothing
                print(shlex.join(res["args"]))
                return 0
            return done(res)
        if a.cmd == "setup":
            s = settings_mod.load(paths)
            backend = build_engine(paths).backend_name()
            if not a.dry_run and FileLock(paths.lock).holder():
                return done({"error": "the engine is busy"}, 2)
            return done(admin.setup(paths, s, backend, dry_run=a.dry_run))
        if a.cmd == "stop":
            # Waits until the run has saved its place and given the model back (up to two minutes), so that
            # `opencores stop` stops the model server after the engine, not before it restarts it.
            stopped = admin.stop_running(FileLock(paths.lock).holder())
            t0 = time.time()
            while stopped and FileLock(paths.lock).holder() and time.time() - t0 < 120:
                time.sleep(0.5)
            return done({"stopped": stopped, "seconds": round(time.time() - t0, 1),
                         "still_running": bool(FileLock(paths.lock).holder())})
        if a.cmd == "forget":
            lock = _stop_running(paths)
            try:
                res = admin.forget(paths, build_engine(paths).serving)
            finally:
                lock.release()
            return done(res)
        if a.cmd == "recover":
            return done({"restarted": build_engine(paths).serving.recover()})
        if a.cmd == "heldback":
            res = heldback(paths)
            return done(res, 0 if res.get("ok") else 1)
        if a.cmd == "answer":
            return done(answer_cmd(paths, a.kind, sys.stdin.read()))
        if a.cmd == "library":
            from .library import Library, default_path
            lib = Library(default_path(paths))
            if a.action == "stats":
                return done(lib.stats())
            if a.action == "list":
                return done({"entries": [{k: e.get(k) for k in ("key", "task", "code", "check", "source", "added", "uses",
                                                                   "heldout")} for e in lib.entries()][-500:]})
            if a.action == "delete":
                return done({"ok": True, "removed": lib.delete(a.key)})
            return done({"ok": True, "removed": lib.delete(everything=True)})
        if a.cmd == "gate-simulate":
            return done(simulate(a.n, a.sims))
    except (PackError, RegistryError, ValueError) as e:
        return done({"error": str(e)}, 1)
    except Busy as e:
        return done({"error": "the engine is busy", "pid": e.args[0] if e.args else None}, 2)
    return 1
