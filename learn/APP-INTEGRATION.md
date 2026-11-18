# Learning: integration with the app

Status: implemented in phase 2a (sections 2-5 and 7 below are wired in the app; real training runs
are phase 2b). Where the app does it: `lib/server/learn.ts` (bridge, schedule), `app/api/learn/*`
(routes), `app/learn/page.tsx` (page), `components/learn-ask.tsx` (first-start question),
`components/chat-view.tsx` (hand-over notice), `app/settings/page.tsx` (limits), `scripts/learn.mjs`
(`opencores learn ...`), `bin/opencores` (`model stop|start|reload`, adapter in `start_model`).

App routes (all behind the lock and the local-origin check):
- `GET /api/learn` -> `{available, asked, ...status, experience}`; `available: false, reason: "python"` without python3.
- `POST /api/learn {action}`: `on` (also starts `setup` in the background when the tools are missing),
  `off`, `pause`, `resume`, `stop`, `run` (detached `run --now`; 409 in low power mode), `setup`,
  `dry-run`, `rollback` with `target` (`gen-NNNN|previous|base`).
- `GET /api/learn/history`, `GET /api/learn/report/<gen>`, `PATCH /api/learn/settings`
  (`use_my_code_runs`, `max_minutes_per_day`, `max_disk_mb`, `keep_generations`), `POST /api/learn/ask {answer}`.
- `GET /api/power` carries `learning: {since, reason} | null` (the hand-over), read from the file, no Python.
- `GET /api/state` carries `learnAsked`. "Delete all data" runs `forget`.

The engine is a command-line program in this folder. The app never imports it: it runs
`python3 -m learn --json <command>` with the app folder as working directory and reads one JSON object per call
from stdout. All state is in `$OPENCORES_HOME/learn/` (default `~/.opencores/learn/`). Requires Python 3.10+
(standard library only); the training backend lives in its own virtual environment (section 6).

Exit status: `0` done, `1` error (`{"error": "..."}`), `2` refused or nothing to do (`busy`, `waiting`).

## 1. Commands and their JSON

### `status`
```json
{
  "enabled": true, "paused": false, "use_my_code_runs": true, "share_with_hive": false,
  "running_pid": 51234,                      // engine process working now, or null
  "handover": {"pid": 51234, "since": 1763200000, "reason": "train"},   // model server stopped for learning, or null
  "progress": {                              // the generation in progress, or {"phase": "idle", "last_generation", "last_outcome"}
    "generation": "gen-0004", "phase": "practice",
    "practice": {"done": 37, "total": 120, "accepted": 15},
    "train": {"done": 40, "total": 140},     // present once training started
    "eval": {"candidate_items": 112},        // present during evaluation
    "counters": {"user_seeds": 9, "failed_seeds": 31, "exercises": 120}
  },
  "active": {"generation": "gen-0002", "adapter": "/.../adapters/gen-0002/adapter.gguf", "sha256": "...",
             "format": "gguf-lora", "updated_at": 1763100000},   // generation null = the shipped model
  "generations": [{"generation": "gen-0001", "created_at": 1763000000,
                   "scores": {"coding": {"before": 0.61, "after": 0.74, "wins": 9, "losses": 1, "p_better": 0.01,
                                         "p_worse": 0.99, "role": "required"}, "...": {}}}],
  "last_report": { /* see `report` */ },
  "conditions": {"ok": false, "reasons": [{"code": "on_battery", "text": "running on battery"}]},
  "usage": {"minutes_today": 42.5, "max_minutes_per_day": 180},
  "disk": {"used_mb": 812, "max_mb": 6144, "free_mb": 51200},
  "sandbox": {"level": "os", "tool": "sandbox-exec", "description": "..."},
  "pack": {"model": "Core-1-mini", "areas": {"coding": 300, "math": 400, "...": 150}, "suite_items": 450, "health_items": 8,
           "replay_rows": 4000, "suite_sha256": "...",
           "generated": {"math": 400, "instruction": 400},   // present when the pack generates items on the machine;
           "heldback_items": 795},                           // areas then count suite + generated items
                                                             // or {"error": "..."}
  "heldback": { /* last `heldback` result, or null */ },
  "history": {"ok": true, "entries": 7, "problems": []}
}
```
Condition codes: `off`, `paused`, `low_power`, `on_battery`, `busy_input`, `busy_chat`, `busy_load`, `budget`,
`disk`, `disk_free`.

