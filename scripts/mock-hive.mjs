#!/usr/bin/env node
// A mock of the hive daemon's local control API, for development and tests of the app side.
// It follows hive/src/control.mjs; it does no networking and keeps everything in memory.
//
//   node scripts/mock-hive.mjs             # listens on 127.0.0.1:8792
//   MOCK_HIVE_PORT=9001 node scripts/mock-hive.mjs
//   MOCK_BUZZ_COOLDOWN_MS=2000             # shorter buzz cooldown for tests (default 30000)
//
// Questions: POST /ask answers arrive 250 ms apart, two valid and one invalid. An email
// address in the prompt is redacted. A prompt containing "hivefail" makes the job fail; "hivetimeout"
// makes the third peer time out (refused with "stalled") instead of answering.
// Friends: POST /friends/add with any code adds a friend who accepts after 400 ms and is
// online, unless the code contains "offline". A message to an online friend is delivered and
// answered with "echo: ..." after 400 ms; to an offline friend it stays queued.
// Test helpers: GET /__asks, /__verdicts, /__busy; POST /__event {type, data} emits an event;
// POST /__update {...} sets what GET /update returns; POST /__friend {...} adds a friend row.
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";

const port = Number(process.env.MOCK_HIVE_PORT || 8792);
const BUZZ_COOLDOWN = Number(process.env.MOCK_BUZZ_COOLDOWN_MS || 30_000);
const state = { enabled: true, lend: true, jobsAsked: 0, name: "", telemetry: true, busy: 0 };
const jobs = new Map();
const asks = [];
const verdicts = [];
const listeners = new Set();
const friends = new Map();
const messages = [];
const buzzOut = new Map();
const blocked = new Map();
const PEERS = ["12D3KooWMockPeerAlpha0000000000000000000000000001", "12D3KooWMockPeerBravo0000000000000000000000000002", "12D3KooWMockPeerCharlie00000000000000000000000003"];
const SELF = "12D3KooWMockSelf0000000000000000000000000000000000";
let update = { current: "0.1.0", latest: "0.1.0", updateAvailable: false, signed: false, upgradeRequired: false, manifest: null, repoTag: null, commitMatches: null, auto: false, command: "opencores update" };

const emit = (type, data) => {
  for (const res of listeners) res.write(`event: ${type}\ndata: ${JSON.stringify({ ts: Date.now(), ...data })}\n\n`);
};
const friendView = (peerId, f) => ({ peerId, name: f.name, state: f.state, online: f.online, since: f.since, lastSeen: f.online ? Date.now() : f.lastSeen || null, path: f.online ? "direct" : null, learnTrusted: f.state === "friend" && f.learnTrusted === true });

// Shared learning (hive/src/learnshare.mjs): devices paired with a code, trusted friends, no transfers.
// The short code "ABCD-EFGH-JKMN" (in any case, with or without dashes) pairs "Mock laptop"; others are wrong.
const devices = new Map();
let pairing = null;
const MOCK_CODE = "ABCDEFGHJKMN";
function learnStatus() {
  const home = process.env.OPENCORES_HOME;
  let switches = { share: false, receive: { devices: false, friends: false, project: false } };
  try {
    const s = JSON.parse(fs.readFileSync(path.join(home, "learn", "share", "settings.json"), "utf8"));
    switches = { share: s.share === true, receive: { devices: s.receive?.devices === true, friends: s.receive?.friends === true, project: s.receive?.project === true } };
  } catch {}
  return {
    switches,
    identity: null,
    devices: [...devices].map(([peerId, d]) => ({ peerId, name: d.name, pairedAt: d.pairedAt, online: true })),
    trustedFriends: [...friends].filter(([, f]) => f.learnTrusted).map(([id]) => id),
    pairing: pairing && pairing.expiresAt > Date.now() ? { expiresAt: pairing.expiresAt } : null,
    offer: null,
    transfers: [],
    refused: [],
    adoptions: { issued: 0, held: 0 },
    stats: { chunksServed: 0, bytesServed: 0, chunksFetched: 0 },
  };
}
const messageView = (m) => ({ id: m.id, peer: m.peer, dir: m.dir, text: m.text, ts: m.ts, status: m.status });

