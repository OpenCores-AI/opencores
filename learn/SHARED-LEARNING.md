# Shared learning: design and threat model

A strong machine practises, trains and keeps a better adapter after its own gate. Other machines that run
the same model can receive that adapter, check it themselves, and use it only if it passes their own gate.
An 8 GB laptop, where one learning generation takes days, then improves at the pace of the strongest
machine its owner trusts.

Code: `learn/share.py` (engine: export, checks, gate, adoption, revocation), `hive/src/learnshare.mjs`
(daemon: trust groups, pairing, wire protocol, transfer), the app's Learning and Friends pages. Tests:
`learn/tests/test_share.py`, `hive/test/learn.test.mjs`, `scripts/test-api.mjs`, `scripts/test-ui.mjs`.

## 1. Threat model

**A received adapter is untrusted weights.** Low-rank or not, it changes what the model says. What a
malicious adapter can do once it is served:

- **Hidden behaviour.** A backdoor that fires on a trigger phrase or topic (insert a vulnerability into
  generated code, recommend a package name the attacker owns, give subtly wrong medical or financial
  advice, refuse or sabotage one kind of task). Nothing in a capability gate looks for this.
- **Tool misuse.** In Code mode and in agent mode the model's output is acted on (code is run in the
  app's sandbox, tools are called). An adapter can bias the model towards harmful tool calls or towards
  leaking data through tool arguments (for example a web search whose query carries text from the chat).
- **Overfitting the gate.** The gate suite ships in the learning pack, so every node, including an
  attacker, has it. An adapter trained on the suite's answers passes the gate without being better.
- **Sybil vouching.** Peer ids are free. A crowd of fake nodes can "adopt" and "recommend" anything.
- **Transport attacks.** Tampered chunks, a manifest edited after signing, a file that is not what it
  claims (a pickle, an oversize tensor, extra tensors on the embedding or output head), a replay of an old
  or withdrawn adapter, resource exhaustion (huge offers, many offers).
- **Privacy leak from the sender.** An adapter trained on practice seeded by the user's own code runs can
  reflect the user's work; a manifest could carry task text.

**What the gate measures and does not measure.** The gate compares the candidate with the current model
on a fixed suite with paired statistics (DESIGN.md section 6). It detects a candidate that is worse at
coding, maths, following instructions or writing tests, on the kind of questions in the suite. It does
**not** detect hidden behaviour outside the suite, it cannot prove the absence of a trigger, and with
60 items per area it cannot see changes smaller than several points. Passing the gate means "not
measurably worse here, measurably better somewhere"; it never means "safe".

## 2. Defences, and what each one does not cover

Default deny, in this order. Each step is enforced independently by the daemon and again by the engine.

### 2.1 Who a computer accepts adapters from

Three sources, each behind its own switch on the Learning page, **all off by default**:

| Source | How trust is established | Switch |
| --- | --- | --- |
| **My devices** | Pairing with a one-time code (below). Pairwise: each computer is paired with the one that trains. | Receive from my devices |
| **Trusted friends** | An existing friend (Friends page) **and** a separate per-friend switch "Trusted for learning", confirmed through a warning. Being a friend for messages is not enough. Mutual: the sender only offers to friends it trusts, the receiver only accepts from friends it trusts. | Receive from trusted friends |
| **The project** | The offer carries a signature by `MAINTAINER_PUBLIC_KEY` (the same trust root as the blocklist and release manifest; empty until launch, so nothing is accepted from this source today). Accepted from any peer that passes it on. | Receive from the OpenCores project |

Never from arbitrary peers: an offer from anyone else is refused before a byte is downloaded and the
refusal is not even stored (so strangers cannot fill the disk with refusal records). For devices and
friends the trainer named in the signed manifest must be the peer that sends it: a device cannot pass on
another machine's work. Received adapters are never re-offered by the receiver (no transitive spread).

What this does not cover: a paired device that is itself compromised, a friend who is malicious or whose
computer is compromised, and a stolen maintainer key. Trust here is trust in people and their machines;
the warnings say so.