### `on` / `off` / `pause` / `resume`
`{"ok": true, "enabled": true}` or `{"ok": true, "paused": true}`. `off` and `pause` also stop a run in
progress at once (SIGTERM to the engine: it saves its place and starts the model server again).

### `run [--max-minutes N] [--now] [--dry-run]`
One window of work. The scheduler calls it without flags; the page's "Learn now" button uses `--now`
(ignores only the idle rules; power, low power, budget still apply).
```json
{"status": "finished", "generation": "gen-0004", "phase": "idle", "outcome": "rejected"}
{"status": "paused", "generation": "gen-0004", "phase": "practice", "stopped_because": "the computer is in use"}
{"status": "waiting", "reasons": [{"code": "budget", "text": "today's learning time is used up"}], "facts": {}}
{"status": "busy", "pid": 51234}
{"status": "error", "error": "learning pack: pack file changed since it was installed: suite.jsonl"}
```
Outcomes: `adopted`, `rejected`, `auto_rollback`, `skipped` (not enough verified practice; carried over),
`train_failed`, `export_failed`, `unsupported` (machine too small for this model).
`--dry-run` returns `{"status": "dry-run", "would_run", "conditions", "pack", "sandbox", "backend", "preset",
"next_phase", "user_runs", "estimates": {"practice_minutes", "train_minutes", "gate_minutes_per_model",
"stops_model_server_for_training", "note"}}` and changes nothing.

### `rollback <gen-NNNN|previous|base>`
Stops a running engine first, then `{"ok": true, "active": {...}}`; the model server is reloaded through the
hooks. Errors: `{"error": "gen-0003 is not stored or was never adopted"}`.

### `history [--verify] [--limit N]`
`{"entries": [...], "verify": {"ok": true, "entries": 7, "problems": []}}`. An entry:
```json
{"seq": 5, "time": 1763200000, "kind": "adopt", "generation": "gen-0004", "from_generation": "gen-0002",
 "practice": {"exercises": 120, "practised": 120, "accepted": 54, "heldout": 5, "user_seeds": 9, "failed_seeds": 31},
 "data": {"tasks": 49, "own_examples": 131, "replay_examples": 131, "train": 250, "valid": 12, "from_user": 4,
          "pool_rows": 212, "this_generation_rows": 49},     // pool_rows: earlier generations' verified rows trained on
 "kinds": {"solve_own": 30, "verifier": 49, "repair": 21, "complete": 12, "predict": 19},
 "scores": {"coding": {"before": 0.61, "after": 0.74, "wins": 9, "losses": 1, "p_better": 0.0107, "p_worse": 0.999, "role": "required",
                       "n": 300, "status": "better", "status_text": "better", "detects_points": 4.1, "q": 0.08, "q_source": "observed"},
            "math": {"before": 0.71, "after": 0.71, "wins": 3, "losses": 3, "...": "...", "n": 400, "status": "no_detectable_change",
                     "status_text": "no regression this check can detect (it can detect drops of about 2.4 points or more)",
                     "detects_points": 2.4, "q": 0.08, "q_source": "assumed (only 6 changed items; at least 10 needed to estimate it)"}},
 "decision": {"adopt": true, "reasons": ["better on coding; not worse on any area"], "target_area": "coding",
              "params": {"mode": "target", "target_area": "coding", "alpha_better": 0.05, "...": "..."}},
 "hashes": {"adapter": "...", "suite": "...", "engine": "...", "train_data": "..."},
 "prev": "...", "hash": "...", "hmac": "..."}
```
Kinds: `adopt`, `reject`, `rollback`, `auto_rollback`, `skipped`, `train_failed`, `export_failed`, `unsupported`.