function answersFor(prompt) {
  const code = /Current code/.test(prompt);
  return [
    { peer: PEERS[0], valid: true, text: code ? 'The raise is the problem. Use this:\n\n```python\nprint("fixed by hive")\n```' : `Peer answer one to: ${prompt.slice(0, 60)}` },
    { peer: PEERS[1], valid: true, text: code ? "Remove the line that raises the error." : `Peer answer two to: ${prompt.slice(0, 60)}` },
    { peer: PEERS[2], valid: false, text: "zzzz not a real answer" },
  ];
}

function status() {
  return {
    enabled: state.enabled,
    lend: state.lend,
    peerId: SELF,
    peers: state.enabled ? PEERS.length : 0,
    listenAddrs: ["/ip4/127.0.0.1/tcp/8793"],
    jobsAsked: state.jobsAsked,
    jobsServed: 2,
    credits: 5,
    version: "mock-0.1",
    connections: state.enabled ? PEERS.length + 1 : 0,
    busy: false,
    name: state.name,
    path: "relay",
    reachable: false,
    updateAvailable: update.updateAvailable,
  };
}

function telemetryView() {
  const payload = { v: 1, peerId: SELF, ts: Date.now(), version: "mock-0.1", name: state.name || null, hive: { enabled: state.enabled, lend: state.lend, peers: 3, path: "relay" }, hw: { os: "mockOS 1.0", arch: "arm64", cpu: "Mock CPU", cores: 8, ramGb: 8, gpu: null }, stats: { jobsServed: 2, jobsAsked: state.jobsAsked, credits: 5, uptimeSec: 120 } };
  return { enabled: state.telemetry, registryUrl: "https://registry.example", active: state.telemetry, intervalSec: 300, lastSentAt: state.telemetry ? Date.now() - 60_000 : null, lastStatus: state.telemetry ? 200 : null, lastError: null, payload: state.telemetry ? payload : null, preview: payload };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const send = (status, data) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(data));
  };
  let body = {};
  if (req.method === "POST") {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    try {
      body = JSON.parse(raw || "{}");
    } catch {
      return send(400, { error: "invalid_json" });
    }
  }
  const route = `${req.method} ${url.pathname}`;

  if (route === "GET /status") return send(200, status());
  if (route === "GET /learn/status") return send(200, learnStatus());
  if (route === "POST /learn/sync") return send(200, learnStatus());
  if (route === "POST /learn/pair/start") {
    pairing = { expiresAt: Date.now() + 600_000 };
    return send(200, { code: "ABCD-EFGH-JKMN", longCode: "ocdev1-mock-" + SELF.slice(-6), expiresAt: pairing.expiresAt });
  }
  if (route === "POST /learn/pair/cancel") {
    pairing = null;
    return send(200, { ok: true });
  }
  if (route === "POST /learn/pair/join") {
    const code = String(body.code || "").toUpperCase().replace(/[\s-]/g, "");
    if (code.length !== 12) return send(400, { error: "invalid_code" });
    if (code !== MOCK_CODE) return send(403, { error: "bad_code" });
    const peerId = "12D3KooWMockLaptop000000000000000000000000000000001";
    devices.set(peerId, { name: "Mock laptop", pairedAt: Date.now() });
    return send(200, { ok: true, device: { peerId, name: "Mock laptop", pairedAt: Date.now(), online: true } });
  }
  const removeDevice = route.match(/^POST \/learn\/devices\/([\w.-]+)\/remove$/);
  if (removeDevice) {
    if (!devices.delete(removeDevice[1])) return send(404, { error: "not_found" });
    return send(200, { ok: true });
  }
  const trust = route.match(/^POST \/friends\/([\w.-]+)\/learning$/);
  if (trust) {
    const f = friends.get(trust[1]);
    if (f?.state !== "friend") return send(403, { error: "not_friends" });
    if (typeof body.trusted !== "boolean") return send(400, { error: "trusted_must_be_boolean" });
    f.learnTrusted = body.trusted;
    return send(200, friendView(trust[1], f));
  }
  if (route === "POST /enabled") {
    state.enabled = body.enabled === true;
    return send(200, status());
  }
  if (route === "POST /lend") {
    state.lend = body.lend === true;
    return send(200, status());
  }
  if (route === "POST /busy") {
    state.busy++;
    return send(200, { ok: true });
  }
  if (route === "POST /profile") {
    if (typeof body.name !== "string" || !/^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,22}[\p{L}\p{N}]$/u.test(body.name.trim())) return send(400, { error: "invalid_name" });
    state.name = body.name.trim();
    return send(200, status());
  }
  if (route === "GET /peers")
    return send(200, state.enabled ? PEERS.map((peerId, i) => ({ peerId, addrs: [`/ip4/10.0.0.${i + 2}/tcp/8793`], lastSeen: Date.now() - i * 4000, served: i, connected: true, hive: true, relayed: i === 2 })) : []);

  // Questions
  if (route === "POST /ask") {
    if (!state.enabled) return send(409, { error: "disabled" });
    if (typeof body.prompt !== "string" || !body.prompt) return send(400, { error: "prompt_required" });
    let count = 0;
    const sentPrompt = body.prompt.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, () => (count++, "[email]"));
    const redactions = count ? [{ type: "email", placeholder: "[email]", count }] : [];
    asks.push({ ...body, sentPrompt });
    state.jobsAsked++;
    const id = "job" + state.jobsAsked;
    const job = { id, status: "pending", asked: Math.min(body.peers ?? 3, 3), answers: [], refused: [], createdAt: Date.now(), sentPrompt };
    jobs.set(id, job);
    if (/hivefail/.test(body.prompt)) {
      setTimeout(() => Object.assign(job, { status: "failed", error: "no_answers" }), 300);
    } else {
      const slowPeer = /hivetimeout/.test(body.prompt);
      if (slowPeer) setTimeout(() => job.refused.push({ peer: PEERS[2], error: "stalled" }), 400);
      answersFor(sentPrompt)
        .slice(0, slowPeer ? Math.min(job.asked, 2) : job.asked)
        .forEach((a, i, all) =>
          setTimeout(() => {
            job.answers.push({ ...a, ms: 250 * (i + 1) });
            if (i === all.length - 1) job.status = "done";
          }, 250 * (i + 1))
        );
    }
    return send(200, { id, redactions, deadline: Date.now() + 60_000 });
  }
  const verdict = route.match(/^POST \/jobs\/([\w.-]+)\/verdict$/);
  if (verdict) {
    const job = jobs.get(verdict[1]);
    if (!job) return send(404, { error: "not_found" });
    if (typeof body.accepted !== "boolean") return send(400, { error: "accepted_must_be_boolean" });
    verdicts.push({ id: job.id, peer: body.peer, accepted: body.accepted, reason: body.reason });
    return send(200, { ok: true, peer: body.peer, accepted: body.accepted, score: body.accepted ? 1 : -1 });
  }
  const jobMatch = route.match(/^GET \/jobs\/([\w.-]+)$/);
  if (jobMatch) {
    const job = jobs.get(jobMatch[1]);
    return job ? send(200, job) : send(404, { error: "not_found" });
  }

  // Reputation and blocking
  if (route === "GET /reputation")
    return send(200, {
      peers: [
        { peerId: PEERS[0], score: 4, counts: { accepted: 4, rejected: 0 }, blocked: false, updated: Date.now() },
        { peerId: PEERS[2], score: -3, counts: { accepted: 0, rejected: 3 }, blocked: false, updated: Date.now() },
        ...[...blocked].map(([peerId, reason]) => ({ peerId, score: -10, counts: {}, blocked: true, blockedUntil: null, manual: true, reason, updated: Date.now() })),
      ],
      networkBlocklist: null,
    });
  if (route === "POST /block" || route === "POST /unblock") {
    if (typeof body.peerId !== "string" || body.peerId.length < 40) return send(400, { error: "peerId_required" });
    if (route === "POST /block") blocked.set(body.peerId, "blocked by user");
    else blocked.delete(body.peerId);
    return send(200, { ok: true, blocked: blocked.has(body.peerId) });
  }

  // Telemetry and updates
  if (route === "GET /telemetry") return send(200, telemetryView());
  if (route === "POST /telemetry") {
    if (typeof body.enabled !== "boolean") return send(400, { error: "enabled_must_be_boolean" });
    state.telemetry = body.enabled;
    return send(200, telemetryView());
  }
  if (route === "GET /update") return send(200, update);

  // Friends, messages, buzz
  if (route === "GET /friends") return send(200, [...friends].map(([id, f]) => friendView(id, f)));
  if (route === "POST /friends/invite") return send(200, { code: "oc1-mock-invite-" + SELF.slice(-6), peerId: SELF });
  if (route === "POST /friends/add") {
    const code = String(body.code || body.peerId || "");
    if (code.length < 6) return send(400, { error: "bad_invite" });
    const peerId = "12D3KooWFriend" + Buffer.from(code).toString("hex").slice(0, 34).padEnd(34, "0");
    const offline = /offline/i.test(code);
    friends.set(peerId, { name: offline ? "Offline Olga" : "Friendly Fede", state: "outgoing", online: false, since: Date.now() });
    if (!offline)
      setTimeout(() => {
        const f = friends.get(peerId);
        if (!f) return;
        Object.assign(f, { state: "friend", online: true });
        emit("friend-accepted", { peerId, name: f.name });
        emit("friend-online", { peerId, name: f.name });
      }, 400);
    else setTimeout(() => friends.get(peerId) && (friends.get(peerId).state = "friend"), 400);
    return send(200, { ok: true, peerId, state: "outgoing" });
  }
  const friendAction = route.match(/^POST \/friends\/([\w.-]+)\/(accept|decline|remove|block)$/);
  if (friendAction) {
    const [, peerId, action] = friendAction;
    const f = friends.get(peerId);
    if (!f) return send(404, { error: "not_found" });
    if (action === "accept") Object.assign(f, { state: "friend", online: true });
    else if (action === "block") f.state = "blocked";
    else friends.delete(peerId);
    return send(200, { ok: true });
  }
  if (route === "GET /messages") {
    const peer = url.searchParams.get("peer");
    const since = Number(url.searchParams.get("since") || 0);
    return send(200, messages.filter((m) => (!peer || m.peer === peer) && m.ts > since).map(messageView));
  }
  if (route === "POST /messages") {
    const f = friends.get(String(body.peer));
    if (f?.state !== "friend") return send(403, { error: "not_friends" });
    if (typeof body.text !== "string" || !body.text.trim()) return send(400, { error: "text_required" });
    const m = { id: randomUUID(), peer: body.peer, dir: "out", text: body.text, ts: Date.now(), status: f.online ? "delivered" : "queued" };
    messages.push(m);
    if (f.online)
      setTimeout(() => {
        const reply = { id: randomUUID(), peer: body.peer, dir: "in", text: `echo: ${body.text}`, ts: Date.now(), status: "delivered" };
        messages.push(reply);
        emit("message", { id: reply.id, peer: reply.peer, name: f.name, text: reply.text });
      }, 400);
    return send(200, messageView(m));
  }
  if (route === "POST /buzz") {
    const f = friends.get(String(body.peer));
    if (f?.state !== "friend") return send(403, { error: "not_friends" });
    const wait = BUZZ_COOLDOWN - (Date.now() - (buzzOut.get(body.peer) ?? 0));
    if (wait > 0) return send(429, { error: "cooldown", retryAfterMs: wait });
    if (!f.online) return send(409, { error: "offline" });
    buzzOut.set(body.peer, Date.now());
    return send(200, { ok: true });
  }
  if (route === "GET /events") {
    res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-store", connection: "keep-alive" });
    res.write(": connected\n\n");
    listeners.add(res);
    req.on("close", () => listeners.delete(res));
    return;
  }

  // Test helpers
  if (route === "GET /__asks") return send(200, asks);
  if (route === "GET /__verdicts") return send(200, verdicts);
  if (route === "GET /__busy") return send(200, { count: state.busy });
  if (route === "POST /__event") {
    if (body.type === "message" && body.data?.peer) messages.push({ id: body.data.id || randomUUID(), peer: body.data.peer, dir: "in", text: String(body.data.text || ""), ts: Date.now(), status: "delivered" });
    if (body.type === "friend-request" && body.data?.peerId) friends.set(body.data.peerId, { name: body.data.name || "", state: "incoming", online: false, since: Date.now() });
    emit(String(body.type), body.data || {});
    return send(200, { ok: true, listeners: listeners.size });
  }
  if (route === "POST /__update") {
    update = { ...update, ...body };
    if (update.updateAvailable) emit("update-available", { current: update.current, latest: update.latest, signed: update.signed, upgradeRequired: update.upgradeRequired, auto: update.auto, notes: update.manifest?.notes });
    return send(200, update);
  }
  if (route === "POST /__friend") {
    friends.set(body.peerId, { name: body.name || "", state: body.state || "friend", online: body.online === true, since: Date.now() });
    return send(200, { ok: true });
  }
  send(404, { error: "not_found" });
});

server.listen(port, "127.0.0.1", () => console.log(`mock hive listening on http://127.0.0.1:${port}`));
