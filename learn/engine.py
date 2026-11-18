"""The generation state machine.

  collect   choose this generation's exercises (user seeds, practice toward failed tasks, topics)
  practice  propose / verify / solve / accept, one exercise per work unit           (splittable)
  build     training examples + replay
  train     LoRA through the backend, checkpointed                                   (splittable)
  export    convert the adapter to the server's format
  eval      the gate suite on the current model (cached) and on the candidate       (splittable)
  gate      paired statistics, decision record
  adopt     install + history + active.json + reload the server, or record the rejection
  health    quick check of the adopted model; automatic rollback on failure
  finish    carry over what it failed, write the report, delete the work folder, apply the cap

state.json holds {generation, phase, ...}. A phase is marked done only after its output is complete on disk
(atomic files or append-only logs whose rows are keyed), and every phase can be re-entered: it skips work
already recorded. So the engine can be killed at any instruction and `run` continues where it was. Model
answers are cached per generation (model.CachedClient), so a repeated work unit gets the same answers.

Safety rules enforced here:
  - model output is only ever (a) executed inside the sandbox, (b) stored as JSON strings in data files;
    no path, command, setting or code of the engine is ever derived from it;
  - the pack (gate suite, health set, replay) is verified against its manifest hashes on every run;
  - the engine's own source hash, the suite hash, the training-data hash and the adapter hash go into
    every history entry."""
import os
import shutil
import subprocess
import time

from . import conditions as cond
from . import dataset, evaluate, experience, gate, generators, pool, presets, settings as settings_mod
from .convert import ConvertError, mlx_to_peft, peft_to_gguf
from .jsonio import Busy, FileLock, append_jsonl, atomic_write_json, atomic_write_jsonl, read_json, read_jsonl, sha256_file, sha256_text, sha256_tree
from .model import CachedClient, ModelError
from .paths import ENGINE_DIR, gen_name, gen_number
from .registry import Registry, RegistryError, device_secret
from .sandbox import Runner, SandboxUnavailable, cleanup_stale
from .serving import ServingError
from .suite import Pack, PackError
from . import verify
from .verify import is_heldout, pass_rate, practice_one, spec_key

PHASES = ["collect", "practice", "build", "train", "export", "eval", "gate", "adopt", "health", "finish"]
HANDOVER_PHASES = {"train", "export", "eval"}
FINAL_OUTCOMES = {"skipped", "train_failed", "export_failed", "unsupported"}


def engine_sha256():
    parts = []
    for root, dirs, files in os.walk(ENGINE_DIR):
        dirs[:] = sorted(d for d in dirs if d not in ("tests", "__pycache__", ".venv"))
        for f in sorted(files):
            if f.endswith(".py"):
                p = os.path.join(root, f)
                parts.append(os.path.relpath(p, ENGINE_DIR) + ":" + sha256_file(p))
    return sha256_text("\n".join(parts))


def checkpoint(name):
    """Crash injection for the restart tests: OPENCORES_LEARN_CRASH_AT=name or name@k (k-th time in this
    process). Never set in normal use."""
    trace = os.environ.get("OPENCORES_LEARN_TRACE")
    spec = os.environ.get("OPENCORES_LEARN_CRASH_AT")
    if not spec and not trace:
        return
    counts = checkpoint.counts
    counts[name] = counts.get(name, 0) + 1
    if trace:
        with open(trace, "a") as f:
            f.write(f"{name}@{counts[name]}\n")
    if not spec:
        return
    for s in spec.split(","):
        n, _, k = s.partition("@")
        if n == name and (not k or int(k) == counts[name]):
            os._exit(77)


checkpoint.counts = {}


def _log_tail(path, n=400):
    """The last lines of a child's log that say what went wrong (warnings and progress bars left out)."""
    try:
        with open(path, errors="replace") as f:
            lines = [l.rstrip() for l in f if l.strip() and "Warning" not in l and "warnings.warn" not in l
                     and "Loading weights" not in l]
    except (OSError, TypeError):
        return None
    err = [l for l in lines if "Error" in l or "error" in l]
    return (err[-1] if err else "\n".join(lines[-3:]))[-n:]