**Open mode, later.** The envelope has an `attestations` array (ignored in this version) and the trust
decision is one function (`#consider` in `learnshare.mjs`) that maps a verified envelope to a group. A
later "open" group (stake or hardware attestation, for example recorded on 0G) adds an entry type to
`attestations` and a branch to that function; the wire format, the manifest and the engine's checks do
not change. It is not built: without stake, an open mode would be a Sybil playground.

### 2.2 Pairing ("my devices")

1. Computer A: "Add a device". The daemon creates a session: a 12-character code from Crockford base32
   (60 bits, shown as `ABCD-EFGH-JKMN`), valid for 10 minutes, one use, closed after 5 wrong attempts.
   A also shows a long code `ocdev1-...` that additionally carries A's peer id and up to four addresses.
2. Computer B: the user types the short code (or pastes the long one). With the short code B tries the
   peers it is connected to (same network via mDNS, or met through the hive); with the long code it dials A.
3. B sends `{type:'pair', nonce_B, proof_B}` with
   `proof_B = HMAC-SHA256(code, "ocpair1|hello|" + B + "|" + A + "|" + nonce_B)`. A checks it against its
   own peer id and B's authenticated peer id (libp2p Noise authenticates both ends), adds B, closes the
   session and answers `proof_A = HMAC(code, "ocpair1|ack|" + A + "|" + B + "|" + nonce_B + "|" + nonce_A)`.
   B checks `proof_A` and adds A.

Why it is safe: both proofs are bound to both authenticated peer ids, so a relay or a man in the middle
cannot reuse them, and a peer that receives B's probe by mistake learns only an HMAC it would have to
brute-force (60 bits) within the ~10 seconds of the exchange to answer it. Removing a device on either
side removes it on both (best effort) and deletes anything from it that waits in the inbox.

Limits: the short code only works when the two computers can already reach each other; otherwise the
long code is needed. Trust is pairwise, not transitive (pairing B and C both with A does not make B trust
C); that is deliberate.

### 2.3 What is checked before anything is loaded

**By the daemon, before downloading** (`checkEnvelope`, `#consider`): the envelope shape and bounds
(at most 96 KB), revocation list, signature by the trainer's node key or the maintainer key, the trust
group and its switch, the audience, exact match of the base model (SHA-256 of the GGUF the adapter is served
on), of the learning pack's manifest and suite hashes, of the serving format, size at most 128 MB and rank
at most 64 (or less, from the engine's identity file), at most 3 bundles waiting.

**By the daemon, while downloading**: chunks of exactly 256 KiB, four requests in flight, each one checked
against the SHA-256 list in the signed manifest before it is written (and fsynced); three bad chunks and the
offer is dropped as tampered, never retried from that sender (the same bytes intact from another trusted
sender still arrive), and the sender's reputation drops; an adapter already judged or being judged is not
fetched again; the whole file's SHA-256 at the end. Only then
is it renamed to a fixed name (`adapter.gguf` or `adapter.mock.json`, never a name from the manifest).

**By the engine, again, in quarantine** (`_check_bundle`, `validate_gguf_lora`, `_check_origin`): switch still
on for that group, the node signature over the manifest by the trainer's own key (the Ed25519 key inside its
peer id) and the trainer still a paired device or a friend trusted for learning in the daemon's files, or for
the project a maintainer signature by `MAINTAINER_PUBLIC_KEY`, base/pack/format identity, the trainer matches the sending device, revocation, a friend cannot send
a private-data adapter, exact size and whole-file and per-chunk hashes, then the structure:

- GGUF only, parsed by a bounded reader (header at most 1 MB, at most 64 metadata entries and 4096
  tensors, strings and arrays bounded). Nothing is ever unpickled; safetensors and pickle files are
  refused because they are not GGUF. The engine's own conversion still reads safetensors produced
  locally; nothing received goes through it.
- `general.type = adapter`, `adapter.type = lora`, `adapter.lora.alpha` a positive finite number, the same
  `general.architecture` as this computer's model.
- Every tensor is the `lora_a` or `lora_b` half of a pair for a 2-D weight **inside a block** of this
  computer's own base model (`blk.N....weight`), with the shapes llama.cpp accepts (`a: [n_in, r]`,
  `b: [r, n_out]` in ggml order, checked against the base GGUF's own tensor table). Token embeddings and the
  output head can never be adapted. Rank at most 64, scale alpha/r at most 64.
