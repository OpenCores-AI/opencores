// The app against two REAL hive daemons (hive/src/daemon.mjs) on this machine, with temporary
// homes and mock models: ask the hive, friends, messages and Buzz, all through the app's own
// routes. Daemon A shares its OPENCORES_HOME with the app, as in a real install; daemon B is
// the other person. mDNS and UPnP are off; nothing leaves 127.0.0.1.
//   npm run build && npm run test:hive-real        (needs `npm ci` in hive/)
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cleanupAll, freePort, onCleanup, startDaemon, startMockModel, waitFor } from "../hive/test/helpers.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function launch(args, env) {
  const child = spawn(process.execPath, args, { cwd: ROOT, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"], detached: true });
  let out = "";
  child.stdout.on("data", (d) => (out += d));
  child.stderr.on("data", (d) => (out += d));
  onCleanup(async () => {
    if (child.exitCode !== null) return;
    const gone = new Promise((r) => child.once("exit", r));
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {}
    await Promise.race([gone, sleep(3000)]);
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {}
  });
  return { child, log: () => out };
}

const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push(true);
    console.log(`ok    ${name}`);
  } catch (err) {
    results.push(false);
    console.log(`FAIL  ${name}\n      ${String(err?.message || err).split("\n").join("\n      ")}`);
  }
}