Per-area `status` (DESIGN-V2 change #2): `better`, `worse`, `too_few_changes` ("not enough changed items to
decide (4 < 5)": with so few changed answers no result could count as better), `no_detectable_change` ("no
change this check can detect (it can detect changes of about 4.1 points or more)"; for areas that are only
checked for regressions: "drops of about N points"), `informational`. `detects_points` is that detection
limit (80% power) in points; show it as "this check can detect a change of N points or more". `q` is the share
of items whose result changed; with fewer than 10 changed items 0.08 is assumed and `q_source` says so.
With `gate.target_area` on (default) a generation is judged "better" only on the area it practised
(`decision.target_area`, coding for code practice); the other areas are regression checks only.

### `report <gen-NNNN>`
What a generation practised: `{"generation", "outcome", "outcome_reason", "started_at", "finished_at",
"practice": {...}, "sources": {"user": 4, "self": 50}, "topics": {"interval merging and scheduling": 3, ...},
"data": {...}, "decision": {per-area table, reasons, parameters, "target_area", "detection": {"coding": {"status",
"text", "detects_points", "q", "q_source", "changed", "n"}, ...}}, "health": {"passed": 6, "of": 6, "needed": 5},
"pool": {"added": 31, "rows": 243}}` (`pool`: rows added to the verified pool by this generation, and its size).

### `heldback`
Compares the model in use with the shipped model on the held-back items only (the pack's `heldback.jsonl` and
the generated held-back stream). Never used for an adoption decision; run it on request (it evaluates both
models, so it takes as long as one gate evaluation per model; results are cached and an interrupted run
resumes). Exit 2 while the engine is working.
```json
{"ok": true, "generation": "gen-0004", "items": 795, "time": 1763300000,
 "areas": {"coding": {"n": 75, "base": 0.52, "current": 0.56, "diff_points": 4.0, "se_points": 2.6,
                      "ci95_points": [-1.1, 9.1], "wins": 9, "losses": 6, "p_two_sided": 0.61,
                      "detects_points": 9.3, "q": 0.2, "q_source": "observed", "regression_flag": false}},
 "note": "..."}
```
With the shipped model in use: `{"ok": true, "generation": null, "note": "the shipped model is in use: nothing to
compare"}`. The last result is also in `status.heldback`.

### `set <key> <value>`
`use_my_code_runs on|off`, `max_minutes_per_day 0..1440`, `max_disk_mb 512..`, `keep_generations 1..50`,
`idle_minutes 1..1440`. Returns `{"ok": true, "<key>": <value>}` or `{"error": "..."}`.
`share_with_hive` is refused in this version.

### `experience`
`{"use_my_code_runs": true, "available": 12, "fixed": 3, "failed": 2, "ok": 7, "days": 90}`: counts only,
never text.

### `answer code|math|library` (answer-time checks; JSON on stdin)
Called by `lib/server/agent.ts` through `learnWithInput` (`lib/server/learn.ts`) when the switches in
`config.json` `checks` are on (defaults: code on, maths off, library off; `learn/RSI-RESULTS.md`).
- `answer code` `{"task", "answer", "base_url", "model", "repairs": 2, "library": {"add": bool}}` ->
  `{"status": "passed|fixed|failed|loaded|not_checked", "answer", "code", "tests", "attempts", "repairs",
  "note", "extra_tokens", "seconds", "model_calls", "library"?}`. Tests come only from the request's examples.
- `answer math` `{"task", "answer", "message", "base_url", "model", "k": 5, "program": true}` ->
  `{"status": "not_math"}` when `looks_like_math(task)` is false, else `{"status": "agreed|unsure|changed|no_answer",
  "answer", "value", "changed", "votes", ...}`.
