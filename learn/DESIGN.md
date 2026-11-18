# On-device learning engine: design

The installed model gets better on the user's own computer, unattended and safely: it practises on
exercises whose answers are checked by running code, trains a small LoRA adapter on what it got right while
the computer is idle and on mains power, and replaces the current model only when a fixed held-out gate says
the new adapter is not worse anywhere and better somewhere. Everything stays on the machine.

Phase 1 (this folder): the engine, its rules, and tests that need no model. Phase 2: real training and
serving on this Mac, and the app wiring (APP-INTEGRATION.md). The list of what phase 2 must verify is at the end.

## 1. Shape

A Python package (`python -m learn <command> [--json]`), standard library only. Training backends are child
processes using their own packages (`requirements-mlx.txt`, `requirements-torch.txt`); the engine never imports
torch or mlx. State lives in `$OPENCORES_HOME/learn/` (layout in `paths.py`).

One **generation** is a state machine (`engine.py`):

```
collect -> practice -> build -> train -> export -> eval -> gate -> adopt -> health -> finish
            (units)              (ckpt)             (units)
```

- `state.json` names the generation and its phase. A phase is marked done only after its output is complete
  on disk: whole files are written atomically (temp file, fsync, rename), logs are append-only JSON lines keyed
  by work unit, and a cut last line is skipped on read. Every phase can be re-entered and skips work already
  recorded, so the process can be killed at any instruction.
- Model answers are cached per generation (`model.CachedClient`), so a repeated unit after a kill sees the
  same answers: a killed-and-resumed generation ends exactly as an uninterrupted one (tested at 33 crash points).
- One run does work until its window ends (time limit, daily budget, the user comes back, battery, pause);
  practice, training (checkpoints) and evaluation (per item) split over as many windows as needed. Every run
  makes at least one unit of progress.
- A lock file (flock, released by the OS if the process dies) keeps one engine at a time.

## 2. Experience

In order of value (`experience.py`):