try {
  // Models: the hive's mock answers peer jobs ("answer from b: ..."); the app's mock streams chat.
  const hiveModel = await startMockModel();
  const appModelPort = await freePort();
  launch(["scripts/mock-model.mjs"], { MOCK_PORT: String(appModelPort) });
  await waitFor(() => fetch(`http://127.0.0.1:${appModelPort}/v1/models`).then((r) => r.ok), { what: "the app's mock model" });

  const a = await startDaemon("a", { modelPort: hiveModel.port, extraConfig: { modelBaseUrl: `http://127.0.0.1:${appModelPort}/v1`, apiKey: "oc-real-test", hive: { name: "Alice node" } }, hive: { name: "Alice node" } });
  const b = await startDaemon("b", { modelPort: hiveModel.port, hive: { name: "Bob node", bootstrap: [await a.addr()] } });
  await waitFor(async () => (await a.get("/status")).peers >= 1 && (await b.get("/status")).peers >= 1, { what: "the daemons to connect" });
  const aId = (await a.get("/status")).peerId;
  const bId = (await b.get("/status")).peerId;

  const appPort = await freePort();
  const app = launch([path.join("node_modules", "next", "dist", "bin", "next"), "start", "-H", "127.0.0.1", "-p", String(appPort)], {
    OPENCORES_HOME: a.home,
    OPENCORES_SKIP_LOCAL_LOOKUP: "1",
  });
  const APP = `http://127.0.0.1:${appPort}`;
  await waitFor(() => fetch(`${APP}/api/lock`).then((r) => r.ok), { what: "the app", timeout: 30_000 });
  const call = async (method, url, body) => {
    const res = await fetch(APP + url, { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text();
    let data = text;
    try {
      data = JSON.parse(text);
    } catch {}
    return { status: res.status, data };
  };
  // The chat refuses requests until the Terms, Usage Policy and disclaimer are accepted.
  await call("POST", "/api/legal", { accept: true, versions: (await call("GET", "/api/legal")).data.versions });

  // The app's own event stream, as the browser reads it.
  const appEvents = [];
  const controller = new AbortController();
  onCleanup(() => controller.abort());
  fetch(`${APP}/api/hive/events`, { signal: controller.signal })
    .then(async (res) => {
      let buf = "";
      for await (const chunk of res.body) {
        buf += Buffer.from(chunk).toString("utf8");
        let i;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const block = buf.slice(0, i);
          buf = buf.slice(i + 2);
          const type = /^event: (.+)$/m.exec(block)?.[1];
          const data = /^data: (.+)$/m.exec(block)?.[1];
          if (type) appEvents.push({ type, data: data ? JSON.parse(data) : null });
        }
      }
    })
    .catch(() => {});

  await test("status through the app: the real daemon, with its name and path", async () => {
    const s = (await call("GET", "/api/hive/status")).data;
    assert.equal(s.peerId, aId);
    assert.equal(s.name, "Alice node");
    assert.ok(s.peers >= 1);
    assert.ok(["direct", "punched", "relay", "none"].includes(s.path), s.path);
  });

  await test('ask: "Ask the hive" in a chat gets the answer of the other machine; /busy is called', async () => {
    const chat = (await call("POST", "/api/chats", {})).data.id;
    const res = await fetch(`${APP}/api/chats/${chat}/messages`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ content: "which knot holds best when wet", hive: true }) });
    const text = await res.text();
    const done = text
      .split("\n\n")
      .map((l) => l.replace(/^data: /, ""))
      .filter(Boolean)
      .map((l) => JSON.parse(l))
      .find((e) => e.type === "done").message;
    const note = done.meta.hive[0];
    assert.equal(note.reason, "user");
    assert.equal(note.error, undefined, JSON.stringify(note));
    const fromB = note.answers.find((x) => x.peer === bId);
    assert.ok(fromB?.valid, "B answered with a valid signature: " + JSON.stringify(note.answers));
    assert.match(fromB.text, /^answer from b: /);
    assert.equal(done.content, "Final answer written from the hive suggestions.");
    assert.ok(hiveModel.requests.some((r) => r.name === "b" && JSON.stringify(r.body).includes("which knot holds best when wet")));
    assert.ok(!hiveModel.requests.some((r) => r.name === "a"), "A did not answer its own question");
    assert.equal((await a.get("/status")).busy, true, "the app told the daemon the user is busy");
  });

  await test("friends: invite code from B, added in the app, accepted by B, online", async () => {
    const { body: invite } = await b.post("/friends/invite");
    assert.match(invite.code, /^oc1-/);
    const added = await call("POST", "/api/hive/friends/add", { code: invite.code });
    assert.equal(added.status, 200, JSON.stringify(added.data));
    await waitFor(async () => (await b.get("/friends")).some((f) => f.peerId === aId && f.state === "incoming"), { what: "B to see the request" });
    assert.equal((await b.post(`/friends/${aId}/accept`)).status, 200);
    await waitFor(async () => (await call("GET", "/api/hive/friends")).data.some((f) => f.peerId === bId && f.state === "friend" && f.online), { what: "A to see B as an online friend" });
    const friend = (await call("GET", "/api/hive/friends")).data.find((f) => f.peerId === bId);
    assert.equal(friend.name, "Bob node");
  });

  await test("messages: both directions, and the app's event stream carries the incoming one", async () => {
    const sent = await call("POST", "/api/hive/messages", { peer: bId, text: "hello from the app" });
    assert.equal(sent.status, 200, JSON.stringify(sent.data));
    await waitFor(async () => (await b.get(`/messages?peer=${aId}`)).some((m) => m.dir === "in" && m.text === "hello from the app"), { what: "B to receive the message" });
    await b.post("/messages", { peer: aId, text: "hi back from b" });
    await waitFor(async () => (await call("GET", `/api/hive/messages?peer=${bId}`)).data.some((m) => m.dir === "in" && m.text === "hi back from b"), { what: "the app to show the reply" });
    await waitFor(() => appEvents.some((e) => e.type === "message" && e.data.text === "hi back from b"), { what: "a message event in the app" });
  });

  await test("buzz: delivered once, then the 30 s cooldown", async () => {
    const first = await call("POST", "/api/hive/buzz", { peer: bId });
    assert.equal(first.status, 200, JSON.stringify(first.data));
    const second = await call("POST", "/api/hive/buzz", { peer: bId });
    assert.equal(second.status, 429);
    assert.equal(second.data.error, "cooldown");
    assert.ok(second.data.retryAfterMs > 20_000);
    // B buzzes back: the app's event stream gets it (the browser shakes and plays the sound).
    assert.equal((await b.post("/buzz", { peer: aId })).status, 200);
    await waitFor(() => appEvents.some((e) => e.type === "buzz" && e.data.peer === bId), { what: "a buzz event in the app" });
  });

  await test("block and remove from the app", async () => {
    assert.equal((await call("POST", `/api/hive/friends/${bId}/block`, {})).status, 200);
    await waitFor(async () => (await call("GET", "/api/hive/friends")).data.some((f) => f.peerId === bId && f.state === "blocked"), { what: "B blocked" });
    const rep = (await call("GET", "/api/hive/reputation")).data;
    assert.ok(rep.peers.some((p) => p.peerId === bId && p.blocked), "blocking a friend also blocks the peer");
    assert.equal((await call("POST", "/api/hive/unblock", { peerId: bId })).status, 200);
  });

  if (results.some((r) => !r)) console.log("--- app log ---\n" + app.log().slice(-3000));
} finally {
  await cleanupAll();
}

const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed} of ${results.length} real-daemon checks passed.`);
process.exit(failed ? 1 : 0);