class Engine:
    def __init__(self, paths, provider=None, trainer=None, serving=None, log=None, runner=None):
        self.paths = paths
        self.settings = settings_mod.load(paths)
        self.registry = Registry(paths)
        self.log_fn = log
        from .serving import RealProvider, Serving
        self.serving = serving or Serving(paths, self.settings, self.log)
        self.provider = provider or RealProvider(self.serving)
        self._trainer = trainer
        sb = self.settings["sandbox"]
        self.runner = runner or Runner(sb["timeout_sec"], sb["memory_mb"], sb["min_level"])
        self._deadline = None
        self._last_check = 0.0
        self._stop_reason = None
        self._checks = 0
        self._ignore_idle = False

    # ---------------------------------------------------------------- helpers
    def log(self, msg):
        line = f"{time.strftime('%Y-%m-%d %H:%M:%S')} {msg}"
        try:
            os.makedirs(self.paths.root, exist_ok=True)
            with open(self.paths.log, "a") as f:
                f.write(line + "\n")
        except OSError:
            pass
        if self.log_fn:
            self.log_fn(line)

    def state(self):
        return read_json(self.paths.state) or {"phase": "idle"}

    def save_state(self, st):
        atomic_write_json(self.paths.state, st)

    def backend_name(self):
        b = self.settings["train"]["backend"]
        if b == "auto":
            from .trainers import auto_backend
            b = auto_backend()
        return b

    def trainer(self):
        if self._trainer is None:
            from . import trainers
            self._trainer = trainers.get(self.backend_name(), self.settings)
        return self._trainer

    def pack(self):
        return Pack(self.paths.pack)

    def gate_items(self, pack):
        """The items of the adoption decision: the pack's suite plus the items generated on this machine for the
        areas the manifest declares as generated (select stream; stable per device, see generators.py)."""
        key = (pack.suite_sha256, repr(pack.generated))
        if getattr(self, "_items_key", None) != key:
            items = pack.suite()
            if generators.areas_of(pack.generated):
                items = items + generators.select_items(pack.manifest, generators.gate_key(device_secret(self.paths)))
            self._items_key, self._items = key, items
        return self._items

    def heldback_items(self, pack):
        """Items never used for a decision: the pack's held-back file plus the held-back generated stream."""
        items = pack.heldback()
        if generators.areas_of(pack.generated):
            items = items + generators.heldback_items(pack.manifest, generators.gate_key(device_secret(self.paths)))
        return items

    def target_area(self, st, pack):
        """The area most of this generation's accepted practice belongs to (code practice: coding), or None
        when the setting is off or that area is not in the suite."""
        if not self.settings["gate"].get("target_area", True):
            return None
        counts = {}
        for r in read_jsonl(self.work(st, "selfgen.jsonl")):
            if r.get("ok"):
                a = r.get("area") or "coding"
                counts[a] = counts.get(a, 0) + 1
        if not counts:
            counts = {"coding": 1}
        best = max(sorted(counts), key=lambda a: counts[a])
        return best if best in pack.areas else None

    def work(self, st, *parts):
        return os.path.join(self.paths.work(st["generation"]), *parts)

    def should_stop(self):
        """Checked between work units. The first check of a run always lets one unit through, so every run
        makes progress however short its window."""
        self._checks += 1
        if self._stop_reason:
            return True
        if self._deadline is not None and time.time() >= self._deadline and self._checks > 1:
            self._stop_reason = "time limit for this run"
            return True
        now = time.time()
        if now - self._last_check >= float(os.environ.get("OPENCORES_LEARN_RECHECK_SECONDS", 30)):
            self._last_check = now
            s = settings_mod.load(self.paths)
            c = cond.check(self.paths, s, ignore_idle=self._ignore_idle)
            if not c["ok"]:
                self._stop_reason = c["reasons"][0]["text"]
                return True
        return False

    # ---------------------------------------------------------------- entry points
    def run(self, max_minutes=None, ignore_idle=False, dry_run=False):
        if dry_run:
            return self.plan(ignore_idle)
        lock = FileLock(self.paths.lock)
        try:
            lock.acquire()
        except Busy as e:
            return {"status": "busy", "pid": e.args[0] if e.args else None}
        t0 = time.time()
        self._ignore_idle = ignore_idle
        try:
            self.serving.recover()
            cleanup_stale()
            c = cond.check(self.paths, self.settings, self.registry.disk_bytes(), ignore_idle)
            if not c["ok"]:
                return {"status": "waiting", "reasons": c["reasons"], "facts": c["facts"]}
            try:
                pack = self.pack()
                pack.verify()
            except PackError as e:
                return {"status": "error", "error": f"learning pack: {e}"}
            if pack.manifest.get("placeholder") and self.backend_name() != "mock":
                return {"status": "error", "error": "the installed learning pack is a placeholder for tests; "
                        "it cannot judge a real model (install the model's own pack)"}
            try:
                self.runner.check()
            except SandboxUnavailable as e:
                return {"status": "error", "error": str(e)}
            minutes = c["facts"]["minutes_left_today"]
            if max_minutes is not None:
                minutes = min(minutes, max_minutes)
            self._deadline = t0 + minutes * 60
            st = self.state()
            if st.get("phase", "idle") == "idle":
                st = self.new_generation(st)
            self.log(f"{st['generation']}: run from phase {st['phase']}")
            try:
                return self._loop(st, pack)
            except (ServingError, ModelError) as e:
                # The model server is down, or a hand-over hook failed. The saved state is untouched (every
                # phase can be re-entered), so the next window simply tries again.
                self.log(f"{st['generation']}: stopped in phase {st['phase']}: {e}")
                return {"status": "error", "generation": st["generation"], "phase": st["phase"], "error": str(e)}
        finally:
            try:
                self.serving.resume()
            finally:
                cond.Usage(self.paths).add_seconds(time.time() - t0)
                lock.release()

    def _loop(self, st, pack):
        while st["phase"] != "idle":
            phase = st["phase"]
            if phase in HANDOVER_PHASES and st.get("preset", {}).get("stop_serving"):
                self.serving.pause(phase)
            elif phase not in HANDOVER_PHASES:
                self.serving.resume()
            t_phase = time.time()
            result = getattr(self, "_" + phase)(st, pack)
            # Wall time per phase, summed over the windows it took (the report and the history show it).
            if phase != "finish":  # finish clears the state; its timings went into the report and the history
                spent = st.setdefault("timings", {})
                spent[phase] = round(spent.get(phase, 0.0) + time.time() - t_phase, 1)
            self.log(f"{st.get('generation') or st.get('last_generation')}: phase {phase} {'paused' if result == 'yield' else 'done'} "
                     f"after {time.time() - t_phase:.0f}s")
            if result == "yield":
                self.save_state(st)
                return self.report("paused", st, self._stop_reason)
            checkpoint("ran:" + phase)
            if st.get("outcome") in FINAL_OUTCOMES and phase != "finish":
                st["phase"] = "finish"
            else:
                st["phase"] = PHASES[PHASES.index(phase) + 1] if phase != "finish" else "idle"
            self.save_state(st)
            checkpoint("phase:" + phase)
        return self.report("finished", st)

    def new_generation(self, prev):
        nums = [gen_number(e.get("generation") or "") or 0 for e in self.registry.history.entries()]
        if os.path.isdir(self.paths.p("work")):
            nums += [gen_number(g) or 0 for g in os.listdir(self.paths.p("work"))]
        nums.append(gen_number(prev.get("last_generation") or "") or 0)
        n = max(nums) + 1
        st = {"generation": gen_name(n), "number": n, "phase": "collect", "started_at": int(time.time()),
              "counters": {}, "outcome": None, "train_failures": 0}
        os.makedirs(self.paths.work(st["generation"]), exist_ok=True)
        self.save_state(st)
        return st

    # ---------------------------------------------------------------- phases
    def _collect(self, st, pack):
        s = self.settings
        user = experience.user_seeds(self.paths.app_db, s["practice"]["user_seed_days"], s["practice"]["max_user_seeds"]) \
            if s["use_my_code_runs"] else []
        failed = experience.failed_tasks(self.paths.memory)
        specs = experience.build_specs(st["number"], s["practice"]["tasks_per_generation"], user, failed)
        # Where each practice task came from: "model" when its whole lineage is model-written (a topic exercise,
        # or a step toward a task that itself came from the model), "user" otherwise (contribute.py's tiers).
        origins = experience.failed_origins(self.paths.memory)
        for sp in specs:
            if sp.get("kind") == "practice":
                sp["origin"] = origins.get(sp.get("task"), "user")
        atomic_write_jsonl(self.work(st, "specs.jsonl"), specs)
        st["counters"].update(user_seeds=len(user), failed_seeds=len(failed), exercises=len(specs))
        return "done"

    def _practice(self, st, pack):
        specs = read_jsonl(self.work(st, "specs.jsonl"))
        path = self.work(st, "selfgen.jsonl")
        done = {r["key"] for r in read_jsonl(path)}
        todo = [s for s in specs if spec_key(s) not in done]
        cfg = self.settings["practice"]
        if todo:
            with self.provider.current(self.registry.active()) as raw:
                client = CachedClient(raw, self.work(st, "calls.jsonl"))
                for spec in todo:
                    if self.should_stop():
                        return "yield"
                    if spec["kind"] == "user" and not settings_mod.load(self.paths)["use_my_code_runs"]:
                        append_jsonl(path, {"key": spec_key(spec), "ok": False, "source": "user", "reason": "opted out"})
                        continue
                    row = practice_one(client, spec, self.runner, cfg, seed=1000 * st["number"] + spec["i"])
                    if row.get("ok"):
                        row["heldout"] = is_heldout(row["id"], cfg["heldout_percent"])
                    append_jsonl(path, row)
                    checkpoint("practice:unit")
        rows = read_jsonl(path)
        st["counters"].update(practised=len(rows), accepted=sum(1 for r in rows if r.get("ok")),
                              heldout=sum(1 for r in rows if r.get("heldout")))
        return "done"

    def _build(self, st, pack):
        s = self.settings
        backend = self.backend_name()
        preset = presets.choose(backend or "none", s["model_files"].get("size_b") or pack.size_b or 4)
        st["backend"], st["preset"] = backend, preset
        if not preset.get("supported"):
            st["outcome"], st["outcome_reason"] = "unsupported", preset.get("reason")
            return "done"
        own = read_jsonl(self.work(st, "selfgen.jsonl"))
        # The verified pool: earlier generations' accepted rows (pool.py). Data only; the recipe is unchanged.
        if s["train"].get("use_pool", True):
            rows, pooled = pool.training_rows(self.paths, own, s["practice"]["heldout_percent"])
        else:
            rows, pooled = list(own), 0
        if not s["use_my_code_runs"]:
            rows = [r for r in rows if r.get("source") != "user"]
        info = dataset.build(rows, pack.replay(), st["number"], self.work(st, "data"), s["train"]["replay_ratio"],
                             preset["seq"], s["practice"]["heldout_percent"])
        info["train_sha256"] = sha256_file(self.work(st, "data", "train.jsonl"))
        info["from_user"] = sum(1 for r in rows if r.get("ok") and r.get("source") == "user")
        info["pool_rows"] = pooled
        info["this_generation_rows"] = sum(1 for r in own if r.get("ok") and not r.get("heldout"))
        st["data"] = info
        if info["own_examples"] < s["train"]["min_examples"]:
            # This generation's accepted rows go into the verified pool at finish, like every generation's.
            st["outcome"] = "skipped"
            st["outcome_reason"] = f"{info['own_examples']} verified examples, {s['train']['min_examples']} needed; kept for the next generation"
        return "done"

    def _train(self, st, pack):
        res = self.trainer().train(self.work(st, "data"), self.work(st, "train"), st["preset"], st["data"]["train"],
                                   self.should_stop, self.settings["train"]["epochs"])
        if res["status"] == "done":
            st["trained"] = {"dir": res["adapter_dir"], "format": res["format"]}
            return "done"
        if res["status"] == "stopped":
            if res.get("reason") and not self._stop_reason:
                self._stop_reason = res["reason"]
            return "yield"
        st["train_failures"] = st.get("train_failures", 0) + 1
        st["train_error"] = _log_tail(res.get("log"))
        if st["train_failures"] >= 2:
            # The work folder (and its train.log) is deleted at finish: keep the end of the log in the record.
            st["outcome"], st["outcome_reason"] = "train_failed", "training failed twice: " + (st["train_error"] or "no log")
            return "done"
        self._stop_reason = "training failed; will retry"
        return "yield"

    def _export(self, st, pack):
        cand = self.work(st, "candidate")
        if st.get("candidate") and os.path.isfile(os.path.join(cand, st["candidate"]["file"])):
            return "done"
        tmp = cand + ".tmp"
        if os.path.exists(tmp):
            shutil.rmtree(tmp)
        os.makedirs(tmp)
        src, fmt = st["trained"]["dir"], st["trained"]["format"]
        serve_with = self.settings.get("serve_with", "llama")
        conv = self.settings.get("convert") or {}
        try:
            shutil.copytree(src, os.path.join(tmp, "train-format"))
            if fmt == "mock":
                shutil.copy2(os.path.join(src, "adapter.mock.json"), os.path.join(tmp, "adapter.mock.json"))
                file, sfmt = "adapter.mock.json", "mock"
            elif fmt == "mlx-adapter" and serve_with == "mlx":
                file, sfmt = "train-format/adapters.safetensors", "mlx-adapter"
            else:
                peft_dir = src
                if fmt == "mlx-adapter":
                    peft_dir = os.path.join(tmp, "peft")
                    mlx_to_peft(src, peft_dir, strip_prefixes=tuple(conv.get("strip_prefixes") or ()))
                peft_to_gguf(conv.get("llama_cpp_dir"), conv.get("python") or "python3", peft_dir,
                             self.settings["model_files"].get("hf_config_dir") or pack.hf_config_dir,
                             os.path.join(tmp, "adapter.gguf"), base_gguf=self.settings["model_files"].get("gguf"))
                file, sfmt = "adapter.gguf", "gguf-lora"
        except (ConvertError, OSError, subprocess.SubprocessError) as e:
            st["outcome"], st["outcome_reason"] = "export_failed", str(e)[:500]
            return "done"
        if os.path.exists(cand):
            shutil.rmtree(cand)
        os.replace(tmp, cand)
        st["candidate"] = {"file": file, "format": sfmt, "sha256": sha256_file(os.path.join(cand, file))}
        return "done"

    def _eval_paths(self, st, pack):
        active = self.registry.active()
        key = sha256_text("|".join([pack.suite_sha256, active.get("sha256") or "base", str(self.settings.get("runtime_tag")),
                                    repr((self.settings.get("hooks") or {}).get("eval_server"))]))[:24]
        return active, os.path.join(self.paths.evals, f"{key}.jsonl")

    def _eval(self, st, pack):
        items = self.gate_items(pack)
        held = evaluate.heldout_items([r for r in read_jsonl(self.work(st, "selfgen.jsonl")) if r.get("ok") and r.get("heldout")])
        active, cur_path = self._eval_paths(st, pack)
        cur_own = self.work(st, "eval_current_own.jsonl")
        cand_path = self.work(st, "eval_candidate.jsonl")
        tick = lambda: checkpoint("eval:item")  # noqa: E731
        res_cur = evaluate.results(cur_path)
        if any(i["id"] not in res_cur for i in items) or any(i["id"] not in evaluate.results(cur_own) for i in held):
            with self.provider.served(active.get("format"), active.get("adapter")) as c:
                if not evaluate.run_items(c, items, cur_path, self.runner, self.should_stop, tick):
                    return "yield"
                if not evaluate.run_items(c, held, cur_own, self.runner, self.should_stop, tick):
                    return "yield"
        cand = st["candidate"]
        res_cand = evaluate.results(cand_path)
        if any(i["id"] not in res_cand for i in items + held):
            g = self.settings["gate"]
            cur_scores = evaluate.scores_by_area({**evaluate.results(cur_path), **evaluate.results(cur_own)}, items + held)
            curtailed = {}
            target = self.target_area(st, pack)

            def stop():
                # Exact early stop (gate.curtail): rejected even if every remaining answer were perfect.
                if g.get("curtail", True) and cur_scores is not None:
                    done = evaluate.results(cand_path)
                    if done and len(done) % 5 == 0 and len(done) < len(items) + len(held):
                        partial = {}
                        for it in items + held:
                            partial.setdefault(it["area"], []).append(done[it["id"]]["score"] if it["id"] in done else None)
                        better = list(pack.areas) + (["own_heldout"] if g["own_heldout_counts"] and held else [])
                        d = gate.curtail(cur_scores, partial, pack.areas, alpha_better=g["alpha_better"],
                                         alpha_worse=g["alpha_worse"], max_drop=g.get("max_drop", gate.DEFAULT_MAX_DROP),
                                         better_areas=better, target_area=target)
                        if d is not None:
                            curtailed.update(evaluated=len(done), of=len(items) + len(held))
                            return True
                return self.should_stop()

            with self.provider.served(cand["format"], self.work(st, "candidate", cand["file"])) as c:
                if not evaluate.run_items(c, gate.interleaved(items + held), cand_path, self.runner, stop, tick):
                    if not curtailed:
                        return "yield"
                    st["curtailed"] = curtailed
                    self.log(f"{st['generation']}: evaluation stopped early after {curtailed['evaluated']} of "
                             f"{curtailed['of']} items: rejected whatever the remaining answers")
        st["counters"]["eval_items"] = len(items) + len(held)
        return "done"

    def _gate(self, st, pack):
        items = self.gate_items(pack)
        held = evaluate.heldout_items([r for r in read_jsonl(self.work(st, "selfgen.jsonl")) if r.get("ok") and r.get("heldout")])
        _, cur_path = self._eval_paths(st, pack)
        cur = evaluate.scores_by_area({**evaluate.results(cur_path), **evaluate.results(self.work(st, "eval_current_own.jsonl"))}, items + held)
        res_new = evaluate.results(self.work(st, "eval_candidate.jsonl"))
        if st.get("curtailed"):
            partial = {}
            for it in items + held:
                partial.setdefault(it["area"], []).append(res_new[it["id"]]["score"] if it["id"] in res_new else None)
            new = gate.best_completion(partial)
        else:
            new = evaluate.scores_by_area(res_new, items + held)
        if cur is None or new is None:
            st["phase"] = "eval"  # results incomplete (a file was removed); evaluate again
            return "yield"
        g = self.settings["gate"]
        better = list(pack.areas) + (["own_heldout"] if g["own_heldout_counts"] and held else [])
        d = gate.decide(cur, new, pack.areas, g["alpha_better"], g["alpha_worse"], g.get("max_drop", gate.DEFAULT_MAX_DROP),
                        better_areas=better, target_area=self.target_area(st, pack))
        if st.get("curtailed"):
            c = st["curtailed"]
            d["curtailed"] = c
            d["reasons"] = [f"evaluation stopped after {c['evaluated']} of {c['of']} items: rejected even if every remaining "
                            "answer were right (the candidate scores below count those answers as right)"] + d["reasons"]
        atomic_write_json(self.work(st, "decision.json"), d)
        st["decision"] = {"adopt": d["adopt"], "reasons": d["reasons"], "better": d["better"], "worse": d["worse"],
                          "target_area": d.get("target_area")}
        return "done"

    def _record(self, st, pack):
        d = read_json(self.work(st, "decision.json")) or {}
        cand = st.get("candidate") or {}
        return {"practice": st.get("counters", {}), "data": {k: v for k, v in (st.get("data") or {}).items() if k != "kinds"},
                "kinds": (st.get("data") or {}).get("kinds"), "backend": st.get("backend"),
                "preset": {k: st.get("preset", {}).get(k) for k in ("layers", "rank", "batch", "seq", "lr", "quant")},
                "scores": {a: {"before": round(v["current"], 4), "after": round(v["candidate"], 4), "wins": v["wins"],
                               "losses": v["losses"], "p_better": round(v["p_better"], 4), "p_worse": round(v["p_worse"], 4),
                               "role": v["gate_role"], "n": v.get("n"), "status": v.get("status"),
                               "status_text": v.get("status_text"),
                               "detects_points": v.get("mde_better_points") if v.get("mde_better_points") is not None
                               else v.get("mde_worse_points"), "q": v.get("q"), "q_source": v.get("q_source")}
                           for a, v in (d.get("areas") or {}).items()},
                "decision": {"adopt": d.get("adopt"), "reasons": d.get("reasons"), "params": d.get("params"),
                             "target_area": d.get("target_area")},
                "hashes": {"adapter": cand.get("sha256"), "suite": pack.suite_sha256, "engine": engine_sha256(),
                           "train_data": (st.get("data") or {}).get("train_sha256")},
                "model": pack.manifest.get("model"), "outcome_reason": st.get("outcome_reason"),
                "timings": st.get("timings")}

    def _adopt(self, st, pack):
        rec = self._record(st, pack)
        gen = st["generation"]
        if st["decision"]["adopt"]:
            cand = st["candidate"]
            self.registry.install(gen, self.work(st, "candidate"), cand["file"], cand["format"],
                                  {"parent": self.registry.active().get("generation"), "scores": rec["scores"],
                                   "hashes": rec["hashes"]})
            checkpoint("adopt:installed")
            self.registry.adopt(gen, rec)
            checkpoint("adopt:recorded")
            st["adopted"] = True
            self.serving.reload()
            # The candidate's gate results are now the current model's: keep them as the eval cache.
            _, cur_path = self._eval_paths(st, pack)
            if not os.path.exists(cur_path):
                items = {i["id"] for i in self.gate_items(pack)}
                os.makedirs(self.paths.evals, exist_ok=True)
                atomic_write_jsonl(cur_path, [r for r in read_jsonl(self.work(st, "eval_candidate.jsonl")) if r["id"] in items])
            st["outcome"] = "adopted"
        else:
            self.registry.reject(gen, rec)
            st["adopted"] = False
            st["outcome"] = "rejected"
        return "done"

    def _health(self, st, pack):
        if not st.get("adopted") or st.get("health_done"):
            return "done"
        if self.registry.active().get("generation") != st["generation"]:
            st["health_done"] = True  # already rolled back (by an earlier attempt of this phase, or by the user)
            return "done"
        items = pack.health()
        path = self.work(st, "health.jsonl")
        ok = True
        try:
            with self.provider.current(self.registry.active()) as c:
                if not c.healthy():
                    ok = False
                elif not evaluate.run_items(c, items, path, self.runner, lambda: False):
                    ok = False
        except Exception as e:  # noqa: BLE001 - any failure to serve the new adapter counts as unhealthy
            self.log(f"health check error: {e}")
            ok = False
        res = evaluate.results(path)
        passed = sum(1 for i in items if res.get(i["id"], {}).get("score") == 1.0)
        st["health"] = {"passed": passed, "of": len(items), "needed": pack.health_min_pass}
        if not ok or passed < pack.health_min_pass:
            try:
                self.registry.rollback("previous", reason=f"health check failed ({passed}/{len(items)})", automatic=True)
            except RegistryError:
                self.registry.rollback("base", reason=f"health check failed ({passed}/{len(items)})", automatic=True)
            self.serving.reload()
            st["outcome"] = "auto_rollback"
        st["health_done"] = True
        return "done"

    def _finish(self, st, pack):
        gen = st["generation"]
        if st.get("outcome") in FINAL_OUTCOMES:
            self.registry.note(st["outcome"], gen, self._record(st, pack))
        rows = read_jsonl(self.work(st, "selfgen.jsonl"))
        if not st.get("memory_written"):
            failed_path = os.path.join(self.paths.memory, "failed.jsonl")
            old = read_jsonl(failed_path)
            seen = {r.get("task") for r in old}
            new = [{"task": r["task"], "rate": pass_rate(r), "generation": gen, "kind": r.get("kind"),
                    "source": r.get("source"), "origin": verify.origin_of(r)} for r in rows
                   if r.get("ok") and not r.get("heldout") and (pass_rate(r) or 0) <= 0.5 and r["task"] not in seen]
            atomic_write_jsonl(failed_path, (old + new)[-2000:])
            s = settings_mod.load(self.paths)
            # Every accepted, non-held-out row joins the verified pool (pool.py), whatever the outcome.
            st["pool"] = pool.add(self.paths, rows, s["practice"]["heldout_percent"], s["train"].get("pool_cap", pool.DEFAULT_CAP),
                                  gen, keep_user=s["use_my_code_runs"])
            self._to_library(rows, s)
            try:  # held-out exercises become private probe items for judging received adapters (share.py)
                from .share import keep_probe
                keep_probe(self.paths, rows)
            except Exception:  # noqa: BLE001 - shared learning must never break a generation
                pass
            try:  # contribution queue (contribute.py): does nothing unless the user switched it on
                from . import contribute
                contribute.collect(self.paths)
            except Exception:  # noqa: BLE001 - contribution must never break a generation
                pass
            st["memory_written"] = True
            self.save_state(st)
        report_path = os.path.join(self.paths.reports, f"{gen}.json")
        if not os.path.exists(report_path):  # written once, before the work folder goes
            topics = {}
            for r in rows:
                if r.get("ok") and r.get("topic"):
                    topics[r["topic"]] = topics.get(r["topic"], 0) + 1
            report = {"generation": gen, "outcome": st.get("outcome"), "outcome_reason": st.get("outcome_reason"),
                      "started_at": st.get("started_at"), "finished_at": int(time.time()), "practice": st.get("counters"),
                      "sources": {src: sum(1 for r in rows if r.get("ok") and r.get("source") == src) for src in ("user", "self")},
                      "topics": dict(sorted(topics.items(), key=lambda kv: -kv[1])[:12]),
                      "data": {k: v for k, v in (st.get("data") or {}).items() if k != "train_sha256"},
                      "decision": read_json(self.work(st, "decision.json")), "health": st.get("health"),
                      "pool": st.get("pool"),
                      "timings": st.get("timings"), "train_stats": read_json(self.work(st, "train", "stats.json"))}
            atomic_write_json(report_path, report, mode=0o644)
        checkpoint("finish:report")
        shutil.rmtree(self.paths.work(gen), ignore_errors=True)
        checkpoint("finish:cleaned")
        self.registry.enforce_cap(self.settings["keep_generations"])
        outcome = st.get("outcome")
        st.clear()
        st.update(phase="finish", last_generation=gen, last_outcome=outcome)
        return "done"

    def _to_library(self, rows, s):
        """Accepted practice joins the verified-solution library (library.py). Never breaks a generation.
        Held-out rows are left out: they measure the practice area and must not be shown to the model."""
        try:
            from .library import Library, default_path
            lib = Library(default_path(self.paths))
            for row in rows:
                if not row.get("ok") or row.get("heldout") or not row.get("solution"):
                    continue
                if row.get("source") == "user" and not s["use_my_code_runs"]:
                    continue
                lib.add(row["task"], row["solution"], row["tests"], check="practice", source="practice",
                        topic=row.get("topic"), private=(row.get("source") == "user"))
        except Exception as e:  # noqa: BLE001
            self.log(f"library: {e}")

    # ---------------------------------------------------------------- reporting
    def report(self, status, st, reason=None):
        out = {"status": status, "generation": st.get("generation") or st.get("last_generation"), "phase": st.get("phase"),
               "outcome": st.get("outcome") or st.get("last_outcome"), "counters": st.get("counters")}
        if reason:
            out["stopped_because"] = reason
        return out

    def progress(self):
        st = self.state()
        if st.get("phase", "idle") == "idle":
            return {"phase": "idle", "last_generation": st.get("last_generation"), "last_outcome": st.get("last_outcome")}
        out = {"generation": st["generation"], "phase": st["phase"], "counters": st.get("counters", {}),
               "outcome": st.get("outcome")}
        w = self.paths.work(st["generation"])
        specs = read_jsonl(os.path.join(w, "specs.jsonl"))
        rows = read_jsonl(os.path.join(w, "selfgen.jsonl"))
        out["practice"] = {"done": len(rows), "total": len(specs), "accepted": sum(1 for r in rows if r.get("ok"))}
        tp = read_json(os.path.join(w, "train", "progress.json"))
        if tp:
            out["train"] = {"done": tp.get("done", tp.get("step")), "total": tp.get("total")}
        if os.path.exists(os.path.join(w, "eval_candidate.jsonl")):
            out["eval"] = {"candidate_items": len(read_jsonl(os.path.join(w, "eval_candidate.jsonl")))}
        return out

    def plan(self, ignore_idle=False):
        """Dry run: what the next run would do, with no side effects."""
        s = self.settings
        c = cond.check(self.paths, s, self.registry.disk_bytes() if os.path.isdir(self.paths.root) else 0, ignore_idle)
        out = {"status": "dry-run", "would_run": c["ok"], "conditions": c}
        try:
            out["pack"] = self.pack().verify()
        except PackError as e:
            out["pack"] = {"error": str(e)}
            out["would_run"] = False
        try:
            out["sandbox"] = {"level": self.runner.check(), "required": self.runner.min_level}
        except SandboxUnavailable as e:
            out["sandbox"] = {"error": str(e)}
            out["would_run"] = False
        backend = self.backend_name()
        try:
            pack_size = self.pack().size_b
        except PackError:
            pack_size = None
        size = s["model_files"].get("size_b") or pack_size or 4
        preset = presets.choose(backend or "none", size)
        out["backend"] = backend
        out["preset"] = preset
        if backend not in (None, "mock"):
            try:
                ok, why = self.trainer().available()
                out["backend_available"] = {"ok": ok, "reason": why}
            except Exception as e:  # noqa: BLE001
                out["backend_available"] = {"ok": False, "reason": str(e)}
        st = self.state()
        out["next_phase"] = "collect (new generation)" if st.get("phase", "idle") == "idle" else st["phase"]
        out["user_runs"] = experience.preview(self.paths.app_db, s["practice"]["user_seed_days"],
                                              s["practice"]["max_user_seeds"]) if s["use_my_code_runs"] else "off"
        tps = float(s["model"].get("est_tokens_per_sec", 12))
        n = s["practice"]["tasks_per_generation"]
        per_task_tokens = 150 + s["practice"]["n_verify"] * 400 + s["practice"]["n_solve"] * 300
        est_examples = int(n * 0.45 * 2.6)
        train_tokens = est_examples * (1 + s["train"]["replay_ratio"]) * 450
        out["estimates"] = {
            "note": "estimates: generation speed from settings.model.est_tokens_per_sec (Core-1-mini Q4_K_M measured 8-15 tok/s on an 8 GB Mac); acceptance ~45% as in the cloud loop; training speed from the preset",
            "practice_minutes": round(n * per_task_tokens / tps / 60),
            "train_minutes": presets.estimate_minutes(preset, train_tokens) if preset.get("supported") else None,
            "gate_minutes_per_model": round(sum((out["pack"].get("areas") or {}).values() or [250]) * 220 / tps / 60),
            "stops_model_server_for_training": bool(preset.get("stop_serving")),
        }
        return out