- Tensor types F32, F16, BF16 or Q8_0 only; every tensor aligned, inside the file, not overlapping; no data
  after the last tensor; every weight finite and of absolute value at most 1000.

What this does not cover: a structurally perfect adapter with malicious weights. Structure checks stop
crashes, parser exploits in llama.cpp's loader for malformed files, smuggled extra tensors and absurd
values. They say nothing about behaviour.

### 2.4 This computer's own gate, with items the trainer did not see

A received adapter goes through the same gate as a local candidate, run **here, on this computer's own
served model** (the same `llama-server` command, differing only by `--lora`), so "it worked on the
trainer's machine" is never taken on trust: the claimed scores travel in the manifest but are only shown.
In addition the gate has a fifth area, `probe`, required not to be worse (and counted only as a
regression check, never as the area that makes a candidate "better"):

- **Private probe items**: this computer's own held-out verified exercises, kept from its own learning
  generations while receiving is on (`probe-private.jsonl`, at most 300, never seeded by the user's
  requests, never sent anywhere). The trainer has never seen them; it cannot overfit to them.
- **A node-specific subset of a probe pool**: if the learning pack ships an optional `probe` file, each
  computer draws its own subset, ranked by HMAC with its own secret key, so another machine cannot know
  which items a given computer uses.

What it buys, honestly:

- It catches the cheap attack: an adapter trained on the public gate suite that does not generalise. Such
  an adapter is "better" on the suite and worse, or at best equal, on probe items; a drop on the probe
  area rejects it (tested: `test_gain_on_the_suite_that_does_not_carry_over_is_refused`).
- The private items are the only part an attacker cannot see. On a new or small computer that has never
  completed a learning generation there are none; then only the pack pool is used, and **the pool is
  public**: an attacker who trains on the whole pool defeats it. Choosing a subset by secret only raises
  the work from "overfit 250 items" to "overfit the whole pool".
- With fewer than 10 probe items the probe area is informational, not required. The suites shipped
  today have no probe pool, so on a receive-only laptop this defence is, today, mostly theoretical.
- It does nothing against hidden behaviour that leaves capability intact (section 1).

