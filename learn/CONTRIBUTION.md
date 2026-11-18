# Contribution: verified exercises from installed apps to the project

Installed apps can send the exercises their model wrote **and verified** to a project server, so the next
version of the Core models can be trained on them. The server verifies everything again itself before it
can enter a training set. This file covers the design, the protocol, the threat model, the limits and what
is not done. The plain-words privacy text for users is `../PRIVACY-CONTRIBUTION.md`.

Code:

| Part | Where |
| --- | --- |
| Client: queue, scrub, sign, batch, upload with backoff, local log, preview, deletion, key rotation | `learn/contribute.py`, `learn/contribute_scrub.py`, `learn/contribute_ed25519.py` |
| Client CLI | `python3 -m learn contribute status\|preview\|on\|off\|tier 1\|2\|send\|log\|rotate\|forget\|tick\|ask\|server`; for users `opencores learn contribute ...` (`scripts/learn.mjs`) |
| App | first-start question `components/contribute-ask.tsx`; Learning page section `components/learn-contribute.tsx`; API `app/api/learn/contribute/route.ts`; the 10-minute `contribute tick` in `lib/server/learn.ts`; i18n keys `contribute.*` and `cli.contribute*` in all 15 languages |
| Server, web process (Node) | `opencores-bootstrap/src/ingest/` (`server.mjs`, `protocol.mjs`, `store.mjs`) |
| Server, verification worker, store, dedup, contamination, export, admin (Python) | `opencores-bootstrap/ingest/` |
| Deployment (not run) | `opencores-bootstrap/deploy/opencores-ingest.service`, `opencores-verify.service`, `Caddyfile.ingest`, `gcp.sh` with `INGEST=1`, `deploy/README.md` |
| Training side | `opencores-core/train/mix_contrib.py` |
| Tests | `learn/tests/test_contribute.py`, `learn/tests/test_contribute_scrub.py`, `opencores-bootstrap/test/ingest.test.mjs`, `opencores-bootstrap/ingest/tests/` (worker unit tests and the end-to-end test), `scripts/test-api.mjs` and `scripts/test-ui.mjs` (one test each) |

## 1. Decisions (taken by the project lead)

1. **Consent.** Off until the user says yes. Asked once at first start, right after the learning question,
   in plain words, with two equal buttons and nothing preselected. Changeable at any time on the Learning
   page, with "See exactly what would be sent" (the exact payload that would be signed) and a local log of
   everything sent (`$OPENCORES_HOME/contribute/sent.jsonl`, with the exact payload text of each batch).
2. **Tiers.** Tier 1 (what "yes" means): exercises the model wrote from the shipped topic list and verified
   itself: statement, tests, verified solution, the attempts (code, pass or fail, and only the *name* of the
   error), mutation score, pass rate, model id, adapter id (SHA-256), engine and app versions. Tier 2 (its
   own switch, off by default, never switched on by the first-start question): exercises derived from the
   user's own work, after the scrub below. **Never sent** in any tier: conversations, files, file paths,
   repository names, environment variables, secrets, the library, personal packs, anything from emergency
   pack queries, usage telemetry, and this computer's held-out exercises (they are its private probe items,
   SHARED-LEARNING.md 2.4).
3. **Identity.** No account and no e-mail. A random Ed25519 key per installation; the installation id is
   the first 32 hex digits of SHA-256 of its public key. Rotatable (`rotate`): the server cannot link uploads
   across keys. Every batch is signed, so one installation's items can be down-weighted or dropped, and a
   deletion request is accepted only with a signature by that key. The server keeps IP addresses only in
   memory, for rate limits, and forgets them within a day.
4. **Scrubbing.** Drop, never redact (section 4).
5. **The server never trusts a contribution.** Quarantine, then an isolated worker re-verifies every item
   in its own sandbox, deduplicates, and checks benchmark contamination (section 5).
6. **Output.** Versioned dataset exports with provenance, in the trainers' JSONL shape, plus counters, and
   a mixing script with caps (section 6).
