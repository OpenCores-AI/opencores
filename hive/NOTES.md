# OpenCores hive daemon 0.2: notes for the maintainer

The hive is a peer-to-peer network where a machine that is idle answers
questions for other users with its local model. This directory is
self-contained: its own `package.json`, its own `node_modules`, no imports from
the app. The public bootstrap/relay server and the maintainer tools live in the
sibling folder `opencores-bootstrap/`.

Three rules everything else follows:

1. **A peer job is one text completion and nothing else.** The daemon never
   executes code, never calls tools, never reads files and never fetches
   anything from the web on behalf of a peer. The prompt goes to the local model
   as a single user message with no `tools` field; only the text comes back.
2. **Answers are suggestions.** A signature proves who sent an answer, never
   that it is right. Every answer is marked `unverified` until the app reports
   its own local check, and the daemon never marks anything as training data.
3. **Questions are visible to the peers that receive them.** There is no
   cryptographic privacy. The daemon scrubs obvious personal data first; that
   reduces exposure, it does not remove it.

Contents: [Files](#files) · [Install, start, stop](#install-start-stop) ·
[Config](#config) · [App integration](#app-integration) ·
[Connectivity](#connectivity-without-a-public-ip) · [Protocols](#protocols) ·
[Credits](#credits-receipts-and-fake-nodes) · [Privacy](#privacy-of-questions) ·
[Telemetry](#telemetry) · [Friends](#friends-messages-buzz) ·
[Updates](#updates) · [Prepared, not enabled](#prepared-not-enabled) ·
[Threat model](#threat-model-as-it-really-is) · [Tests](#tests) ·
[Not built](#what-is-not-built)

## Files

```
hive/
  package.json, package-lock.json   pinned dependencies (libp2p 3.5.1), no native modules
  src/daemon.mjs        entry point: control API + hive, pid file, signals
  src/constants.mjs     THE place for network defaults: bootstrap list, maintainer key, registry URL
  src/config.mjs        config.json reading and atomic writes
  src/hive.mjs          lending, asking, discovery, connectivity, glue
  src/protocol.mjs      libp2p node and the wire protocols
  src/control.mjs       HTTP control API on 127.0.0.1
  src/identity.mjs      Ed25519 key file and every signature format
  src/receipts.mjs      signed receipts and the credit rules
  src/collusion.mjs     collusion signals (same file as opencores-bootstrap/bin/lib/collusion.mjs)
  src/reputation.mjs    local scores and blocklist
  src/signed.mjs        maintainer-signed blocklist and release manifest
  src/redact.mjs        scrubbing of outgoing prompts
  src/social.mjs        friends, messages, buzz
  src/telemetry.mjs     hardware snapshot, benchmark, heartbeat
  src/ledger.mjs        local event log (ledger.jsonl)
  src/ledger-adapter.mjs, src/plan.mjs   prepared, not enabled
  bin/bootstrap.mjs     minimal local bootstrap/relay (production one: opencores-bootstrap/)
  test/hive.test.mjs    end-to-end and unit tests (npm test)
  test/nat/             Linux NAT lab, NOT RUN
```

Files the daemon writes, all under `$OPENCORES_HOME/hive/`, mode 600:
`identity.key`, `ledger.jsonl`, `receipts.jsonl`, `reputation.json`,
`social.json`, `signed-docs.json`, `perf.json`, `update-check.json`. Plus
`$OPENCORES_HOME/hive.pid` and its edits to `config.json`.

## Install, start, stop

```
cd hive && npm ci          # Node 22+, no build step
node hive/src/daemon.mjs   # foreground, logs to stdout/stderr
```

| Variable | Meaning |
| --- | --- |
| `OPENCORES_HOME` | Directory with `config.json` (default `~/.opencores`) |
| `OPENCORES_MAINTAINER_PUBKEY` | Overrides the maintainer public key constant. For tests and development |

- Pid: the daemon writes `$OPENCORES_HOME/hive.pid` once it is up and removes
  it on SIGTERM/SIGINT.
- Log: redirect output to `$OPENCORES_HOME/logs/hive.log`. Prompts, answers and
  messages are never logged.
- One daemon per control port: a second start exits with code 1.
- Stop with SIGTERM: closes connections, flushes its files, exits 0 (forced
  after 8 s).

Lines for the bash CLI (`APP_DIR` = the `opencores-app` directory):

```bash
OC_HOME="${OPENCORES_HOME:-$HOME/.opencores}"
HIVE_PID="$OC_HOME/hive.pid"
HIVE_LOG="$OC_HOME/logs/hive.log"
HIVE_PORT="$(node -e 'try{const c=JSON.parse(require("fs").readFileSync(process.argv[1]+"/config.json","utf8"));console.log(c.hive&&c.hive.controlPort||8792)}catch{console.log(8792)}' "$OC_HOME")"
HIVE_API="http://127.0.0.1:$HIVE_PORT"

hive_running() { [ -f "$HIVE_PID" ] && kill -0 "$(cat "$HIVE_PID")" 2>/dev/null; }

hive_start() {
  hive_running && { echo "hive already running (pid $(cat "$HIVE_PID"))"; return 0; }
  [ -d "$APP_DIR/hive/node_modules" ] || (cd "$APP_DIR/hive" && npm ci --omit=dev)
  mkdir -p "$OC_HOME/logs"
  OPENCORES_HOME="$OC_HOME" nohup node "$APP_DIR/hive/src/daemon.mjs" >>"$HIVE_LOG" 2>&1 &
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    curl -fsS "$HIVE_API/status" >/dev/null 2>&1 && { echo "hive started"; return 0; }
    sleep 0.5
  done
  echo "hive did not start, see $HIVE_LOG"; return 1
}

hive_stop() {
  hive_running || { echo "hive not running"; rm -f "$HIVE_PID"; return 0; }
  kill "$(cat "$HIVE_PID")"
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do hive_running || break; sleep 0.5; done
  hive_running && kill -9 "$(cat "$HIVE_PID")"
  rm -f "$HIVE_PID"; echo "hive stopped"
}

hive_status() { curl -fsS "$HIVE_API/status" || echo "hive not running"; }
```

`opencores update` is in [Updates](#updates).

## Config

Read from `config.json`; every field may be absent. The daemon checks the
file's modification time every 5 s and applies `hive.enabled`, `hive.lend`,
`hive.name`, the telemetry and update fields without a restart. Ports,
bootstrap list, mdns, relay and reachability need a restart. Writes made by the
daemon re-read the file, change one field, and go through a temp file plus
rename; everything else is kept. A file that is not valid JSON is never
overwritten (the call fails with HTTP 500).

| Field | Default | Meaning |
| --- | --- | --- |
| `modelBaseUrl` | `http://127.0.0.1:8791/v1` | Local OpenAI-compatible server |
| `modelName` | `core` | Model name sent to it |
| `hive.enabled` | `true` | Off = the libp2p node is stopped: no dialing, no listening, no protocol |
| `hive.lend` | `true` | Off = connected and able to ask, every peer job refused |
| `hive.bootstrap` | `DEFAULT_BOOTSTRAP` (the origin at 35.209.242.47) | Multiaddrs to dial and keep connected. A non-empty array replaces the constant; `[]` (what the app and installer write) means the constant; `hive.defaultBootstrap: false` means none |
| `hive.listenPort` | `8793` | TCP port for peers (random port if taken) |
| `hive.controlPort` | `8792` | Control API port on 127.0.0.1 |
| `hive.name` | `""` | Node name, 3 to 24 chars (letters, digits, space, `.`, `-`, `_`). Not unique |
| `hive.mdns` | `true` | Local network discovery |
| `hive.upnp` | `true` | Ask the home router for a port mapping (UPnP/NAT-PMP) |
| `hive.relay` | `true` | Reserve slots on relays among connected peers |
| `hive.serveRelay` | `true` | When publicly reachable, act as a limited relay for others |
| `hive.reachability` | `auto` | `auto` (AutoNAT decides), `public` (I know I am reachable), `private` |
| `hive.directListen` | `true` | `false` = open no TCP port; reachable only through relays |
| `hive.announce` | `[]` | Extra multiaddrs to announce (a forwarded port) |
| `hive.wsPort` | `0` | Also listen on WebSockets on this port |
| `hive.idleSeconds` | `60` | How long after `POST /busy` the machine counts as in use |
| `hive.idleLoadCheck` | `true` | Refuse peer jobs while the 1-minute load average is at or above the CPU count |
| `hive.rateLimitPerMinute` | `6` | Peer jobs accepted per remote peer per minute |
| `hive.maxPeers` | `32` | Stop dialing discovered peers above this many connections |
| `hive.spotCheckRate` | `0.1` | Share of asks followed by a checkable test job |
| `hive.scrub` | `true` | Scrub personal data from outgoing prompts |
| `telemetry.enabled` | `true` | Heartbeats (only sent if a registry URL exists) |
| `telemetry.registryUrl` | `DEFAULT_REGISTRY_URL` (empty today) | Registry base URL |
| `telemetry.shareReceipts` | `true` | Send a rolling sample of receipts with the heartbeat |
| `telemetry.intervalSec`, `telemetry.benchmark` | `300`, `true` | For tests |
| `update.repoUrl` | `""` | Repository whose tags are checked once a day |
| `update.auto` | `false` | Whether the CLI should be run automatically on an update |
| `ledger.backend` | `local` | Only `local` works |
| `plan` | `free` | Read, shown, does nothing |

Defaults the maintainer fills in live in one file, `src/constants.mjs`:
`DEFAULT_BOOTSTRAP`, `MAINTAINER_PUBLIC_KEY`, `DEFAULT_REGISTRY_URL`. All
three are empty today, which means: no public bootstrap (local network only),
no blocklist or release manifest accepted, no heartbeat sent.

## App integration

`http://127.0.0.1:<controlPort>`, loopback only. A `Host` header that is not
`127.0.0.1`, `localhost` or `[::1]` gets 403, and so does a non-loopback
`Origin`. Loopback origins get CORS headers. No token: any local process can
use it. Errors are `{error: "code"}` with a 4xx/5xx status. All times are epoch
milliseconds. Round 1 shapes are unchanged; everything marked (new) is an
addition.

### Hive

| Call | Result |
| --- | --- |
| `GET /status` | `{enabled, lend, peerId, peers, listenAddrs, jobsAsked, jobsServed, credits, version, connections, busy}` plus (new) `name`, `path` (`direct`/`punched`/`relay`/`none`: how others reach this node), `reachable`, `servingRelay`, `creditsEarned`, `creditsSpent`, `updateAvailable`, `upgradeRequired`, `plan`, `ledgerBackend` |
| `POST /enabled {enabled}`, `POST /lend {lend}` | The new status |
| `POST /busy` | `{ok:true}`. Call it whenever the user talks to the local model |
| `POST /ask {prompt, peers?=3, maxTokens?=512, timeoutSec?}` plus (new) `scrub?=true`, `to?:[peerId]` (only these peers). Without `timeoutSec` the wait is the job's scaled limit (`src/limits.mjs`) plus 20 s, at most 600 | `{id}` plus (new) `redactions:[{type, placeholder, count}]`, `deadline` (ms). 400 no prompt, 413 over 8000 chars, 409 `disabled` |
| `GET /jobs/:id` | `{id, status, asked, answers:[{peer, text, ms, valid}], error?, refused, createdAt}` plus (new) `sentPrompt` (what left the machine, scrubbed), `redactions`, and per answer `model`, `tokens`, `path`, `unverified`, `verdict`, `usableForTraining` (always false) |
| (new) `POST /jobs/:id/verdict {peer, accepted, reason?}` | `{ok, peer, accepted, score}`. The app's own check of an answer. Once per answer (409 after). Feeds reputation, written to the ledger |
| `GET /peers` | `[{peerId, addrs, lastSeen, served, connected, hive, relayed}]` plus (new) `path` (`direct`/`punched`/`relay`/null), `rttMs`, `score` |

`status` is `done` when at least one answer has a valid signature, else `failed`
with `error` = `no_peers`, `no_answers`, `no_valid_answers`, `timeout` (also when every
asked peer ran out of time). `refused[].error` is `stalled` (no new token within
`hive.jobStallSeconds`) or `timeout` (over the job's overall limit) for a peer that was too slow.
`asked` is how many peers were asked so far. `answers[].ms` is the asker's
measured time from submit to answer.

### Credits, reputation, blocklist (new)

| Call | Result |
| --- | --- |
| `GET /receipts?since=<ms>` | `{peerId, summary:{credits, pending, earned, spent, receiptsHeld, receiptsCounted, receiptsIssued, rejected:{reason:n}}, receipts:[{role:"issued"|"held", receipt, meta?}]}` |
| `GET /reputation` | `{peers:[{peerId, score, counts, blocked, blockedUntil?, manual?, reason?, offences}], collusion:{zeroValuePeers, peers:[{peerId, trust, signals}]}, networkBlocklist:{ts, peers}|null}` |
| `POST /block {peerId, hours?, reason?}` | `{ok, blocked:true}`. No `hours` = until unblocked |
| `POST /unblock {peerId}` | `{ok, blocked:false}` |
| `POST /spotcheck {peer}` | `{peer, checked, passed}`: run a spot check now |

### Profile, telemetry, updates, plan (new)

| Call | Result |
| --- | --- |
| `POST /profile {name}` | The new status. 400 `invalid_name`. `""` clears it |
| `GET /telemetry` | `{enabled, registryUrl, active, intervalSec, lastSentAt, lastStatus, lastError, shareReceipts, lastReceipts, payload, preview}`. `payload` is exactly the last heartbeat body sent (null if none); `preview` is what the next one would contain |
| `POST /telemetry {enabled?, shareReceipts?}` | Same view |
| `GET /update` | `{current, latest, updateAvailable, signed, upgradeRequired, manifest, repoTag, commitMatches, auto, command}` |
| `GET /plan` | `{plan, effective:"free", features:[{id, description, plan, wanted, active:false}]}` |

### Friends, messages, buzz (new)

| Call | Result |
| --- | --- |
| `GET /friends` | `[{peerId, name, state, online, since, lastSeen, path}]`, `state` = `friend`/`incoming`/`outgoing`/`blocked` |
| `POST /friends/invite` | `{code, peerId}`: a copyable `oc1-...` string (peer id, up to 4 address hints, name) |
| `POST /friends/add {code}` or `{peerId}` | The friend entry (`outgoing`, or `friend` if they had already asked) |
| `POST /friends/:peerId/accept` | The friend entry. 404 `no_request` |
| `POST /friends/:peerId/decline`, `/remove`, `/block` | `{ok:true}` |
| `GET /messages?peer=&since=` | `[{id, peer, dir:"in"|"out", text, ts, status}]`, `status` = `queued`/`delivered`/`received`/`failed`/`expired` |
| `POST /messages {peer, text}` | The message. 403 `not_friends`, 413 over 2000 chars |
| `POST /buzz {peer}` | `{ok:true}`. 429 `{error:"cooldown", retryAfterMs}`, 409 `offline`, 403 `not_friends` |
| `GET /events` | Server-sent events, below |

### Events (`GET /events`, SSE)

Each event is `event: <type>` and `data: <json>` (always with `ts`). A comment
line `: ping` every 25 s keeps the connection open.

| Event | Data |
| --- | --- |
| `message` | `{id, peer, name, text}` |
| `message-status` | `{id, peer, status}` (a queued message was delivered or failed) |
| `buzz` | `{peer, name}` |
| `friend-request` | `{peerId, name}` |
| `friend-accepted`, `friend-declined`, `friend-removed` | `{peerId, name?}` |
| `friend-online`, `friend-offline` | `{peerId, name}` |
| `update-available` | `{current, latest, signed, upgradeRequired, auto, notes}` |
| `peer-blocked` | `{peerId, hours, trust, signals}` (automatic block for collusion signals) |

What the app should do: call `POST /busy` on every local chat; show answers as
unverified opinions with the peer and `path`; run its own check and report it
with `/jobs/:id/verdict`; show `redactions` next to the question; say near the
input box that hive questions are read by other people's machines; on
`update-available` with `signed:true` offer `opencores update` (or run it when
`auto` is true); never feed a peer answer to a tool-using agent as trusted
input.

## Connectivity without a public IP

No "lattice" project was found on this machine (the home directory was searched
by name and for NAT traversal code, read-only), so there was nothing to compare
against. What is built uses libp2p's own blocks, checked against the installed
versions:

| Block | Package | What it does here |
| --- | --- | --- |
| AutoNAT | `@libp2p/autonat` 3.0.32 | Other peers dial us back; a public address is only announced once confirmed. `reachable` in `/status` |
| UPnP / NAT-PMP | `@libp2p/upnp-nat` 4.0.32 | Asks the home router to forward the listen port (`hive.upnp`) |
| Identify + identify push | `@libp2p/identify` | Learn the address others see for us; tell peers when ours change |
| Circuit relay v2 | `@libp2p/circuit-relay-v2` 4.2.17 | Client: two relay slots, renewed by the library 5 minutes before they expire. Server: on the bootstrap node and on reachable daemons |
| DCUtR | `@libp2p/dcutr` 3.0.32 | Hole punching: upgrades a relayed connection to a direct one when both NATs allow it |

Connection order for any peer: **direct, then hole-punched, then relay.**
The daemon dials a peer's direct addresses first (6 s). If that fails it dials
its relayed addresses (15 s); DCUtR then tries, on its own, to punch a direct
connection and the relayed one is dropped if it succeeds. `/peers[].path`
says which one is in use. For friends, the daemon additionally tries every
relay it is connected to.

**Daemons relay for each other.** A daemon that is publicly reachable (AutoNAT
confirmed, or `hive.reachability: "public"`) restarts its libp2p node once to
add a relay server (32 slots, 10 minutes and 4 MiB per relayed connection) and
lists the peers holding a slot in its peer-exchange answers, so the network
does not depend only on the bootstrap server. Opt out with
`hive.serveRelay: false`. The one-time restart drops connections for a few
seconds.

Peer exchange (bootstrap server and daemons) lists directly reachable peers
first.

What is real and what is simulated:

- Tested on localhost with "NAT-like" daemons (no listen port, a dead address
  announced): discovery through the bootstrap, direct dial fails, relay path
  used, asks answered both ways; a reachable daemon (forced `public`) relaying
  for two unreachable ones with no bootstrap server at all; a relayed
  connection cut mid-job with the answer still delivered.
- **Not tested: AutoNAT's verdict, the UPnP mapping, and DCUtR hole punching.**
  All three need real public addresses; libp2p ignores loopback and private
  ones for them, so on one machine they never fire. `path: "punched"` has never
  been observed. UPnP was deliberately not started here because it would change
  the port mappings of the router this machine is on.
- `test/nat/run.sh` builds two NATed home networks with Linux network
  namespaces and iptables MASQUERADE (cone and symmetric variants). **It was
  not run** (written on macOS; Docker was not running). It is the next thing
  to run on a Linux VM.
- IPv4 only. No IPv6 listening.

Honest expectation: two users behind ordinary home routers will connect through
a relay as soon as a bootstrap/relay server exists; some pairs will be upgraded
to direct by DCUtR (TCP hole punching succeeds less often than UDP; libp2p here
has no QUIC transport); symmetric NATs and carrier-grade NAT stay on the relay.

## Protocols

libp2p 3.x over TCP (WebSockets for dialing; listening on request), Noise,
Yamux. Each message is a varint length prefix plus UTF-8 JSON; every exchange
is one request and one reply on a fresh stream.

### `/opencores/ask/2.0.0`: submit a job

Changed from 1.0.0, which returned the answer on the same stream and lost it
when a relay cut the connection. 1.0.0 is gone; nothing had shipped.

```
asker -> responder   {id, prompt, maxTokens, deadline, from, version}
responder -> asker   {id, accepted:true}      or      {id, error}
```

The reply is immediate. Refusals, checked in this order: `disabled`, `blocked`,
`upgrade_required` (sender older than the signed manifest's `minVersion`),
`not_lending`, `bad_request`, `prompt_too_large` (over 8000 chars), `expired`,
`duplicate`, `busy` (user active in the last `idleSeconds`, load too high, or a
job already running: one at a time), `rate_limited`. The job then runs: one
chat completion, `temperature 0.7`, `stream true` (to see progress), `max_tokens` = min(request,
1024), `chat_template_kwargs:{enable_thinking:false}`. Limits (`src/limits.mjs`, configurable
as `hive.jobStallSeconds` 60, `hive.jobMaxSeconds` 540, `hive.jobMinTokensPerSecond` 2): stopped
after 60 s without a new token (before the first token: 60 s plus the prompt's reading time at
3 tokens/s), and overall after min(asker's deadline, 30 s + prompt reading + max_tokens at 2 tokens/s,
at least 120 s, at most 540 s). A stopped job is delivered at once as `{error:"stalled"|"timeout"}`.
While it runs, a `fetch` answers `{status:"pending", tokens}` so the asker can see progress. `from` is informational; the responder uses the authenticated peer of
the connection. The asker's node name is never sent.

### `/opencores/result/1.0.0`: the answer and the receipt

```
responder -> asker   {type:"deliver", id, text, ms, model, tokens, peer, sig, workSig}   -> {ok:true}
asker -> responder   {type:"fetch", id}       -> the same answer | {id, status:"pending"} | {id, error}
asker -> responder   {type:"receipt", receipt, standing:[receipts]}   -> {ok:true} | {ok:false, error}
```

- When the answer is ready the responder dials the asker and delivers it, over
  whatever path exists at that moment, retrying (0.5 s doubling to 10 s) until
  the job deadline plus 5 minutes. Independently the asker polls with `fetch`
  (after 1.5 s, backing off to 5 s). Whichever arrives first wins. The
  responder keeps the answer in memory until fetched or expired; only the
  asker of a job can fetch it.
- `sig`: Ed25519 by the responder over `sha256(id + "|" + prompt + "|" + text)`.
  `valid` means it verifies against the peer id that was dialed.
- `workSig`: the responder's signature over its work statement
  `{jobId, asker, responder, promptHash, answerHash, tokens, ms}`. It goes into
  the receipt.
- Submitting retries three times on transport errors. Peers are asked in
  parallel; a refusal moves on to the next candidate at once. Candidates are
  ranked by reputation, then path (relayed peers lose points), then measured
  ping, then past valid answers.

Measured on localhost: the hive adds a median of 5 to 9 ms (range 4 to 31 ms
over four runs of 10 asks) to a 60 ms model call, connection already open.

### `/opencores/peers/1.0.0`: peer exchange

`{}` -> `{peers:[{id, addrs}]}`, up to 30 connected peers, 12 addresses each,
directly reachable peers first. A relay adds the address through itself for
every peer holding a slot. Called on every peer after identify and every 20 s;
up to 5 new peers are dialed per answer. No DHT.

### `/opencores/signed/1.0.0`: maintainer documents

`{kind:"blocklist"|"release"}` -> `{doc}`; `{offer: doc}` -> `{ok}`. See
[Credits](#credits-receipts-and-fake-nodes) and [Updates](#updates).

### `/opencores/social/1.0.0`

See [Friends](#friends-messages-buzz).

## Credits, receipts and fake nodes

### Receipts

After verifying an answer the asker signs a receipt and hands it to the
responder:

```
{ jobId, asker, responder, promptHash, answerHash, tokens, ms, ts, local, responderSig, sig }
```

`responderSig` is the responder's `workSig`; `sig` is the asker's signature
over the whole receipt. Both are base64 Ed25519 over `sha256(canonical JSON)`
(keys sorted), verifiable from the two peer ids alone, so **anyone can audit a
receipt without trusting either party**. Hashes only; no prompt, no answer.

The asker issues a receipt only if the answer's signature is valid and the work
statement is plausible (no more tokens than the text can hold, no more time
than the exchange took). The responder accepts one only for a job it really
served to that peer, with matching hashes. Receipts are stored in
`receipts.jsonl` and exported by `GET /receipts`.

**Credits = settled value of receipts held (served) minus receipts issued
(asked)**, floored at 0. `ledger.jsonl` remains as an event log (jobs, verdicts,
spot checks) and feeds `jobsAsked`/`jobsServed`.

### Rules for what a held receipt is worth (`RULES` in `receipts.mjs`)

| Rule | Value |
| --- | --- |
| Same network | **0.** Peers found by mDNS, seen at a private address, or at a public address in our /24 produce receipts flagged `local:true`. A household's machines can help each other; they do not mint credits (and local jobs cost the asker nothing) |
| Self | 0 |
| Minimum work | under 4 tokens, or faster than 400 tokens/s by our own measurement: 0 |
| Weight | 0.25 for a counterpart nobody vouches for, +0.15 per distinct peer whose receipt it shows us (up to 5), capped at 0.5 until its oldest voucher is a day old |
| Per pair | at most 20 credits per counterpart per day |
| Shared /24 | counterparts sharing a /24 with each other: 5 credits per day together |
| Settling | a receipt is `pending` for 24 h and only then counts |
| Bans | receipts from a peer on the signed blocklist: 0. A local block voids that peer's receipts from the 24 h before it |
| Collusion | receipts from peers flagged below: 0 |

### Reputation, spot checks, automatic blocks

Each peer has a local score from 0 to 1, starting at 0.5 (`reputation.mjs`):
valid answer +0.02, bad signature -0.2, malformed answer -0.1, same text for
different prompts -0.15, spot check passed +0.05 / failed -0.2, app verdict
accepted +0.05 / rejected -0.1, implausible work claim -0.1. Low scores are
asked last. At 0.2 or below the peer is blocked: disconnected, refused at
connection level, not asked, not served. **Blocks expire: 24 h, doubling on
each repeat (48 h, 96 h, ...)**; then the peer restarts at 0.35.

Spot check: after an ask, with probability `spotCheckRate`, one of the peers
that answered gets a second job that looks like any other and whose answer can
be checked by string comparison ("repeat this random code"). A pass is paid
with a receipt; a failure is not.

### Collusion signals (`COLLUSION` in `collusion.mjs`, one documented block)

Computed by every node over the receipts it issued, holds, and was shown as
vouchers, and by the maintainer over receipts from the whole network:

| Signal | Meaning | Default threshold | Weight |
| --- | --- | --- | --- |
| `reciprocity` (soft) | two peers mostly serving each other | 10+ receipts, each direction 25%+, 80%+ of a peer's activity | 0.15 |
| `closed_cluster` (soft) | 3 to 6 peers whose receipts stay inside the set | 20+ internal, 90%+ internal | 0.2 |
| `regular_timing` | machine-regular gaps | 8+ receipts, std/mean under 5% | 0.3 |
| `burst` | more than the rate limit allows | 8 for one pair in 60 s | 0.3 |
| `duplicate_prompts` | same prompt hash | 5 times for one pair | 0.3 |
| `canned_answers` | one answer hash for different prompts | 3 prompts | 0.3 |
| `identical_fingerprint` | same size and duration | 80% of 8+ receipts | 0.2 |
| `too_fast` | more tokens than the time allows | 3 receipts over 400 tokens/s | 0.4 |

Trust = 1 minus the weights (soft signals together take at most 0.35). Soft
signals make the receipts between those peers worth zero and **never block by
themselves**: two friends who help each other a lot end with zero-value
receipts, not a ban. Trust under 0.5 (which needs hard signals) zeroes the
peer's receipts and blocks it, with the same doubling. Receipts older than a
peer's last block are not counted against it again. Window: 30 days.

### Network-wide blocklist

`{kind:"blocklist", v:1, ts, peers:[...], sig}` signed by the maintainer key.
The bootstrap server serves it, daemons fetch it on connect and every 10
minutes, pass newer copies on to their peers, and refuse the listed peer ids
entirely. Unsigned, altered, badly signed or older documents are ignored.
While `MAINTAINER_PUBLIC_KEY` is empty, every list is ignored.

How a ban is produced: daemons send a rolling sample of receipts to the
registry (see [Telemetry](#telemetry)); the maintainer runs
`opencores-bootstrap/bin/audit-receipts.mjs` on the collected dump, which
verifies both signatures of every receipt, computes the same signals
network-wide and writes a report with the evidence per peer and a proposed
blocklist; the maintainer reviews it and signs with `sign-blocklist.mjs`.
Nothing is ever signed automatically.

### What this stops, and what it does not

Stops or makes unprofitable: a single machine or household minting credits;
receipts for work that was not done (both signatures are needed, and each side
only signs what it saw); two nodes trading scripted jobs at volume; lazy nodes
returning boilerplate; a ban arriving after the fact (unsettled credits are
voided).

Does not stop:

- **Patient, low-volume collusion across different networks.** Two or more
  people on different ISPs who trade a few plausible jobs a day, with varied
  prompts and real model output, look exactly like friends who use the hive.
  They earn up to the caps. The soft signals only zero them when the pattern is
  heavy.
- **Sybils.** Peer ids are free. Vouchers and timestamps are self-declared by
  the colluders. A patient attacker can age many identities.
- **A node editing its own files.** Credits are computed locally from local
  files. The rules are a pure function over signed receipts precisely so a
  future shared ledger can recompute them; until then a balance is a claim.
- Local detection sees only a node's own receipts and the vouchers shown to it;
  the network-wide view exists only in the maintainer's audit, which depends on
  nodes sharing receipts.
- A cluster linked to the rest of the network by one busy pair is not seen as
  closed. Six or fewer honest peers who only know each other look like a closed
  cluster (zero value, no ban).

**The real fix is stake or verified identity enforced by a shared ledger.**
That is planned with the ledger and is not built. Until then nothing of value
should be handed out for credits.

## Privacy of questions

- Before a prompt leaves, `redact.mjs` replaces: email addresses `[EMAIL]`,
  phone numbers `[PHONE]`, IPv4/IPv6 addresses `[IP]`, home directories
  (`/Users/x`, `/home/x`, `C:\Users\x`) `[HOME]`, private key blocks
  `[PRIVATE_KEY]`, and API-key-looking strings `[API_KEY]` (known prefixes such
  as `sk-`, `ghp_`, `AKIA`; JWTs; `Bearer ...`; `token=...`/`password: ...`;
  32+ hex or 40+ mixed characters). `/ask` returns what was replaced
  (`redactions`, types and counts, not the originals) and `/jobs/:id` shows
  `sentPrompt`. `scrub:false` on a request, or `hive.scrub:false`, turns it
  off.
- It is pattern matching. It misses names, street addresses, secrets in plain
  words, anything unusual; and it has false positives (a version like
  `1.2.3.4` becomes `[IP]`). It lowers exposure. It is not privacy.
- A job carries the asker's peer id and version, never its node name.
- Responders do not log or store prompt or answer text: the ledger and receipts
  hold sha256 hashes, answers wait in memory only. A test asserts that a marker
  string from a prompt appears in no file and no log line of the responders or
  the asker. (A malicious responder running other software can of course keep
  whatever it receives.)
- Peers see each other's IP address and peer id.

## Telemetry

Heartbeat every 5 minutes to `<telemetry.registryUrl>/v1/heartbeat` (HTTPS;
plain HTTP only for localhost), only when `telemetry.enabled` is true and a
registry URL is set. It is separate from `hive.enabled`: a node with the hive
off still reports unless telemetry is off. `DEFAULT_REGISTRY_URL` is empty
today, so nothing is sent.

Body (`POST /v1/heartbeat`, `content-type: application/json`):

```
{ v:1, peerId, ts, version, name,
  hive:  { enabled, lend, peers, path },
  hw:    { os, arch, cpu, cores, ramGb, gpu },
  model: { name, sizeGb },
  perf:  { tokPerSec },
  load:  { load1, busy },
  stats: { jobsServed, jobsAsked, credits, uptimeSec },
  sig }
```

`sig` = base64 Ed25519, by the node's identity key, over
`sha256(canonical JSON of the body without sig)` (object keys sorted
recursively, no whitespace). Verify with the public key inside `peerId`.

| Field | Why |
| --- | --- |
| `peerId`, `ts`, `sig` | Identify the node, order the reports, prove who sent them |
| `version` | See how fast updates spread; know when `minVersion` is safe to raise |
| `name` | The user's chosen tag for the explorer. null if unset |
| `hive.enabled`, `lend` | How many nodes are in the network and how many lend |
| `hive.peers`, `path` | Network health: are nodes finding peers; direct, punched, relay or none |
| `hw.os`, `arch`, `cpu`, `cores`, `ramGb`, `gpu` | What hardware the model has to run on. `os` is platform and kernel release; `gpu` is the Apple chip or the first `nvidia-smi` line, else null |
| `model.name`, `sizeGb` | Which model and quantization size is deployed. The size comes from the model server's `/v1/models` (or a `modelPath` in config); the file name is never sent |
| `perf.tokPerSec` | The node's capacity: a fixed short prompt (64 tokens) run against the local model at start and at most once a day, never while a job or the user is active |
| `load.load1`, `busy` | Is the capacity actually available |
| `stats.*` | Activity and uptime |

Not in it, asserted by a test: prompts, chat data, file names, paths, user
name, host name. The registry does see the sender's IP address.

Receipts for the audit, only if `telemetry.shareReceipts` is true (default):
after a heartbeat, receipts not sent before (up to 50, oldest first) go to
`POST <registryUrl>/v1/receipts`:

```
{ peerId, ts, receipts: [ { jobId, asker, responder, promptHash, answerHash,
                            tokens, ms, ts, local, responderSig, sig }, ... ], sig }
```

Same signing rule as the heartbeat. Hashes and signatures only. A 2xx answer
marks them as sent; anything else and they are sent again next time. Note the
body has a `ts` field in addition to what was specified, so a captured batch
cannot be replayed later as new.

## Friends, messages, buzz

Protocol `/opencores/social/1.0.0`, messages `{type, ...}` answered by
`{ok:true}` or `{ok:false, error}`; the sender is the authenticated peer:

| Type | Fields | Rule |
| --- | --- | --- |
| `friend-request` | `name, addrs` | Stored as `incoming`. If we had asked them too, both become friends |
| `friend-accept` | `name` | Only for a request we sent |
| `friend-decline`, `friend-remove` | | |
| `hello` | `name` | Name update between friends on connect |
| `message` | `id, text, ts, sig` | Friends only; 2000 chars; 30 per minute per peer; `sig` over `{id, from, to, text, ts}` by the sender, so a stored message stays attributable |
| `buzz` | `ts` | Friends only; one per 30 s per friend, enforced on both sides |

Invite code: `oc1-` + base64url of `{p: peerId, a: [up to 4 multiaddrs], n: name}`.
It contains the node's addresses (relayed ones first when it is not publicly
reachable), so treat it like a phone number. Adding by bare peer id works when
the peer can be found (connected, or reachable through a common relay).

Outgoing messages are queued and retried every 15 s and whenever the friend
connects, for 7 days, then marked `expired`. Buzzes are not queued. Friends are
kept connected (stored addresses, then every relay we are on). Blocking a
friend also puts the peer on the local blocklist. State is one file,
`social.json` (mode 600, last 2000 messages, message text in clear: it is the
user's own conversation).

Limits: both must be online at the same time for delivery; there is no server
mailbox. A friend whose addresses all changed and who shares no relay with us
is not found until they reconnect to a common peer. Messages are encrypted in
transit (Noise, end to end even through a relay) but not at rest.

## Updates

- Release manifest `{kind:"release", version, minVersion, notes, repo, tag,
  commit, ts, sig}`, signed by the maintainer key
  (`opencores-bootstrap/bin/sign-release.mjs`), served by the bootstrap server
  and passed from peer to peer like the blocklist, so nodes hear of a release
  without the central server.
- Second source: `update.repoUrl`. For `https://github.com/<owner>/<repo>` the
  daemon reads the tags from the GitHub API; any other URL must return a JSON
  array of `{name, commit:{sha}}`. At most once a day (kept across restarts).
  It is unsigned and only a hint: `GET /update` reports it with `signed:false`.
- On a newer version the daemon emits `update-available` and reports it in
  `GET /update`. **It never downloads or runs anything.** `update.auto` is only
  passed along (`auto` in the event and in `/update`) for the app or CLI to act
  on; the daemon does not start the CLI itself. That is a deliberate reading of
  "only changes whether the CLI is invoked automatically": invoking it is the
  app's job.
- Peers older than the manifest's `minVersion` are refused by the ask protocol
  (`upgrade_required`), and a node that is itself too old shows
  `upgradeRequired`.

`opencores update` for the CLI (untested fragment; assumes `APP_DIR` is a git
clone of the repository in the manifest):

```bash
hive_update() {
  info="$(curl -fsS "$HIVE_API/update")" || { echo "hive not running"; return 1; }
  read -r SIGNED TAG COMMIT REPO <<EOF2
$(printf '%s' "$info" | node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{const u=JSON.parse(s),m=u.manifest||{};console.log(u.signed&&u.updateAvailable?"yes":"no",m.tag||"-",m.commit||"-",m.repo||"-")})')
EOF2
  [ "$SIGNED" = yes ] || { echo "no signed update available"; return 0; }
  cd "$APP_DIR" || return 1
  git fetch --tags "$REPO" "refs/tags/$TAG:refs/tags/$TAG" || return 1
  # The tag must point at exactly the commit the maintainer signed.
  [ "$(git rev-parse "refs/tags/$TAG^{commit}")" = "$COMMIT" ] || { echo "tag $TAG is not commit $COMMIT: refusing"; return 1; }
  git checkout --detach "$TAG" || return 1
  npm ci && (cd hive && npm ci --omit=dev) || return 1
  hive_stop; hive_start
}
```

A manifest's `commit` must therefore be the full SHA of the tag's commit.

## Shared learning (new)

`src/learnshare.mjs`, protocol `/opencores/learn/1.0.0`: adapter offers, chunked transfer with resume,
device pairing with a one-time code, adoption records, and a third maintainer-signed document kind,
`revocations`. Default deny: offers are accepted only from paired devices, friends marked "trusted for
learning" (`POST /friends/:id/learning {trusted}`, a separate per-friend switch) and maintainer-signed
offers, each only when the user switched that source on (switches live in the engine's
`learn/share/settings.json`). The daemon checks signature, group, base model and pack identity, size,
rank and every chunk's hash, and leaves the bytes in `learn/share/inbox/`; it never parses or loads
weights. The engine then checks the file's structure and runs its own gate (`learn/share.py`). Credit:
signed adoption records only, balances unchanged. Config: `hive.learnUploadKBps` (default 4096). Design,
threat model, wire format, control API and events: `learn/SHARED-LEARNING.md`. Tests:
`test/learn.test.mjs` (11 tests, about 90 s).

## Prepared, not enabled

- `ledger-adapter.mjs`: interface `publishReceiptBatch(receipts)`,
  `attestNode(profile)`, `readBalance(peerId)`. `LocalLedgerAdapter` is in use
  (receipts stay in `receipts.jsonl`). `ZeroGAdapter` is a stub whose methods
  throw "not enabled"; it talks to nothing. `ledger.backend` other than `local`
  logs a warning and uses local.
- `plan.mjs`: `features(plan)` lists what Pro would unlock (priority in the
  queue, larger fan-out, a private relay, more concurrent jobs). `plan` is read
  and shown; every feature has `active:false` and everything behaves as free.

## Threat model as it really is

What a remote peer can do to a lender: make the local model generate text (at
most 1024 tokens per job, one job at a time, 6 jobs a minute per peer id, at most
540 s per job (60 s without progress ends it), only while idle and lending); choose the prompt (injection attempts
have nothing to act on: no tools, files or network); create many peer ids to
multiply the per-peer limit (one job at a time still holds); hold connections
and streams up to libp2p's limits; if we serve as a relay, use up to 32 slots
of bandwidth within the per-connection limits.

What it cannot do: run code, call tools, read files, make us fetch URLs, reach
the control API, read our chats or keys, forge an answer or a receipt in
someone else's name, fetch an answer meant for another asker, message us
without being an accepted friend.

What a malicious responder can do to an asker: return any text (wrong,
misleading, or prompt injection aimed at whatever consumes it); lie about
`model`; read and keep the scrubbed prompt; answer slowly or never. The
signature proves the sender, nothing else.

Other honest limits: the control API has no authentication beyond loopback and
header checks; mDNS joins any OpenCores daemon on the same network (set
`hive.mdns:false` on shared networks); addresses learned by peer exchange are
dialed (5 per answer, with backoff), so a hostile peer can cause a few outbound
connection attempts; a hostile bootstrap server can hide peers or hand out its
own, but cannot read relayed traffic, forge signed documents or forge answers;
whoever holds the maintainer key can ban any peer and announce any "update"
(the CLI still only installs a tag whose commit matches); friends see when you
are online.

## Tests

`cd hive && npm test`: 41 tests (30 in `hive.test.mjs`, 11 in `learn.test.mjs`), about 2.5 minutes. `cd opencores-bootstrap && npm
test`: 10 tests, about 30 s. Real daemon processes on localhost with temporary
`OPENCORES_HOME`s and random ports, a mock model server, mock registry and
tag servers; mDNS and UPnP off. Everything started is stopped and removed.

Simulated, not real: NAT (no listen port plus dead announced address), public
reachability (forced by config), the model (a mock with a delay), the registry.

Not tested at all: AutoNAT, UPnP, DCUtR hole punching, real NATs, internet
peers, mDNS between two machines, a real `llama-server` (including the
benchmark's `timings` field and `/v1/models` size), `nvidia-smi` detection,
the GitHub tags API (only a local JSON endpoint), the `opencores update`
fragment, `test/nat/run.sh`, Linux (everything ran on macOS arm64, Node
22.11), many peers, long uptime, the 7-day message expiry and 24 h settling in
real time (only through the pure functions with a given clock).

## What is NOT built

- No shared ledger, chain or consensus; no payments or token; no 0G
  integration (a stub that throws). Credits are a local number.
- No stake, no verified identity: Sybil resistance is limited to the rules
  above.
- No verification of answers by execution, re-running or voting. `valid` is
  the signature; `verdict` is whatever the app's own check says.
- No public bootstrap server deployed, no maintainer key generated, no
  registry: the three constants are empty.
- No DHT, no QUIC/WebRTC transport, no IPv6.
- No mailbox for offline friends, no group chats, no message encryption at
  rest, no read receipts.
- No automatic installation of updates by the daemon.
- No content filter on prompts or answers.
- No streaming of answers; jobs and pending answers do not survive a restart.
- No authentication on the control API beyond loopback binding.