1. **The user's own Code-mode runs** (opt-out, `use_my_code_runs`, default on). Read-only query on the app
   database (`mode=ro`, `PRAGMA query_only`). Schema inspected on 2026-11-15: `messages(role, content, steps,
   created_at, ...)`, where an assistant message's `steps` lists `{type: "python", input: <code>, output,
   error: bool}`. The task is the closest earlier user message in the same chat. Each answer is classified:
   *fixed* (a failed run later followed by a successful one; most valuable), *failed*, *ok*. The request is
   never trained on: it seeds a new, self-contained exercise ("practise the same skill; do not copy names,
   numbers, people, places") that must pass the same verification as everything else. The request text lives
   only in the generation's work folder and is deleted when the generation finishes (tested: no byte of a
   synthetic private request remains in the state folder afterwards). Turning the option off stops new use at
   once (the next unit) and excludes rows derived from it from training.
2. **Self-proposed exercises**: easier steps toward tasks it failed in earlier generations
   (`memory/failed.jsonl`, pass rate <= 0.5, as `selfloop.py --failed-from`), alternating with exercises from the
   cloud loop's 82 topics x 30 settings x 5 levels.
3. **Replay** shipped with the model (`pack/replay.jsonl`, chat format), mixed 1:1 with the model's own
   examples by default (the cloud loop used 0.5; round 3 found narrow practice made the models worse at general
   tasks).

## 3. Verification

`verify.py` ports `selfloop.one` without changes to the rule: the model writes an exercise, two independent
test suites and five independent attempts. Suites with fewer than 6 asserts are dropped. A suite is trusted only
if at least half of the attempts, and at least two, pass all of it (the one passed by most attempts is kept),
and it must reject at least 70% of the mutants of the shortest passing attempt (mutation operators and seeds
copied from `common.py`). Training examples are ported from `selfloop.build`: solve_own, complete, verifier,
repair, predict; 10% of verified exercises are held out and never trained on.

**Known limit (pinned by a test):** the cloud rule checks that code and tests agree and that the tests are
strong, not that they match the statement's intent. Three attempts and one suite sharing the same misreading are
accepted. A stricter rule, **on by default since phase 2a** (`require_suite_agreement`; correctness of what the
model learns matters more than parity with the cloud loop), rejects the exercise when another valid suite
disagrees with the majority; the test shows it catching that case, and that with only the misreading suite the
case still passes. The gate is what protects the user from what slips through.

### Sandbox (`sandbox.py`)

Model-written code runs only here. Layers, all measured in `tests/test_sandbox.py` on this Mac:

| rule | macOS (this Mac) | Linux |
|---|---|---|
| no network, including 127.0.0.1 (the model server) | Seatbelt `deny network*` + interpreter guard | seccomp: `socket()` refused for every family; Landlock TCP rules (ABI 4+); bwrap `--unshare-all` where it works + guard |
| no writes outside the run's temp folder | Seatbelt `deny file-write*` except the folder + guard | Landlock: write rights only beneath the folder; seccomp refuses `truncate(path)` + guard |
| no reads of the home folder / `$OPENCORES_HOME` | Seatbelt `deny file-read*` (interpreter prefix allowed) | Landlock: reads only beneath /usr, /lib*, /bin, /sbin, /etc, the interpreter and the folder (no home, /proc, /tmp, /run, /var) + guard |
| no processes | Seatbelt denies fork and exec (except the interpreter) + guard | seccomp: no execve, fork, vfork, non-thread clone (threads allowed), no ptrace, no signals to other processes + guard |
| time | wall clock, whole process group killed; RLIMIT_CPU | same |
| memory | watchdog on physical footprint (libproc), 20 ms; macOS ignores RLIMIT_AS | RLIMIT_AS + watchdog on RSS |
| output | to a file capped by RLIMIT_FSIZE, last 1,500 characters kept | same |

Linux (measured on Ubuntu 24.04, REAL-RUN-linux.md): bubblewrap cannot create its namespaces there
(AppArmor's `unprivileged_userns` profile denies the capabilities; bwrap fails with "loopback: Failed
RTM_NEWADDR: Operation not permitted"), and fixing that needs root (an AppArmor profile for bwrap). The OS
level therefore comes from the child confining itself, without root, before any model code runs: Landlock
plus a seccomp filter (`sandbox.CONFINE`, ctypes from the standard library). It is checked once per process
by a probe that must fail to open a socket, exec, fork, read the home folder, /proc and /tmp, and write
outside its folder; where bubblewrap works the child also runs inside it. Cost: about 4 ms per run (71 ms vs
67 ms with the guard only).

The interpreter guard is a PEP 578 audit hook (blocks sockets, subprocess, fork/exec, ctypes, writes and path
operations outside the folder). It is defence in depth, not a boundary; the OS layer was also tested with the
guard switched off. Interpreter: `python -I -S -B`, minimal environment. The engine requires the OS level by
default (`sandbox.min_level = "os"`); on Linux without bubblewrap it refuses to run and says to install it.

## 4. Training

`trainers/`: one interface, two real backends and a mock.

- **mlx** (Apple Silicon): `python -m mlx_lm.lora` on the MLX 4-bit model (QLoRA), `--mask-prompt`,
  checkpoints every 25 iterations, resume with `--resume-adapter-file` and the remaining iterations in a new run
  folder. LoRA rank/scale go in a config YAML (no CLI flags for them). Output: `adapters.safetensors`.
- **torch** (Linux/NVIDIA): `trainers/torch_train.py` in a child process, transformers + PEFT, NF4 (QLoRA via
  bitsandbytes) or bf16 by VRAM, loss on assistant turns only, LoRA on the text model's linear layers only
  (q/k/v/o, Gated DeltaNet in_proj_qkv/in_proj_z/out_proj, MLP; never a vision tower), saves the adapter, the
  optimizer and the scheduler every 25 steps and resumes from them (fixed data order); exits at the next step
  if the engine dies. Output: PEFT `adapter_model.safetensors`, plus `stats.json` (peak VRAM, tokens/s).
  First real run: REAL-RUN-linux.md.

### Presets (`presets.py`), chosen from detected memory

What the documentation states (fetched 2026-11-15):
- mlx-lm LORA.md: Mistral-7B LoRA, batch 1, 4 layers, "should run reasonably fast" on a 32 GB machine, about
  250 tokens/s on an M1 Max 32 GB; memory levers: QLoRA, batch 1-2 with gradient accumulation, 8 or 4 layers,
  shorter examples, `--grad-checkpoint`. https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/LORA.md
- mlx-lm `lora.py` defaults: rank 8, scale 20, dropout 0, 16 layers, batch 4, max_seq_length 2048, lr 1e-5,
  save_every 100. https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/lora.py
- Hugging Face QLoRA post: 33B on one 24 GB GPU, 65B on 46-48 GB; Llama 7B/13B on a 16 GB T4.
  https://huggingface.co/blog/4bit-transformers-bitsandbytes
- PEFT README: LoRA of a 3B model in bf16 used 14.4 GB on an A100 (full fine-tune 47 GB). https://github.com/huggingface/peft

Everything else is an **estimate** (marked `estimate: true` in every preset) from those figures and weight sizes
(4-bit about 0.55 bytes/parameter with scales; bf16 2 bytes):

| Apple Silicon (MLX, QLoRA on 4-bit) | 4B | 9B | 27B |
|---|---|---|---|
| 8 GB | 8 layers, rank 8, batch 1 x accum 4, seq 1024, grad ckpt, **server stopped**, ~120 tok/s | not supported | no |
| 16 GB | 16 layers, batch 2 x 2, seq 2048, ckpt, server stopped, ~180 tok/s | 8 layers, batch 1 x 4, seq 1024, ckpt, stopped, ~70 tok/s | no |
| 24 GB | 16 layers, batch 4, seq 2048, server kept, ~300 tok/s | 16 layers, batch 2 x 2, ckpt, stopped, ~150 tok/s | no |
| 32 GB | as 24 GB | 16 layers, batch 2 x 2, server kept, ~200 tok/s | 8 layers, batch 1 x 4, seq 1024, stopped, ~40 tok/s |
| 48 GB+ | as 24 GB | as 32 GB | 16 layers, batch 1 x 4, seq 2048, kept, ~70 tok/s |

| NVIDIA (PEFT) | 4B | 9B | 27B |
|---|---|---|---|
| 8-11 GB | NF4, r 8, batch 1 x 8, seq 1024 | no | no |
| 12-15 GB | NF4, r 16, batch 2 x 4, seq 2048 | NF4, r 8, batch 1 x 8, seq 1024 | no |
| 16-23 GB | bf16, r 16, batch 2 x 4 | NF4, r 16, batch 1 x 8 | no |
| 24-39 GB | bf16, batch 4 x 2, server kept | NF4, batch 2 x 4 | NF4, r 8, batch 1 x 8, seq 1024 |
| 40 GB+ | as above | bf16, batch 4 x 2, server kept | NF4, r 16 (80 GB: bf16) |

Learning rate 2e-5 on MLX (lora.py default 1e-5; the cloud loop used 5e-5 with rank 16 per generation on GPUs),
1e-4 with PEFT; one epoch. All to be tuned in phase 2.

**A generation on this Mac (8 GB, Core-1-mini 4B), estimated:** practice 120 exercises x ~2,100 generated
tokens at the measured 8-15 tok/s of Core-1-mini Q4_K_M = ~5-8 hours of idle time; acceptance ~45% (cloud
loop) gives ~140 own examples + 140 replay = ~130k training tokens = ~20 minutes of training; the gate ~250
items x ~220 tokens = ~75 minutes per model (the current model's results are cached, so once per generation
after the first). With the default 180 minutes a day, about three to four days per generation. `learn run
--dry-run` prints these estimates for the actual machine.

## 5. Serving the result (per platform)

Sources (fetched 2026-11-15):
- llama-server README: `--lora FNAME` (comma-separated for several), `--lora-scaled FNAME:SCALE`,
  `--lora-init-without-apply` (load, apply later via `POST /lora-adapters`), `GET/POST /lora-adapters` (global
  scale), a per-request `lora` list on `/completion` ("requests with different LoRA configurations will not be
  batched together"). https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md
- `convert_lora_to_gguf.py`: input is a PEFT folder (`adapter_config.json` + `adapter_model.safetensors`),
  `lora_alpha` required, rank read from tensor shapes, tensor names `...lora_A.weight`/`lora_B.weight` with the
  `base_model.model.` prefix; `--base <dir>` needs only the base model's config (no weights); `--outtype
  f32|f16|bf16|q8_0|auto`. It does not mention MLX. https://github.com/ggml-org/llama.cpp/blob/master/convert_lora_to_gguf.py
- mlx-lm: `mlx_lm.fuse` fuses adapters and can `--export-gguf`, "limited to Mistral, Mixtral, and Llama style
  models in fp16" (so not the base model). `mlx_lm.server` accepts `--adapter-path` and an `adapters` field per request;
  it warns it "is not recommended for production as it only implements basic security checks".
  https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/LORA.md , https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/server.py

Options:

| path | how | time per generation | disk per generation | notes |
|---|---|---|---|---|
| A. llama-server + GGUF LoRA | train (MLX or PEFT) -> PEFT -> `convert_lora_to_gguf.py` -> `--lora adapter.gguf` | seconds (conversion of a few MB) | a few MB (rank 8, 8-16 layers) | one server, one model file; rollback = drop the flag; the conversion script needs torch + transformers (~1 GB, once) |
| B. mlx_lm.server + `--adapter-path` (Mac only) | serve the MLX 4-bit model with the trained folder | none | a few MB | adapter used on exactly the weights it was trained on; but a second server type for the app (tool calls, `chat_template_kwargs`, images, streaming format to re-check) and the production warning |
| C. merge and re-quantise | fuse, de-quantise to bf16, `convert_hf_to_gguf.py`, `llama-quantize` | 10-30 min (estimate) | full model per generation (~2.5 GB for 4B Q4_K_M) plus ~8 GB temporary for bf16 | best runtime speed, but costly in disk and time for every generation; keep for releases |

MLX adapter to PEFT: the two conventions differ by transposition and scale. mlx-lm computes
`x W^T + scale * (x @ lora_a) @ lora_b` with `lora_a (in, r)`, `lora_b (r, out)`; PEFT computes
`x W^T + (alpha/r) * x A^T B^T` with `A (r, in)`, `B (out, r)`. So `A = lora_a^T`, `B = lora_b^T`,
`alpha = scale * r`. `convert.mlx_to_peft` does this (tested numerically on synthetic tensors: same output).

**Recommendation**
- **Linux/NVIDIA: A.** PEFT adapter straight into the documented conversion, `llama-server --lora`. Measured
  (REAL-RUN-linux.md): the converter accepts the base model and every target module, but llama.cpp's base-model
  converter fuses in_proj_qkv and in_proj_z into one `attn_qkv_gate` tensor while the LoRA converter does not,
  and llama-server then refuses the adapter. `trainers/lora_gguf_fuse.py` fuses the adapter the same way
  (exactly: rank r1 + r2, block-diagonal B, B rescaled for llama.cpp's per-tensor alpha/rank).
- **Mac: A**, trained with MLX on the MLX 4-bit model and converted MLX -> PEFT -> GGUF, because the app is
  built on llama-server and it keeps one server and one model file. **Fallback B** if phase 2 shows that
  llama.cpp cannot load a LoRA for the base model architecture, or that the adapter trained against MLX 4-bit
  weights loses its gain when applied to the Q4_K_M weights (the gate measures exactly the served pair, so this
  shows up as a rejection, never as silent damage). Cost on the Mac: the MLX 4-bit model must also be on disk
  for training (~2.5 GB for 4B), plus the converter's packages.
- C only for releases.

What changes in the app's `start` command (`bin/opencores`, `start_model`): append the output of
`python3 -m learn serve-args --json` (`{"args": ["--lora", "<file>"]}` or `[]`) to the llama-server command.
`serve-args` re-hashes the adapter and returns no flag (shipped model) when the file is missing or changed. The
existing `OPENCORES_LLAMA_ARGS` stays as is. Details in APP-INTEGRATION.md.

## 6. The gate (`gate.py`, `suite.py`, `scorers.py`, `evaluate.py`)

**Suite** shipped with the model (`pack/`, format in `suite.py`): four areas, general coding, maths,
instruction following, test-writing; 150-300 items, 40-75 per area; programmatic scoring only:
`code_tests` (run with tests in the sandbox), `math_answer` ("Answer:" line or `\boxed{}`, number or
normalised LaTeX), `instruction` (IFEval-style checkers copied from `eval3_checks.py` without nltk/langdetect),
`test_writing` (the model's tests must pass a reference and fail the shipped buggy versions; score = share
killed). Greedy decoding, thinking off. A health set (a handful of items) for the post-adoption check.
The pack is installed read-only (0444/0555) and its SHA-256 hashes are checked against its manifest on every
run; a change stops the engine. A fifth, informational area, `own_heldout`, scores the generation's held-out
verified exercises; by default it can neither block nor justify adoption (`own_heldout_counts`).

Both models are evaluated by the same server command differing only by the adapter. The current model's
per-item results are cached by (suite hash, adapter hash, runtime tag, server command).

**Statistics.** Per area, paired by item: `d_i = candidate - current`; `W` wins, `L` losses, `m = W + L`
(ties carry no information). If the models are equally good on the area, `W ~ Binomial(m, 1/2)` (exact sign
test; McNemar exact for 0/1 scores; valid for fractional scores; no assumption about item difficulty).
- worse: `P(Bin(m, 1/2) >= L) < alpha_worse = 0.20` (one-sided, per area, no multiplicity correction: quick to
  call a regression), or the area's mean drops more than `max_drop = 0.05`;
- better: `P(Bin(m, 1/2) >= W) < alpha_better / K`, `alpha_better = 0.05`, K = 4 areas (Bonferroni: an equal
  candidate looks better somewhere by luck at most 5% of the time);
- adopt iff no area worse, at least one better, and the overall mean not lower.
The thresholds follow from the counts: with `m` discordant items "better" needs `k_better(m)` wins
(m = 12 -> 11; m = 20 -> 16), reported per area in the decision record with W, L, both p-values and the means.

**Measured by simulation** (`tests/test_gate.py`, 2,000 candidates per cell; items of varying difficulty; the
candidate keeps 80% of the current model's answers and redraws the rest):

| true change | 40 items/area | 60 | 75 | 60, 60% kept |
|---|---|---|---|---|
| equal everywhere (false adoption) | 0.001 | 0.002 | 0.005 | 0.011 |
| +5 points on one area | 0.010 | 0.036 | 0.068 | 0.039 |
| +10 on one area | 0.064 | 0.180 | 0.272 | 0.146 |
| +15 on one area | 0.195 | 0.404 | 0.484 | 0.298 |
| +20 on one area | 0.359 | 0.574 | 0.632 | 0.444 |
| -10 on one area, nothing better | 0.000 | 0.000 | 0.001 | 0.002 |
| +15 on one, -5 on another | 0.117 | 0.208 | 0.259 | 0.194 |
| +15 on one, -10 on another | 0.053 | 0.088 | 0.059 | 0.079 |
| +20 on one, -10 on another | 0.107 | 0.117 | 0.068 | 0.132 |

Reading: false adoption of an equal candidate is at most about 1%. Real gains are adopted only when large: with
60 items per area a 15-point gain passes 40% of the time, a 5-point gain 4%. A gain bought with a 10-point
regression elsewhere passes 6-13% of the time; a 5-point regression is hard to see with this many items (the
"+15/-5" row). These are the limits of a laptop-sized suite, not of the test; more items per area is the only
real lever (75 per area, 300 in all, is the most a laptop evaluates in about an hour per model). Choosing
`alpha_worse = 0.20` over 0.10 halved the "+15/-10" adoptions (0.17 -> 0.09 at 60 items) at the cost of about
a fifth of the true-gain adoptions. Consistent with the cloud loop (all differences within noise), expect most
generations to be rejected; that is the gate working.

**Decision record**: `work/<gen>/decision.json` while running, then in the history entry and
`reports/<gen>.json`: per area n, W, L, means, p_better, p_worse, k_better, k_worse, the role of the area, the
parameters, the reasons in words.

## 7. Adopt, rollback, history

- Adopted generations: `adapters/gen-NNNN/` (serving file, training-format copy, `meta.json` with hashes and
  scores), installed through a temp folder and a rename.
- `active.json` is the single pointer the app reads; it carries the adapter's SHA-256, re-checked on every use.
- `history.jsonl` is append-only; each entry has `prev` (hash of the previous entry), `hash` (SHA-256 of its
  canonical JSON) and `hmac` (HMAC-SHA256 with a local 0600 key the sandbox cannot read). Kinds: adopt, reject,
  rollback, auto_rollback, skipped, train_failed, export_failed, unsupported. Each carries data counts, scores
  before/after per area, the decision, and the hashes of the adapter, the suite, the training data and the
  engine's own source. `learn history --verify` finds edits, removals, reordering and forgeries without the key.
- Rollback: to any adopted generation still stored, or to the shipped model, instantly (pointer + reload).
  Rejected candidates are never targets. After adoption a health check runs the health set on the served model;
  failure rolls back automatically to the previous adopted generation (or the shipped model).
- Cap: `keep_generations` (default 5) stored; the active one is never deleted. Rejected candidates are deleted
  with their work folder.
- The model cannot reach any of this: its output is executed only inside the sandbox (no writes outside a temp
  folder, no reads of `$OPENCORES_HOME`), and otherwise only stored as JSON strings. No path, command, setting
  or engine code is derived from model output. The pack is read-only and hash-checked.

## 8. Scheduling and limits

`conditions.py`, all re-checked every 30 seconds during a run: switched on and not paused; not in low power
mode (`lowPower` in the app's `config.json`, as `scripts/lowpower.mjs`); on mains power (`pmset -g batt`, or
`/sys/class/power_supply/BAT*`, as `lib/server/power.ts`; `OPENCORES_BATTERY` honoured); idle: no keyboard or
mouse input for `idle_minutes` (macOS `HIDIdleTime`; Linux `xprintidle` if present), no chat message in the
app for as long (read-only), load average per core under 0.6; within `max_minutes_per_day` (default 180) and
`max_disk_mb` (default 6 GB), with at least 2 GB free. `run --now` skips only the idle rules. Pause/resume and
off stop a running engine at once (SIGTERM: it saves its place and gives the model back). `run --dry-run`
reports conditions, sandbox level, pack, backend availability, preset and time estimates without touching
anything.

## 9. Phase 2 must verify on real hardware

Linux items (3, 5, 7 and the torch half of 6) were measured on 2026-11-15: see REAL-RUN-linux.md.

1. mlx-lm on this Mac: installs in a venv; `mlx_lm.lora` trains Core-1-mini MLX 4-bit with the 8 GB preset with
   the model server stopped; peak memory (`/usr/bin/time -l`), tokens/s, minutes for ~300 examples; whether
   swap is hit; adjust layers/seq/batch. Pin the version.
2. mlx-lm details assumed in code: checkpoint file name `NNNNNNN_adapters.safetensors`; `--iters` counting
   batches with `--grad-accumulation-steps`; `--resume-adapter-file` behaviour; `adapter_config.json` keys
   (`lora_parameters.rank/scale`, `fine_tune_type`); module paths of the base model in MLX (prefix to strip for PEFT).
3. The base model in llama.cpp: `convert_lora_to_gguf.py --base <hf config>` accepts the architecture and the target
   modules (including the linear-attention layers); llama-server loads the adapter on the Q4_K_M model; the
   output of llama-server with the converted adapter matches `mlx_lm.generate` with the original on a few greedy
   prompts; tokens/s with and without `--lora`.
4. Whether the gain survives applying an adapter trained on MLX 4-bit weights to Q4_K_M weights (gate on both
   B and A for one generation).
5. `llama-server` honours `seed` and `chat_template_kwargs.enable_thinking` for the base model (determinism of greedy
   gate runs: run the suite twice on the same model, expect identical results).
6. The real cost of a generation on this Mac (practice, training, gate), against the estimates in section 4.
7. Linux: bwrap level sandbox on a stock distribution (Ubuntu 24.04 restricts unprivileged user namespaces
   through AppArmor), the torch backend end to end on one GPU, the presets' memory.
8. `HIDIdleTime` reading on recent macOS, and behaviour with the lid closed / display asleep.
9. The app hooks (stop/start/reload of the model server, the hand-over banner, recover on app start).

## 10. Needed from you

- **Gate suite items**: 160-300 items over the four areas (40-75 each), in the `suite.jsonl` format of
  `suite.py`; for `code_tests` include a `reference` solution so `learn suite check` can verify the suite; for
  `test_writing` a reference and at least three buggy versions. Not taken from any training data. Plus 5-10
  health items (easy, any area).
- **Replay set** in the `replay.jsonl` format (chat messages, kind, source, license): general coding, maths,
  instruction following and the round-2 skills, a few thousand rows, never overlapping the gate suite.
- The base model's `config.json` (and tokenizer files) for the pack's `hf-config/`, needed by the converter.
- Decided in phase 2a: learning is off by default and the app asks once at first start; 180 minutes a day.