7. **Licence and terms.** Contributed items are given under the same licence as the published dataset.
   The consent text and `PRIVACY-CONTRIBUTION.md` were written by engineers and **need a lawyer's review
   before launch**. No contact address is offered for privacy questions or deletion (the owner's decision):
   deletion is requested in the app ("Delete what I sent", signed with the installation's key). For the
   lawyer: confirm whether the applicable law requires a contact address.

## 2. Design in short

```
 app (each installation)                         project server (one VM, two isolated processes)
 ───────────────────────                         ────────────────────────────────────────────────
 practice rows (work/*/selfgen.jsonl,            opencores-ingest  (Node, its own user, behind Caddy TLS)
   memory/pending.jsonl), ok and not held out       envelope, Ed25519 signature, clock ±10 min, replay,
   │ tier by kind; scrub; shape; overlap with        sizes, per-address and per-installation limits
   │ the user's own request (Tier 2)                 → quarantine/<installation>/<day>-<hash>.json
   ▼                                                 never runs, imports or evaluates anything
 queue.jsonl ── preview shows exactly this                         │ (read-only for the worker)
   │ every 10 min: `contribute tick`                               ▼
   │ batch ≤ 50 items / 512 KB, signed           opencores-verify  (Python, its own user, NO network)
   ▼ HTTPS POST /v1/contributions                    signature again → schema → shape and privacy →
 sent.jsonl (exact payloads)  ───────────────────▶   contamination → duplicates → SANDBOX: solution
 forget: signed DELETE for every key  ───────────▶   passes tests, ≥2 claimed passes pass, mutants ≥ 70%
                                                     killed → near-dup merge (with agreement check) → store
                                                                   │
                                                 admin export → contrib-vNNNN/{items,sft}.jsonl
                                                                   │
                                                 opencores-core/train/mix_contrib.py (caps) → next round
```

What the client collects. The engine deletes a generation's work folder when the generation ends, so
`contribute tick` (every 10 minutes while the app runs, only when contribution is on) collects verified rows
while they exist. Rows that ended before a tick ran are missed, except those carried over in
`memory/pending.jsonl`. A small engine hook would make this exact (section 9).

Tier assignment. `kind: topic` with `source: self` is Tier 1. `kind: user` (seeded by the user's Code-mode
runs) is Tier 2. `kind: practice` (an easier step toward an earlier failure) is also Tier 2, because the
failed task it builds on can itself come from a user-seeded exercise, and `memory/failed.jsonl` does not
record where a task came from. Held-out rows are never collected.

## 3. Protocol, version 1

Endpoints (HTTPS through Caddy to `127.0.0.1:8090`):

| Request | Reply |
| --- | --- |
| `POST /v1/contributions` with a `contribution-batch` envelope | `200 {ok, stored, rejected: [{index, reason}]}`; `400` malformed (the client drops the batch), `401 bad_signature`, `403 deleted_installation`, `409 replay`, `413 too_large`, `415 json_only`, `429 rate_limited \| quota \| too_many_installations` (Retry-After), `503 quarantine_full` |
| `POST /v1/contributions/delete` with a `deletion-request` envelope | `200 {ok, removed}`; `401`, `409 replay`, `400` |
| `GET /v1/contributions/policy` | the limits |
| `GET /healthz` (127.0.0.1 only; Caddy does not forward it) | counters, quarantine usage |

Envelope (both kinds):

```
{ "v": 1, "kind": "contribution-batch" | "deletion-request",
  "pub": base64(raw 32-byte Ed25519 public key),
  "payload": "<JSON text>",                     signed as bytes: no canonical JSON needed on either side
  "sig": base64(Ed25519(secret, DOMAIN + payload)) }
DOMAIN = "opencores-contribution/1\n" | "opencores-deletion/1\n"   (a batch signature is never a deletion)

batch payload    { v:1, aud:"opencores-ingest", installation:<sha256(pub)[:32]>, batch:<16 hex>, ts:<unix s>,
                   app_version, items:[1..100] }
deletion payload { v:1, aud:"opencores-ingest", installation, ts, nonce:<16 hex> }
item             { id:<hex ≤32>, tier:1|2, kind:"topic"|"practice"|"user"|"other", topic|null, task (80-2000 chars),
                   tests (≤6000), solution (≤6000), attempts:[≤8 {code ≤6000, ok:bool, error:<name ≤60>|null}],
                   mutation_score [0,1], pass_rate [0,1]|null, model|null, adapter:<sha256>|null, engine|null }
```

Unknown fields are refused at every level. The installation id must equal `sha256(pub)[:32]`; `ts` must be
within ±10 minutes; `(installation, batch)` is remembered for 2 hours (`seen/`), so a captured upload cannot
be replayed, either inside the window (the marker) or after it (the clock). The client accepts only
`https://` servers, or `http://` on this computer (tests). `DEFAULT_SERVER` in `contribute.py` is empty:
**until the project sets it, no app sends anything**, whatever the switches say. The Learning page says so.

Client behaviour: a tick sends one batch when at least 10 items wait or the oldest waited a day; network
errors and 5xx or 429 back off exponentially (1, 2, 4 ... minutes up to 24 hours, with jitter, at least
Retry-After); 400/413/422/403-deleted drop the batch (logged without payload) instead of retrying forever.

## 4. The local scrub (`contribute_scrub.py`)

Applied to **every** item, both tiers (Tier 1 has no user content by construction, but a model whose adapter
was trained on user-seeded practice could in principle repeat some of it). Checked on the statement, tests,
solution and every attempt. Any match drops the whole item; nothing is redacted:

- secrets: AWS, GitHub, Slack, Google, `sk-`/`rk-`/`pk-` style API keys, JWTs, private key blocks, SSH public
  keys, passwords inside URLs, `password = "..."`-style assignments, bearer tokens, hex runs of 32+ and
  mixed base64 runs of 40+ characters;
- e-mail addresses (except reserved example domains such as `example.com`, `.test`, `.invalid`);
- phone numbers in the usual written forms;
- home folder paths (`/Users/x`, `/home/x`, `C:\Users\x`, `~/`) and this computer's user name, the words of
  the user's full name (from the account) and the host name;
- host names with a public or internal top-level domain (attribute-like ones such as `.info` or `.app` only
  inside strings or URLs), IPv4 and IPv6 addresses except loopback and documentation ranges;
- caps: statement 80-2000 characters, code 6000, 8 attempts, 32,000 characters per item;
- exercise shape: the solution parses and defines a function; the tests parse, have at least 6 asserts and
  call a function the solution defines; imports only from a short list of pure standard-library modules; no
  `open`, `exec`, `eval`, `compile`, `__import__`, `input`, `getattr`... calls and no dunder attribute tricks;
- Tier 2 `user` rows: dropped when any text repeats 8 consecutive words or code tokens of the user's original
  request, failed code, final code or error (taken from the generation's `specs.jsonl`); dropped when that
  original cannot be found (not checkable means not sent).

The failed attempts' raw test logs are **not** sent (they contain interpreter paths such as
`/Users/<name>/...`); only the exception name. The server re-runs one failed attempt to obtain its own log.

Tests (`test_contribute_scrub.py`): 31 realistic positives (keys and tokens of real shapes, credentials in
URLs, e-mails, phones, home paths on three systems, internal host names, private IPs, IPv6) and 18 negatives
(ordinary exercise code, example e-mails and URLs, loopback and documentation IPs, version strings, times,
slices, attribute names).

## 5. The server

### 5.1 Web process (`src/ingest/server.mjs`)

Default limits (environment variables in the file header): body 1 MiB; 100 items per batch; 120 requests per
address per hour; 5 new installation ids per address per day; 48 batches and 1000 items per installation per
day; quarantine capped at 50,000 files or 2 GiB (then 503), files older than 30 days removed. Quarantine
file names are made from hex digests by the server; nothing from the client becomes a path. Files are
written atomically, mode 640. No IP address is written anywhere; Caddy's access log is off.

### 5.2 Verification worker (`ingest/worker.py`)

Order, stopping at the first failure (outcome counters in brackets):

1. the record's signature and installation id again, independently of the web process (`file_rejected:*`);
   only well-named files under real installation ids, no symlinks;
2. the installation was not deleted or dropped;
3. the item's fields and sizes again (`rejected:schema`);
4. shape and privacy patterns, the same module as the client, without local names (`rejected:shape`,
   `rejected:privacy`). Nothing has been executed yet: code that imports `os`, `socket`, `subprocess`, uses
   `open`, `exec`, dunder escapes and so on never reaches the sandbox;
5. contamination (`rejected:contamination`, 5.3);
6. the same installation sending the same exercise again (`rejected:duplicate`);
7. in the sandbox: the solution passes the tests (`solution_fails_tests`); at least two of the attempts the
   client reports as passing pass here too and are at least half of all attempts (`attempts_do_not_agree`);
   the tests reject at least 70% of the solution's mutants, same operators and seeds as the client
   (`weak_tests`, `no_mutants`);
8. an exact or near duplicate (exact Jaccard ≥ 0.7 on 3-word shingles, candidates found with MinHash LSH)
   from another installation is merged as **support** only if the new solution passes the accepted tests
   and the accepted solution passes the new tests; otherwise `conflicts_with_accepted` (exact) or
   `near_duplicate` (near) and it is not added;
9. accepted, with provenance (installation, day, model, adapter, engine, app version, tier, kind) and the
   server's own result (mutation score, attempts passing here, sandbox level, verifier version), plus a
   repair example from one failed attempt with the error observed here (temporary paths removed).

Quotas: 300 items and 1800 sandbox seconds per installation per day; the rest waits for the next day. Each
sandboxed run: 10 s (mutants 6 s), 512 MB, output capped, CPU limit. Worst case per item: about 17 runs.

The sandbox is the app's own `learn/sandbox.py`, imported, not copied by hand (`gcp.sh` copies the five
files the worker imports into `vendor/learn/`). On Linux: Landlock (read only system and interpreter
folders, write only the run's temp folder) and seccomp (no fork, no exec, no sockets, no signals to other
processes), plus the in-interpreter audit hook, rlimits and a memory watchdog; the worker refuses to start
below level `os`. Around it, the systemd unit: its own user, `PrivateNetwork`, `IPAddressDeny=any`,
`AF_UNIX` only, `ProtectSystem=strict` with only its state folder writable and the ingest folder read-only,
`ProtectHome=tmpfs`, `NoNewPrivileges`, no capabilities, `RestrictNamespaces`, 1.5 GB, 64 tasks, 1.5 CPUs.
The worker holds no credentials (the VM has no service account; preflight refuses to start if
`GOOGLE_APPLICATION_CREDENTIALS` and similar are set).

### 5.3 Contamination

Two tests, both required:

- **Entry-point names**, the existing method: `opencores-core/train/gen3_data.py` writes
  `bench3_names.json` (HumanEval entry points and the function names called in MBPP's test, validation,
  prompt and sanitized splits); the task generator drops a generated task whose function name, lower-cased
  without underscores, is in it. The worker applies the same normalisation to every function and class the
  solution defines.
- **13-word overlap** (the GPT-3 rule) between the statement, solution or tests and any text of HumanEval,
  MBPP, GSM8K test, MATH test (the MATH-500 problems used by eval3), IFEval prompts, and the 595 held-out
  tasks (`heldout.jsonl` of `build_sft.py`). The index stores 64-bit hashes of the n-grams, not the text.

The worker **refuses to start** unless the index covers all six sources and the name list (fail closed).
Build it on the training VM, where these files are (`$OUT_DIR`), or from the Hugging Face parquet files that
`gen3_data.py` and `eval3.py` already read:

```
python3 -m ingest.contamination build --out bench-index.json --names $OUT_DIR/bench3_names.json \
  --source humaneval=<humaneval test .jsonl or .parquet>:prompt,canonical_solution,test,entry_point \
  --source mbpp=<mbpp test+validation+prompt>:text,code,test_list \
  --source gsm8k=<gsm8k test>:question,answer \
  --source math=<math-500 or MATH test>:problem,solution \
  --source ifeval=<ifeval>:prompt \
  --source heldout595=$OUT_DIR/heldout.jsonl:task,tests,solution
python3 -m ingest.contamination check --index bench-index.json
```

Only the test index of this repository (tiny stand-ins for each source) has been built; **the real index has
not been built** (the benchmark files are not on this Mac). Check the exact field names of each file when
building it (`check` prints what each source contributed).

### 5.4 Deletion

`forget` on the client: contribution off, a signed deletion request for the current key and every retired
key, then the local folder is deleted (the question is not asked again). If the server cannot be reached the
keys are kept and `tick` retries. On the server: the web process writes a tombstone and deletes the
installation's quarantine; later uploads from that key get 403. The worker removes every item that
installation originated (with the support merged into it) and its support on other items, and ignores its
files. `admin prune-exports` removes its rows from every dataset version still on disk. Models already
trained on the data cannot unlearn it; published copies of earlier dataset versions cannot be recalled. The
privacy text says both.

## 6. Output

`python3 -m ingest.admin --state-dir S export --out DIR` writes `DIR/contrib-vNNNN/` (never changed later,
except by `prune-exports`):

- `items.jsonl`: one accepted item per line with provenance (`installation` is
  `sha256("opencores-prov/1|" + installation id)[:16]`, not the id; support count; day; model; adapter;
  versions; tier; kind) and the server's verification result;
- `sft.jsonl`: rows in the trainers' shape `{"kind", "messages"}` plus `prov` and `item`:
  `contrib_solve` (the SOLVE prompt of `build_sft.py`), `contrib_verifier` (VERIFY), `contrib_repair`
  (REPAIR with the error seen on the server). A test checks the prompts equal `build_sft.py`'s;
- `manifest.json`: counts, SHA-256 of both files, the index used, the licence note.

Options: `--max-share` (default 0.05: no installation above 5% of an export when there is more than one),
`--min-support N` (only items sent by N installations). Counters: `admin counters`; contributors by volume
(hashes only): `admin installations`; reading by hand: `admin sample`; dropping a bad contributor:
`admin drop <id or prov hash> --reason ...`.

Training: `opencores-core/train/mix_contrib.py --base sft_4b3.jsonl --contrib contrib-v0001/sft.jsonl
--max-share 0.10 --per-installation 0.02 --out sft_4b4.jsonl` caps contributed rows at 10% of the mix and
any one contributor at 2%, can require support, and can exclude contributors by hash.

## 7. Threat model

| Threat | Controls | What they do not stop |
| --- | --- | --- |
| **Malicious code** in solutions, tests or attempts (fork bombs, network, reading files, escape tricks, CPU, memory or output exhaustion) | The web process never executes anything. Static shape check refuses imports outside a pure list and dangerous calls before anything runs. Then the sandbox: Landlock + seccomp + audit hook + rlimits + watchdog, no network, temp folder only. Then systemd: no network for the whole worker, read-only filesystem, own user, no capabilities, resource caps. Per-installation CPU quota. | A kernel or Landlock/seccomp bypass: then the attacker holds a user with no network, no credentials, read access to quarantine and write access to the worker's store (it could poison the store). The Linux layer has **not been run** on the VM yet. Python itself is the attack surface (a crash or a C-level bug in a stdlib module reachable from the allowed imports). |
| **Data poisoning, single node**: tests that encode a wrong behaviour, with a solution and attempts that agree | Mutation threshold, agreement of claimed passes re-run here, conflict check against any accepted copy of the same exercise, per-installation daily quota, `--max-share` per export and `--per-installation` in the mix, `drop` and `prune-exports`, support counts, maintainers' sampling. | **A new exercise whose solution, attempts and strong tests all agree on a wrong behaviour is accepted** (tested: `test_known_limit_a_new_self_consistent_wrong_exercise_is_accepted`). The agreement rule only means something for honest clients: a malicious one sends the same code twice as "attempts". Nothing here checks intent. The caps bound the damage; they do not prevent it. |
| **Coordinated nodes / Sybils** | 5 new installation ids per address per day; per-installation quotas; per-installation caps in export and mix; support counts that can be required. | Many addresses (botnets, cloud IPs) and many keys. Support counts from colluding keys are worthless. No proof of work, stake or attestation exists. Coordinated poisoning at scale is only limited by the share caps and by evaluation of the trained model (eval3 on held-out benchmarks, which contributions cannot touch). |
| **Benchmark contamination** (deliberate or accidental) | Name list and 13-gram overlap against six sources; the worker will not run without the full index. | Paraphrased benchmark problems with no 13-word overlap and a renamed function. Overlap with benchmarks not in the index. |
| **Spam, disk and CPU exhaustion** | Body and item caps, per-address and per-installation rate limits, quarantine cap (503), 30-day expiry, worker quotas. | A distributed flood from many addresses can still fill the quarantine cap and delay honest uploads (they retry with backoff). |
| **Privacy leak from a user's computer** | Off by default; Tier 2 separate and off; drop-only scrub on both tiers; Tier 2 overlap rule; logs not sent; preview and local log; no account; IPs in memory only; key rotation; deletion by key. | Private facts written in plain words (a client's name, an internal project term, a disease in a health-data exercise) are not patterns. A model trained on user data could, in principle, echo it into a Tier 1 exercise (the scrub then only catches pattern-shaped data). Timing and size of uploads reveal that an installation is active. |
| **Replay, forgery, tampering** | Ed25519 over domain-separated payload bytes; installation bound to the key; ±10 minute clock window; batch ids remembered 2 hours; the worker verifies every file again. | A stolen installation key lets someone upload or request deletion as that installation (it is a pseudonymous key, not an account; the user can rotate). |
| **Compromised web process** | It holds no secrets; the worker re-verifies signatures and cannot be written to by it. | It can drop or delay uploads, or invent new installations with its own keys (same as any outside attacker). It sees client addresses in memory. |
| **Server operators** | Data minimisation: no IP on disk, no account, export provenance hashed. | The project can see what was sent (that is the point) and link items sent under one key. |