- `answer library` `{"task"}` -> `{"entries": [{"key", "score", "task"}], "block"}` (the prompt prefix).
- `answer detect` `{"task"}` -> `{"math": bool}` (`looks_like_math`, the same rule as `answer math`).
- `answer budget` `{"messages", "mode": "extended|fast", "ctx": 16384, "base_url", "model"}` -> the maths
  reasoning setting (`config.json` `mathsReasoning`, default extended; `docs/MATHS-REASONING.md`): plan-first
  system message, fixed thinking budget 8,192 / 4,096 tokens, landing at the budget (`reasoning_budget.py`), over
  the model server's raw `/v1/completions` and `/tokenize`. Returns `{"status": "ok", "answer", "reasoning",
  "tokens", "landed", "budget", "prompt_tokens", "dropped", "steps", "seconds"}` or `{"status": "not_run", "error"}`.
The model server must be on 127.0.0.1 (`model.OpenAIClient` refuses anything else); errors come back as
`{"error"}` and the app then shows the answer unchecked.

### `library stats|list|delete <key>|clear`
The verified-solution library (`$OPENCORES_HOME/learn/library/verified.jsonl`, 0600). App route:
`GET/PATCH/DELETE /api/learn/checks` (switches and the library), page section `components/learn-checks.tsx`.

### Others
`stop` (`{"stopped": bool, "seconds", "still_running"}`: a run in progress saves its place and stops, and the
command waits up to two minutes for it so that a following model-server stop cannot race the engine's restart
of the server; nothing is switched off),
`forget` (`{"ok", "removed", "was_active"}`: deletes versions, history and its key, reports, caches,
settings; keeps the pack and the tools; the model server reloads the original model), `setup [--dry-run]`
(creates `learn/venv` and installs the backend's requirements; progress in `setup.json`), `pack auto`
(installs `learn/pack/<model>/` for the configured model, or reports `{"installed": false, "model"}`),
`pack build` (see `pack/README.md`), `serve-args` (section 3), `recover` (`{"restarted": true|false}`), `health`
(`{"ok", "server_up", "passed", "of", "needed"}`), `pack install <dir>`, `pack verify`, `suite check`,
`gate-simulate --n 60`.

## 2. Command line for users (`bin/opencores`)

```
opencores learn status          -> python3 -m learn status        (human-readable)
opencores learn on | off        -> python3 -m learn on | off
opencores learn run             -> python3 -m learn run --now
opencores learn rollback [gen]  -> python3 -m learn rollback <gen|previous>   (default: previous)
opencores learn history         -> python3 -m learn history
```
plus, optionally, `pause`, `resume`, `report <gen>`, `set <key> <value>`. Run them as `(cd "$ROOT" &&
OPENCORES_HOME="$OC_HOME" python3 -m learn ...)`.

## 3. Changes in `bin/opencores`

1. **Start command** (`start_model`): append the active adapter's flags.
   ```sh
   lora_args="$(cd "$ROOT" && OPENCORES_HOME="$OC_HOME" python3 -m learn serve-args 2>/dev/null || true)"
   # shellcheck disable=SC2086
   nohup "$llama" -m "$model" ... ${lora_args} ${OPENCORES_LLAMA_ARGS:-} >"$MODEL_LOG" 2>&1 &
   ```
   `serve-args` prints `--lora '<path>'` (shell-quoted) or nothing; it re-checks the adapter's hash and prints
   nothing (the shipped model) if the file is missing or changed. With paths containing spaces, use the `--json`
   form and build the argument array in node.
2. **Model hooks** for the hand-over: `opencores model stop`, `opencores model start`, `opencores model reload`
   (stop + start), reusing `stop_one "$MODEL_PID"` and `start_model`. The engine uses them by default
   (`settings._app_defaults`: `bin/opencores` next to `learn/`, the GGUF from `modelPath`, `llama-server`
   from PATH or `$OPENCORES_HOME/bin`); settings.json can override them, for example:
   ```json
   "hooks": {"stop_serving": ["<ROOT>/bin/opencores", "model", "stop"],
             "start_serving": ["<ROOT>/bin/opencores", "model", "start"],
             "reload_serving": ["<ROOT>/bin/opencores", "model", "reload"],
             "eval_server": ["<llama-server>", "-m", "{model}", "--host", "127.0.0.1", "--port", "{port}",
                             "--jinja", "-c", "4096", "--alias", "core", "{adapter_args}"],
             "eval_port": null, "ready_timeout": 180},   // null: a free port (8793 is the hive's)
   "model_files": {"gguf": "<path>.gguf", "mlx_dir": "<path>", "hf_config_dir": "<pack>/hf-config", "size_b": 4},
   "runtime_tag": "<llama-server --version>"
   ```
3. **Recover** on `opencores start` and when the app boots: `python3 -m learn recover`. If a killed engine
   left the model stopped, this starts it.
4. **Install** the learning pack shipped with the model: `python3 -m learn pack install <model>/learn-pack`.

## 4. Scheduling (app server)

Every 10 minutes (the existing scheduler in `lib/server/scheduler.ts`, or a timer next to it): if learning is
on, not paused, not in low power mode and no `running_pid`, spawn `python3 -m learn --json run` detached, with
`OPENCORES_HOME` set, and record the result for the page. The engine checks every condition itself and holds a
lock, so a spare spawn is harmless (`busy` or `waiting`). On app shutdown send SIGTERM to `running_pid`.

While `handover` is set, chat requests would fail because the model server is stopped. The composer shows a
notice instead: "The model is paused while it learns (until about HH:MM). [Use it now]". "Use it now" runs
`learn pause` (the engine stops within seconds and restarts the model), then `learn resume` after an hour of
inactivity, or let the user resume from the page.

## 5. The Learning page

**Header**: one line of state and the on/off switch.
- "Learning is off." / "Waiting: <first condition text>." / "Practising: 37 of 120 exercises, 15 verified." /
  "Training a new version (40 of 140 steps). The model is paused." / "Testing the new version (112 of 245)." /
  "Last result: kept the current version (no area improved enough)." From `status.progress`,
  `status.conditions`, `status.handover`, `status.last_report`.
- Buttons: "Learn now" (`run --now`), "Pause"/"Resume".

**Model in use**: "Shipped model" or "Version gen-0002, adopted 14 Nov". A table, one row per area (coding,
maths, following instructions, writing tests): score before and after the last adopted generation, with the
change in points. From `status.generations[-1].scores` or the history entry.

**What it practised** (last report): exercises tried, verified, from your own code runs vs its own, the top
topics, and the training examples by kind.

**History**: newest first, from `history`: date, kind (Adopted / Rejected / Rolled back / Rolled back
automatically / Skipped / Failed), the reasons in words, and the per-area before/after on expand. Each stored
adopted generation and "Shipped model" has a **Use this version** button (`rollback <gen>` / `rollback base`).
Show "History verified" or the problems from `history --verify`.

**Settings**:
- Learning on/off (`on`/`off`).
- "Learn from my own code runs" (`set use_my_code_runs on|off`), with the count from `experience`.
- Time per day (`set max_minutes_per_day`), disk space (`set max_disk_mb`), versions kept (`set keep_generations`).
- "Share verified results with the hive": shown, disabled, labelled "Coming later".
- Footer: sandbox level and machine preset (`run --dry-run`: preset, estimates).

## 6. Backend setup (phase 2)

`opencores learn setup` creates `$OPENCORES_HOME/learn/venv` and installs `requirements-mlx.txt` (Mac) or
`requirements-torch.txt` (Linux/NVIDIA), then downloads the llama.cpp source of exactly the app's llama-server
build (tag from `$OPENCORES_HOME/bin/llama-build.json`, written by install.sh) into `learn/llama.cpp-<tag>/` and
installs its `gguf-py`, then writes `train.python` and `convert.*` into settings.json. Without `ensurepip`
(Ubuntu without the root-only `python3-venv` package) pip is bootstrapped from pip's zipapp. Downloads go to a
private cache (`learn/pip-cache`, deleted when done), so a setup killed in the middle resumes with the wheels it
has; `setup.json` carries the pid and shows `interrupted` once that process is gone; a pip child left behind
inherits the setup lock, so a second setup cannot run beside it. Measured on Ubuntu 24.04 + L4: 2.9 GB of
wheels, 5.7 GB installed, about 6 minutes on a fast link (REAL-RUN-linux.md). The merged safetensors model the
torch backend trains on is found as a folder named after the model next to the GGUF or in
`$OPENCORES_HOME/models/` (`Core-1-mini/` for `Core-1-mini-Q4_K_M.gguf`); setup does not download it yet.

## 7. Wording

**Explanation (shown when switching on, and under "About")**

> **Your model can get better at the things you do, on this computer.**
> When the computer is idle and plugged in, the model practises: it writes small programming exercises, often
> inspired by code you ran in Code mode, tries to solve them several times, and keeps only answers that pass
> tests it wrote and checked. It then trains a small add-on on those answers.
> Before the add-on is used, it is tested on a fixed set of questions that come with the model: coding, maths,
> following instructions and writing tests. It is kept only if it is better in at least one area and not worse
> in any. Otherwise it is thrown away and nothing changes. Most attempts are thrown away; that is expected.
> Nothing leaves this computer. Exercises run in a locked box without internet or access to your files.
> You can go back to any earlier version, or to the original model, at any time.

**"Learn from my own code runs"**

> The model looks at your recent Code-mode requests and whether the code worked, to choose what to practise.
> Your requests are read only on this computer, never sent anywhere, and are deleted from the learning folder
> when each round ends. The model does not train on your text; it trains on new exercises it writes and checks.
> The add-on it learns could still reflect the kind of work you do, so it is never shared.
> Turn this off to practise only on general exercises.

**Disclaimer (short, on the page)**

> Learning is experimental. A new version passes automatic tests before it is used, but tests cannot catch
> everything: check important answers as you always should. Learning uses your computer's processor, memory,
> disk (up to the limit you set) and electricity while it is idle and plugged in; on small computers the model
> is unavailable while a new version is trained and tested. You can switch it off or go back to the original
> model at any time.

**Paused notice (composer)**: "The model is paused while it learns. [Use it now]"

The other agent owns `lib/i18n/locales/*`: these texts are to be added there as keys (`learn.*`) in phase 2.

## 7b. Shared learning

Designed in SHARED-LEARNING.md (threat model, wire format, commands). In the app: `GET/POST /api/learn/share`
(`share status` plus the daemon's `/learn/status`; actions `set {key, on}`, `sync`, `run`, `discard`), the hive
proxy forwards `learn/status`, `learn/sync`, `learn/pair/start|cancel|join`, `learn/devices/<id>/remove` and
`friends/<id>/learning`. The scheduler runs `share sync` every 10 minutes when a sharing switch is on, and
`receive run` instead of `run` while a received version waits. Page: `components/learn-share.tsx`; Friends
page: the "Trusted for learning" switch. `status.share_with_hive` stays false (the old placeholder);
`share status` is the source of truth. Mock: `python3 -m learn receive mock-offer --name <device>`.

## 8. Mock mode for building the page

With no model and no training, the whole cycle runs in seconds with fake data:
```sh
export OPENCORES_HOME=/tmp/oc-ui
python3 -c "from learn.testing import make_pack; make_pack('/tmp/oc-ui-pack', per_area=24)"
python3 -m learn pack install /tmp/oc-ui-pack
python3 - <<'EOF'
import json, os
from learn.testing import make_mock_settings
s = make_mock_settings(candidate={"coding": 0.97, "math": 0.6, "instruction": 0.6, "test_writing": 0.6})
s["mock"]["base_skills"]["coding"] = 0.5
os.makedirs("/tmp/oc-ui/learn", exist_ok=True)
json.dump(s, open("/tmp/oc-ui/learn/settings.json", "w"))
EOF
OPENCORES_BATTERY=100,ac python3 -m learn --json run --now
python3 -m learn --json status
```