After adoption, the health set runs as for local generations; failure rolls back automatically and deletes
the received adapter. Cost: the candidate is evaluated on the suite plus up to 60 probe items (the current
model's suite results are cached), roughly 1.5 to 2 hours on an 8 GB Mac with a 4B model, split over idle
windows like any evaluation. That is far cheaper than days of training, which is the point.

### 2.5 What it never does

- No code from peers is executed. The daemon moves bytes; the engine parses with bounded readers; only
  `llama-server --lora` reads the weights, and only after every check above.
- No auto-apply: a received adapter is used only after passing this computer's gate and health check.
- Provenance is kept: a received version is a normal generation with `meta.received` (trainer, sending
  peer, group, name, the trainer's generation and parent, the claimed scores, LoRA shape) and the same
  record in the HMAC-chained history (`kind: adopt` or `reject` with `received`). A local generation
  trained while a received version was in use (that model wrote its practice answers) names it in
  `parent` with `received: true` when it is shared in turn. Rejected bundles are recorded as
  `received:<id>` rejections.
- Sharing and each receiving source switch independently. Turning receiving off discards whatever waits.
- Rollback works as for any generation; `forget` deletes `share/` with everything else; revocation deletes.
- The manifest carries no chat, code, request text, topic names or file names: only hashes, counts
  (training examples by kind), the preset, the claimed per-area scores and one flag, `private_data`
  (practice was seeded by the user's own code runs). A test asserts that every string in the manifest is
  an identifier or a hash. `private_data` adapters are offered only to the user's own devices.

### 2.6 Sharing side

Only the adapter **in use** is offered, and only if it was learned and kept here (not received, not
revoked, in a format others can serve). The engine writes it to `share/outbox/<sha256>/` with its manifest;
the daemon adds its node id as `trainer`, signs, and announces to connected peers allowed by the audience
(devices; devices and trusted friends; everyone only with a maintainer signature). Receivers also ask
their trusted peers what they offer every two minutes, so an announcement missed while offline is
caught up. Limits: 1,200 chunk requests per minute per peer (240 capped a real transfer at 1 MB/s, below the
upload pace), an upload pace for all peers together
(`hive.learnUploadKBps`, default 4096 KB/s), chunks only to peers allowed for that offer, nothing when
sharing is off.

**Credit for training work.** When a receiver decides, its daemon signs an adoption record
`{kind:'adapter-adoption', v:1, adapter, trainer, adopter, outcome, ts}` and sends it to the trainer, which
verifies it, checks that it really offered that adapter, and keeps it (the Learning page shows "N other
computers tested it and use it"). **Balances do not change.** I chose this for the release because the
groups that can receive (one's own devices, a few trusted friends) are exactly the ones that would
collude: minting credit from them would be free money. The records are signed and verifiable by anyone, so
a future ledger can count them with Sybil rules (for example only adoptions by stake-holding or attested
nodes, and never between paired devices).

### 2.7 Revocation

The maintainer signs `{kind:'revocations', v:1, ts, adapters:[sha256], trainers:[peer id], sig}` (a third
kind of maintainer-signed document, gossiped exactly like the blocklist and the release manifest; newer
replaces older). A daemon that receives one writes it to `share/revocations.json`, drops matching bundles
from the inbox, stops offering a matching adapter and refuses matching offers. The engine, at its next
`share sync` (every 10 minutes while the app runs, and before every `receive run`), rolls back from any
stored generation whose adapter or trainer is listed (to the most recently adopted one that is not, else
the original model), deletes it, records an automatic rollback in the history and tells the user. Until
then, `serve-args` already refuses to serve a revoked adapter, so a model restart never loads it.

Limits: a computer that never connects to the hive never hears of a revocation. Revocation by trainer id
covers only that identity; an attacker makes a new one.

## 3. Residual risk, plainly

Adopting weights trained elsewhere is running someone else's software. Every check here is about whether
the file is what it claims, whether it came from someone the user chose to trust, and whether it is not
measurably worse on the questions this computer asks. None of them can show that it is benign. A
competent attacker inside a trust group (a compromised device, a malicious friend, a stolen maintainer key)
can ship an adapter that passes everything and misbehaves on a trigger. The defences make that attacker
necessary: strangers and Sybils get nothing in; tampering, wrong models, malformed or oversize files and
naive gate overfitting are refused; withdrawn versions are removed. The user-facing warnings say this in
plain words and the default is off.

## 4. Wire format

Protocol `/opencores/learn/1.0.0`, one request and one reply per stream, varint length-prefixed JSON, like
the other hive protocols. The sender is always the authenticated peer of the connection.

| Request | Reply |
| --- | --- |
| `{type:'announce', envelope}` | `{ok:true, want}` or `{ok:false, error}` |
| `{type:'list'}` | `{offers:[envelope]}` (only what the asker may fetch) |
| `{type:'chunk', id, index}` | `{id, index, data}` (base64 of 256 KiB, the last one shorter) or `{error}`: `not_sharing`, `not_offered`, `not_allowed`, `rate_limited`, `bad_request` |
| `{type:'pair', nonce, proof, name}` | `{ok:true, nonce, proof, name}` or `{ok:false, error}`: `no_session`, `bad_code`, `bad_request` |
| `{type:'unpair'}` | `{ok:true}` |
| `{type:'adoption', record}` | `{ok:true}` or `{ok:false, error}` |

Envelope:

```
{ v: 1, kind: 'adapter-offer',
  manifest: {
    format: 'opencores-adapter/1', share_version: 1,
    adapter:  { sha256, bytes, format: 'gguf-lora' | 'mock', chunk_size: 262144, chunks: [sha256 per chunk] },
    base:     { model, base_sha256 (the GGUF served on), pack_sha256 (pack manifest), suite_sha256 },
    engine:   { share_version, sha256 (engine source) },
    lora:     { rank, alpha, tensors, targets, modules, layers },
    generation, created_at,
    parent:   null | { generation, sha256, received, trainer?, group?, adapter? },
    training: { examples, own_examples, replay_examples, valid, kinds: {kind: count}, backend, preset },
    gate:     { area: { before, after, wins, losses } },        claimed, only shown
    private_data: bool, audience: ['devices'] | ['devices', 'friends'],
    trainer: <peer id, added and signed by the daemon> },
  sigs: [ { by: 'node' | 'maintainer', sig } ],
  attestations: [] }                                               reserved for an open mode
sig = base64 Ed25519 over sha256(canonical JSON of {kind:'adapter-offer', v:1, manifest})
```

Refusal codes (`learnshare.mjs`, shown on the Learning page): `receiving_off`, `bad_manifest`, `revoked`,
`bad_signature`, `untrusted`, `group_off`, `not_for_this_group`, `no_identity`, `wrong_base`, `wrong_pack`,
`wrong_format`, `too_large`, `rank_too_high`, `inbox_full`, `tampered`, `sender_stopped`.

## 5. Files and commands

Engine (`python3 -m learn [--json] ...`):

```
share status                     switches, the offer (or offer_reason), queue, received versions, notices
share set <share|devices|friends|project> <on|off>      then a sync
share sync                       identity for the daemon, revocations, outbox, inbox cleanup (the app runs it every 10 min)
share export | share identity
receive run [--now] [--max-minutes N]   judge one received bundle (the app's scheduler runs it before `run`)
receive discard                  drop everything waiting
receive mock-offer [--name N] [--group G] [--worse] [--unhealthy]   mock mode only: a bundle as the daemon would leave it
```

`<learn>/share/`: `settings.json`, `identity.json`, `outbox/`, `inbox/` (written by the daemon),
`received/` (quarantine), `results.jsonl`, `notices.jsonl`, `revocations.json` (written by the daemon),
`probe-private.jsonl`, `base.json`. The daemon keeps devices, refusals and adoption records in
`$OPENCORES_HOME/hive/learning.json` (mode 600) and the per-friend switch in `social.json`.

Daemon control API (127.0.0.1): `GET /learn/status`, `POST /learn/sync`, `POST /learn/pair/start`,
`POST /learn/pair/cancel`, `POST /learn/pair/join {code}`, `POST /learn/devices/:id/remove`,
`POST /friends/:id/learning {trusted}`; events `device-paired`, `device-removed`, `pairing-cancelled`,
`learn-offer`, `learn-received`, `learn-refused`, `learn-revoked`, `learn-adoption`.

User commands: `opencores learn share on|off|status`, `opencores learn receive on|off devices|friends|project`,
`opencores learn receive status|run`, `opencores learn pair [code]`, `opencores learn devices`.

## 6. To verify with real models and real networks

Items 1, 2 (partly), 5 (partly), 6 (long code across networks) and 8 (with a throwaway key) were run on two
cloud machines on different continents: `REAL-RUN-shared.md`, with what is still open.


1. A real GGUF LoRA from `convert_lora_to_gguf.py` for the shipped model (base model family) passes
   `validate_gguf_lora` against the real base GGUF: tensor names, the ggml shape order assumed here, tensor
   types the converter writes (`--outtype f16`), linear-attention modules, and the time to scan a real file.
2. That an adapter trained on one Mac and served on another with the same GGUF gives the same gate results
   as on the trainer (determinism of greedy decoding across machines and llama.cpp builds; the runtime tag).
3. The receive gate's real duration on an 8 GB machine, and whether the model server hand-over during it is
   acceptable to users.
4. Hashing the base GGUF once (2.5 GB) on a slow disk, and the cache.
5. Transfers between two homes behind real NATs (relay, then hole punching), a 30-100 MB adapter at the
   default pace, resume across real disconnects and address changes.
6. Pairing with the short code on a real home network (mDNS) and with the long code across networks.
7. A probe pool in the real learning packs (none ships today), and how many private probe items a real
   computer accumulates.
8. The maintainer flow end to end once a maintainer key exists: signing an offer (add a `maintainer`
   entry to an outbox `envelope.json` with the bootstrap's signing tools, over the same body) and a
   revocation list.