Nodes still never execute code from peers: this path is node → server only.

## 8. Honest limits

- **Volume.** DESIGN-V2 section 4 estimates about **50 informative verified rows per GPU-hour** on a 24 GB GPU
  and about 15 on a 16 GB Mac, about 125 and 38 rows per day at the default learning budget. Round 3 used
  about **58,000 rows**. 100 contributing GPU machines at that rate would need about 5 days to send round-3
  volume; 1,000 Macs about 1.5 days. Fewer than about 50 active contributors cannot reach that volume in a
  release cycle. Not every collected row survives the scrub, the server's checks and deduplication; the
  share is unknown until real uploads exist.
- **Code only.** The engine's practice rows are code exercises. Maths and instruction-following data are not
  collected by this path.
- **Usefulness is untested.** Whether contributed rows improve the models is unknown until a round is trained
  with them and compared on eval3 with the same round without them. Most contributed exercises will be ones
  the model already solves (the client's acceptance rule keeps pass rates of at least 0.5); DESIGN-V2 1.2
  explains why such rows teach little. The mixing caps exist so a useless or harmful batch cannot dominate.
- **Collection gaps.** Rows of a generation that ended between two ticks are missed (section 9).

## 9. Not done, and what would need changes elsewhere

- `learn/engine.py` (not mine to edit): a one-line hook in `Engine._finish`, next to `keep_probe(self.paths,
  rows)`, calling `contribute.collect` with the generation's rows before the work folder is deleted, would
  stop rows being missed. And `memory/failed.jsonl` could record the source of each failed task, so that
  `practice` rows descending only from Tier 1 exercises could be Tier 1 (today they are all Tier 2).
- The real contamination index; the Linux sandbox level inside the systemd unit; the deployment itself
  (nothing was deployed or run on a cloud machine).
- `DEFAULT_SERVER` is empty until the owner deploys and fills it in.
- No maintainer review tooling beyond `admin sample`, and no automatic down-weighting of an installation from
  its rejection rate (the counters per installation exist; the rule does not).
- The first-start learning question (`learn.explain`, not mine) says that nothing leaves the computer; that
  remains true of learning itself, but the wording should mention that contribution is a separate question.
- Terms, licence and privacy text: engineers' draft, needs a lawyer's review (including whether a privacy
  contact address is legally required; none is offered).

## 10. For the launch materials (claims only what exists)

> **Contribute, if you want to.** OpenCores can send the practice exercises your model wrote and checked by
> itself to the project, to help train the next Core models. It is off until you say yes, and you can see
> the exact text before anything is sent, keep a record of everything that was, or ask for it all to be
> deleted. There is no account: uploads are signed by a random key you can replace. Exercises based on your
> own work are a separate switch, off by default, and anything that looks like a key, a password, an address,
> a path or your name is dropped on your computer before sending. The project's server runs every exercise
> again in a sandbox with no network and checks it against the benchmarks we report, so contributed data can
> never be evaluation data. Whether contributed data makes the models better is not yet known: we will only
> use it if a model trained with it scores better on our held-out tests.

(Add the server address and launch date only once the server is deployed.)
