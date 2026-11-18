// End-to-end tests: real daemon processes on localhost, a mock model server,
// explicit bootstrap addresses (mDNS is switched off).
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { loadConfig, updateHiveConfig } from '../src/config.mjs'
import { hostAllowed, originAllowed } from '../src/control.mjs'
import { signAnswer, signObject, verifyAnswer, verifyObjectByPeer, verifyRecord } from '../src/identity.mjs'
import { ASK_PROTOCOL, RESULT_PROTOCOL, SIGNED_PROTOCOL, SOCIAL_PROTOCOL, askPeer, request as wire, serve } from '../src/protocol.mjs'
import { RULES, scoreHeld, verifyReceipt } from '../src/receipts.mjs'
import { scrub } from '../src/redact.mjs'
import { features } from '../src/plan.mjs'
import { ZeroGAdapter, createLedgerAdapter } from '../src/ledger-adapter.mjs'
import { compareVersions } from '../src/signed.mjs'
import { generateKeyPair } from '@libp2p/crypto/keys'
import http from 'node:http'
import { HIVE_DIR, MODEL_DELAY_MS, askAndFetch, cleanupAll, onCleanup, openEvents, rawRequest, readTree, sleep, startDaemon, startMockModel, startRawPeer, waitFor } from './helpers.mjs'

let model, a, b, c
const ids = {}

const request = (from, prompt, extra = {}) => ({ id: randomUUID(), prompt, maxTokens: 64, deadline: Date.now() + 20_000, from, version: '0.2.0', ...extra })
const peersOf = (job) => job.answers.map((x) => x.peer).sort()

before(async () => {
  model = await startMockModel()
  // A is the hub: B and C only know A's address and must find each other through it.
  a = await startDaemon('a', {
    modelPort: model.port,
    hive: { rateLimitPerMinute: undefined }, // default: 6 per minute
    extraConfig: { theme: 'dark', nested: { keep: [1, 2, 3] } }
  })
  const bootstrap = [await a.addr()]
  b = await startDaemon('b', { modelPort: model.port, hive: { bootstrap } })
  c = await startDaemon('c', {
    modelPort: model.port,
    hive: { bootstrap, idleSeconds: 1, customHiveField: 'stay' },
    extraConfig: { apiKeys: { something: 'secret-value' }, theme: 'light' }
  })
  for (const d of [a, b, c]) ids[d.name] = (await d.get('/status')).peerId
})

after(async () => {
  await cleanupAll()
})

test('status has the contract fields and the three daemons find each other', async () => {
  for (const d of [a, b, c]) {
    await waitFor(async () => (await d.get('/status')).peers === 2, { what: `${d.name} to see 2 peers` })
  }
  const s = await a.get('/status')
  for (const key of ['enabled', 'lend', 'peerId', 'peers', 'listenAddrs', 'jobsAsked', 'jobsServed', 'credits', 'version']) {
    assert.ok(key in s, `status.${key} missing`)
  }
  assert.equal(s.enabled, true)
  assert.equal(s.lend, true)
  assert.equal(s.jobsAsked, 0)
  assert.equal(s.jobsServed, 0)
  assert.equal(s.credits, 0)
  assert.match(s.peerId, /^12D3KooW/)
  assert.ok(s.listenAddrs.every((x) => x.endsWith(`/p2p/${s.peerId}`)))
  assert.equal(new Set(Object.values(ids)).size, 3)
})

test('identity key is private and the pid file is written', () => {
  const key = path.join(a.home, 'hive', 'identity.key')
  assert.equal(fs.statSync(key).mode & 0o777, 0o600)
  assert.equal(fs.readFileSync(path.join(a.home, 'hive.pid'), 'utf8').trim(), String(a.child.pid))
})

test('ask returns signed answers from the other peers', async () => {
  const job = await a.askAndWait({ prompt: 'What is the capital of France?', peers: 2 })
  assert.equal(job.status, 'done')
  assert.equal(job.asked, 2)
  assert.deepEqual(peersOf(job), [ids.b, ids.c].sort())
  for (const ans of job.answers) {
    assert.equal(ans.valid, true)
    assert.equal(typeof ans.ms, 'number')
    const who = ans.peer === ids.b ? 'b' : 'c'
    assert.equal(ans.text, `answer from ${who}: What is the capital of France?`)
  }
  // What the responders sent to their model: one plain completion, nothing else.
  const seen = model.requests.filter((r) => r.body.messages.at(-1).content === 'What is the capital of France?')
  assert.deepEqual(seen.map((r) => r.name).sort(), ['b', 'c'])
  for (const { body } of seen) {
    assert.equal(body.model, 'core')
    assert.equal(body.stream, true) // streamed, so the job's progress can be seen (src/limits.mjs)
    assert.equal(body.temperature, 0.7)
    assert.deepEqual(body.chat_template_kwargs, { enable_thinking: false })
    assert.deepEqual(body.messages, [{ role: 'user', content: 'What is the capital of France?' }])
    assert.equal('tools' in body, false)
    assert.equal('functions' in body, false)
    assert.ok(body.max_tokens <= 1024)
  }
  const peers = await a.get('/peers')
  for (const id of [ids.b, ids.c]) {
    const p = peers.find((x) => x.peerId === id)
    assert.ok(p, 'peer listed')
    assert.equal(p.served, 1)
    assert.ok(Array.isArray(p.addrs) && p.addrs.length > 0)
    assert.equal(typeof p.lastSeen, 'number')
  }
})

test('ledger gets one signed record per job asked and served, and credits move', async () => {
  const sa = await a.get('/status')
  assert.equal(sa.jobsAsked, 1)
  assert.equal(sa.jobsServed, 0)
  assert.equal(sa.credits, 0) // 0 - 1, floored at 0
  const sb = await waitFor(async () => {
    const s = await b.get('/status')
    return s.jobsServed === 1 && (await b.get('/receipts')).summary.receiptsHeld === 1 ? s : null
  }, { what: 'b to record the served job and hold the receipt' })
  assert.equal(sb.credits, 0, 'same network: the receipt is local and mints nothing')
  assert.equal(sb.jobsAsked, 0)

  const asked = a.readLedger()
  assert.equal(asked.length, 1)
  assert.equal(asked[0].type, 'asked')
  assert.equal(asked[0].answers.length, 2)
  assert.equal(await verifyRecord(ids.a, asked[0]), true)
  assert.equal(await verifyRecord(ids.b, asked[0]), false)

  const served = await waitFor(() => { const l = b.readLedger(); return l.length === 1 ? l : null }, { what: 'b ledger line' })
  assert.equal(served[0].type, 'served')
  assert.equal(served[0].to, ids.a)
  assert.equal(served[0].id, asked[0].id)
  assert.equal(await verifyRecord(ids.b, served[0]), true)
  // The ledger keeps hashes, not the prompt or the answer.
  assert.equal(fs.readFileSync(path.join(a.home, 'hive', 'ledger.jsonl'), 'utf8').includes('capital'), false)
  assert.equal(fs.statSync(path.join(a.home, 'hive', 'ledger.jsonl')).mode & 0o777, 0o600)
})

test('ledger counters survive a restart', async () => {
  assert.equal(await b.stop(), 0)
  assert.equal(fs.existsSync(path.join(b.home, 'hive.pid')), false, 'pid file removed on SIGTERM')
  await b.start()
  const s = await b.get('/status')
  assert.equal(s.peerId, ids.b, 'same identity after restart')
  assert.equal(s.jobsServed, 1)
  assert.equal((await b.get('/receipts')).receipts.length, 1, 'receipts are reloaded')
  await waitFor(async () => (await a.get('/status')).peers === 2, { what: 'b to rejoin' })
  await waitFor(async () => (await b.get('/status')).peers === 2, { what: 'b to see both peers again' })
})

test('a tampered answer is flagged valid:false', async () => {
  // A rogue peer that signs one text and sends another.
  const rogue = await startRawPeer()
  const seen = new Map()
  await serve(rogue.node, ASK_PROTOCOL, (req) => { seen.set(req.id, req); return { id: req.id, accepted: true } })
  await serve(rogue.node, RESULT_PROTOCOL, async (msg) => {
    if (msg.type !== 'fetch') return { ok: false }
    const req = seen.get(msg.id)
    const sig = await signAnswer(rogue.privateKey, req.id, req.prompt, 'the honest answer')
    return { id: req.id, text: 'a different, tampered answer', ms: 1, model: 'core', peer: rogue.id, sig }
  })
  const { multiaddr } = await import('@multiformats/multiaddr')
  await rogue.node.dial(multiaddr(await a.addr()))
  await waitFor(async () => (await a.get('/status')).peers === 3, { what: 'a to see the rogue peer' })

  const job = await a.askAndWait({ prompt: 'tamper check', peers: 3 })
  const bad = job.answers.find((x) => x.peer === rogue.id)
  assert.ok(bad, 'rogue answer is reported')
  assert.equal(bad.valid, false)
  assert.equal(bad.text, 'a different, tampered answer')
  for (const id of [ids.b, ids.c]) assert.equal(job.answers.find((x) => x.peer === id).valid, true)
  assert.equal(job.status, 'done')

  await rogue.node.stop()
  await waitFor(async () => (await a.get('/status')).peers === 2, { what: 'rogue to disconnect' })
  // An invalid answer is recorded but earns the rogue no "served" count.
  assert.equal((await a.get('/peers')).find((x) => x.peerId === rogue.id).served, 0)
})

test('signature helpers reject a wrong peer, text or signature', async () => {
  const p = await startRawPeer()
  const sig = await signAnswer(p.privateKey, 'id1', 'prompt', 'text')
  assert.equal(await verifyAnswer(p.id, 'id1', 'prompt', 'text', sig), true)
  assert.equal(await verifyAnswer(p.id, 'id1', 'prompt', 'text2', sig), false)
  assert.equal(await verifyAnswer(p.id, 'id2', 'prompt', 'text', sig), false)
  assert.equal(await verifyAnswer(ids.a, 'id1', 'prompt', 'text', sig), false)
  assert.equal(await verifyAnswer(p.id, 'id1', 'prompt', 'text', 'not-a-signature'), false)
  assert.equal(await verifyAnswer('garbage', 'id1', 'prompt', 'text', sig), false)
  await p.node.stop()
})

test('lend off: the peer refuses, and the config write keeps unrelated fields', async () => {
  const before = c.readConfig()
  const res = await c.post('/lend', { lend: false })
  assert.equal(res.status, 200)
  assert.equal(res.body.lend, false)
  const cfg = c.readConfig()
  assert.equal(cfg.hive.lend, false)
  assert.deepEqual({ ...cfg, hive: { ...cfg.hive, lend: undefined } }, { ...before, hive: { ...before.hive, lend: undefined } })
  assert.deepEqual(cfg.apiKeys, { something: 'secret-value' })
  assert.equal(cfg.theme, 'light')
  assert.equal(cfg.hive.customHiveField, 'stay')
  assert.equal(cfg.hive.bootstrap.length, 1)
  assert.deepEqual(fs.readdirSync(c.home).filter((f) => f.endsWith('.tmp')), [], 'no temp file left behind')

  const job = await a.askAndWait({ prompt: 'lend check', peers: 2 })
  assert.deepEqual(peersOf(job), [ids.b])
  assert.deepEqual(job.refused, [{ peer: ids.c, error: 'not_lending' }])
  assert.equal(job.status, 'done')

  assert.equal((await c.post('/lend', { lend: true })).body.lend, true)
  assert.equal(c.readConfig().hive.lend, true)
  assert.equal((await c.post('/lend', { lend: 'yes' })).status, 400)
})

test('busy: a machine in use refuses, then lends again once idle', async () => {
  assert.equal((await c.post('/busy')).status, 200)
  assert.equal((await c.get('/status')).busy, true)
  const job = await a.askAndWait({ prompt: 'busy check', peers: 2 })
  assert.deepEqual(peersOf(job), [ids.b])
  assert.deepEqual(job.refused, [{ peer: ids.c, error: 'busy' }])
  await sleep(1200) // c runs with idleSeconds: 1
  const again = await a.askAndWait({ prompt: 'idle again', peers: 2 })
  assert.deepEqual(peersOf(again), [ids.b, ids.c].sort())
})

test('only one peer job runs at a time', async () => {
  const p = await startRawPeer(await b.addr())
  const results = await Promise.all([
    askAndFetch(p, request(p.id, 'SLOW one')),
    sleep(300).then(() => askAndFetch(p, request(p.id, 'SLOW two')))
  ])
  assert.equal(results[0].text, 'answer from b: SLOW one')
  assert.equal(await verifyAnswer(ids.b, results[0].id, 'SLOW one', results[0].text, results[0].sig), true)
  assert.deepEqual(Object.keys(results[1]).sort(), ['error', 'id'])
  assert.equal(results[1].error, 'busy')
  await p.node.stop()
})

test('per-peer rate limit: the 7th job in a minute is refused', async () => {
  const p = await startRawPeer(await a.addr())
  const outcomes = []
  for (let i = 0; i < 7; i++) {
    const res = await askAndFetch(p, request(p.id, `rate ${i}`))
    outcomes.push(res.error ?? 'ok')
  }
  assert.deepEqual(outcomes, ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'rate_limited'])
  // The limit is per peer: someone else is still served.
  const other = await startRawPeer(await a.addr())
  const res = await askAndFetch(other, request(other.id, 'rate other'))
  assert.equal(res.text, 'answer from a: rate other')
  await p.node.stop()
  await other.node.stop()
})

test('bad requests from a peer are refused without touching the model', async () => {
  const p = await startRawPeer(await b.addr())
  const count = model.requests.length
  const ask = (req) => askAndFetch(p, req)
  assert.equal((await ask(request(p.id, 'x'.repeat(8001)))).error, 'prompt_too_large')
  assert.equal((await ask(request(p.id, 'late', { deadline: Date.now() - 1000 }))).error, 'expired')
  assert.equal((await ask(request(p.id, ''))).error, 'bad_request')
  assert.equal((await ask({ prompt: 'no id' })).error, 'bad_request')
  assert.equal((await ask({ id: 'x', prompt: { tool: 'run' } })).error, 'bad_request')
  assert.equal(model.requests.length, count)
  // maxTokens is capped at 1024 whatever the peer asks for.
  const res = await ask(request(p.id, 'token cap', { maxTokens: 999999 }))
  assert.equal(res.text, 'answer from b: token cap')
  assert.equal(model.requests.at(-1).body.max_tokens, 1024)
  await p.node.stop()
})

test('control API rejects foreign Host and Origin headers and bad input', async () => {
  const forged = await rawRequest(a.controlPort, { path: '/status', headers: { host: 'evil.example.com' } })
  assert.equal(forged.status, 403)
  assert.equal(JSON.parse(forged.text).error, 'forbidden_host')
  const rebinding = await rawRequest(a.controlPort, { path: '/status', headers: { host: `evil.example.com:${a.controlPort}` } })
  assert.equal(rebinding.status, 403)
  const forgedPost = await rawRequest(a.controlPort, { method: 'POST', path: '/enabled', headers: { host: '192.168.1.10:8792', 'content-type': 'application/json' }, body: '{"enabled":false}' })
  assert.equal(forgedPost.status, 403)
  const crossSite = await rawRequest(a.controlPort, { method: 'POST', path: '/enabled', headers: { origin: 'https://evil.example.com', 'content-type': 'text/plain' }, body: '{"enabled":false}' })
  assert.equal(crossSite.status, 403)
  assert.equal((await a.get('/status')).enabled, true)

  for (const host of ['127.0.0.1', `127.0.0.1:${a.controlPort}`, `localhost:${a.controlPort}`]) {
    assert.equal((await rawRequest(a.controlPort, { path: '/status', headers: { host } })).status, 200)
  }
  const local = await rawRequest(a.controlPort, { path: '/status', headers: { origin: 'http://localhost:3000' } })
  assert.equal(local.status, 200)
  assert.equal(local.headers['access-control-allow-origin'], 'http://localhost:3000')

  assert.equal(hostAllowed('[::1]:8792'), true)
  assert.equal(hostAllowed('127.0.0.1.evil.example.com'), false)
  assert.equal(hostAllowed(undefined), false)
  assert.equal(originAllowed('null'), false)

  assert.equal((await a.post('/enabled', { enabled: 'no' })).status, 400)
  assert.equal((await a.post('/ask', {})).status, 400)
  assert.equal((await a.post('/ask', { prompt: 'x'.repeat(8001) })).status, 413)
  assert.equal((await rawRequest(a.controlPort, { method: 'POST', path: '/ask', body: '{not json' })).status, 400)
  assert.equal((await fetch(`${a.base}/jobs/nope`)).status, 404)
  assert.equal((await fetch(`${a.base}/nope`)).status, 404)
})

test('disabled: the node leaves the network, refuses to ask, and comes back', async () => {
  const addr = await c.addr()
  const res = await c.post('/enabled', { enabled: false })
  assert.equal(res.status, 200)
  assert.equal(res.body.enabled, false)
  assert.equal(res.body.peers, 0)
  assert.deepEqual(res.body.listenAddrs, [])
  assert.equal(res.body.peerId, ids.c)
  assert.equal(c.readConfig().hive.enabled, false)
  assert.equal(c.readConfig().apiKeys.something, 'secret-value')

  assert.deepEqual(await c.post('/ask', { prompt: 'hello' }), { status: 409, body: { error: 'disabled' } })
  await waitFor(async () => (await a.get('/status')).peers === 1, { what: 'a to lose c' })
  // Nothing listens on c's old address any more.
  await assert.rejects(startRawPeer(addr))

  const job = await a.askAndWait({ prompt: 'disabled check', peers: 2 })
  assert.deepEqual(peersOf(job), [ids.b])

  const on = await c.post('/enabled', { enabled: true })
  assert.equal(on.body.enabled, true)
  assert.equal(on.body.peerId, ids.c)
  assert.equal(c.readConfig().hive.enabled, true)
  await waitFor(async () => (await a.get('/status')).peers === 2, { what: 'c to rejoin' })
  // Refusals a minute ago only lower a peer's rank; with 2 wanted, c is asked again.
  const back = await a.askAndWait({ prompt: 'enabled again', peers: 2 })
  assert.deepEqual(peersOf(back), [ids.b, ids.c].sort())
})

test('a daemon that starts disabled stays off the network; editing config.json turns it on', async () => {
  const d = await startDaemon('d', { modelPort: model.port, hive: { enabled: false, bootstrap: [await a.addr()] } })
  const s = await d.get('/status')
  assert.equal(s.enabled, false)
  assert.deepEqual(s.listenAddrs, [])
  assert.match(s.peerId, /^12D3KooW/)
  assert.equal((await a.get('/status')).peers, 2)
  // The app may also edit the file directly; the daemon polls it.
  updateHiveConfig({ enabled: true }, d.home)
  await waitFor(async () => (await d.get('/status')).peers >= 1, { what: 'd to join after config edit' })
  await d.stop()
  await waitFor(async () => (await a.get('/status')).peers === 2, { what: 'd to leave' })
})

test('a peer job that stops making progress is stopped by the helper, and the asker is told at once', async () => {
  // The helper's stall limit is 1 s; the asker keeps the defaults (it would wait minutes on its own).
  const slow = await startDaemon('slowstall', { modelPort: model.port, hive: { jobStallSeconds: 1 } })
  const asker = await startDaemon('askstall', { modelPort: model.port, hive: { bootstrap: [await slow.addr()] } })
  const slowId = (await slow.get('/status')).peerId
  await waitFor(async () => (await asker.get('/status')).peers === 1, { what: 'the asker to see the helper' })
  const t0 = Date.now()
  const job = await asker.askAndWait({ prompt: 'STALL after one token', to: [slowId], peers: 1 })
  assert.equal(job.status, 'failed')
  assert.equal(job.error, 'timeout', 'every asked peer ran out of time')
  assert.deepEqual(job.refused, [{ peer: slowId, error: 'stalled' }])
  assert.ok(Date.now() - t0 < 15_000, `told within seconds, not at the deadline (${Date.now() - t0} ms)`)
  assert.ok(job.deadline - job.createdAt >= 120_000, 'the asker itself would have waited the scaled limit')
  // The model request was closed: llama-server stops generating when the client hangs up.
  const req = model.requests.find((r) => r.name === 'slowstall' && r.body.messages[0].content.startsWith('STALL'))
  await waitFor(() => req.closedAt, { what: 'the stalled model request to be closed' })
  assert.match(slow.output, /no new token for 1 s/)
  assert.match(asker.output, /did not finish job .* in time \(stalled\)/)
})

test('a peer job that keeps writing past its overall limit is cut at that limit', async () => {
  const slow = await startDaemon('slowcap', { modelPort: model.port, hive: { jobMaxSeconds: 2 } })
  const asker = await startDaemon('askcap', { modelPort: model.port, hive: { bootstrap: [await slow.addr()] } })
  const slowId = (await slow.get('/status')).peerId
  await waitFor(async () => (await asker.get('/status')).peers === 1, { what: 'the asker to see the helper' })
  const t0 = Date.now()
  const job = await asker.askAndWait({ prompt: 'TRICKLE forever', to: [slowId], peers: 1 })
  assert.deepEqual([job.status, job.refused], ['failed', [{ peer: slowId, error: 'timeout' }]])
  assert.ok(Date.now() - t0 < 12_000, `${Date.now() - t0} ms`)
  assert.match(slow.output, /over this job's 2 s limit/)
})

test('the asker gives up on a peer that accepted a job and then shows no progress', async () => {
  // A peer that acks and then answers every poll with "pending, 0 tokens" (a hung or vanished model).
  const asker = await startDaemon('askhung', { modelPort: model.port, hive: { jobStallSeconds: 1 } })
  const hung = await startRawPeer()
  await serve(hung.node, ASK_PROTOCOL, (req) => ({ id: req.id, accepted: true }))
  await serve(hung.node, RESULT_PROTOCOL, (msg) => (msg.type === 'fetch' ? { id: msg.id, status: 'pending', tokens: 0 } : { ok: true }))
  const { multiaddr } = await import('@multiformats/multiaddr')
  await hung.node.dial(multiaddr(await asker.addr()))
  await waitFor(async () => (await asker.get('/status')).peers === 1, { what: 'the asker to see the hung peer' })
  const t0 = Date.now()
  const job = await asker.askAndWait({ prompt: 'anyone home?', to: [hung.id], peers: 1 })
  assert.deepEqual(job.refused, [{ peer: hung.id, error: 'stalled' }])
  assert.ok(Date.now() - t0 < 15_000, `${Date.now() - t0} ms`)
  await hung.node.stop()
})

test('ask with no peers fails cleanly', async () => {
  const lonely = await startDaemon('lonely', { modelPort: model.port })
  const job = await lonely.askAndWait({ prompt: 'anyone?', timeoutSec: 5 })
  assert.equal(job.status, 'failed')
  assert.equal(job.error, 'no_peers')
  assert.deepEqual(job.answers, [])
  const s = await lonely.get('/status')
  assert.equal(s.jobsAsked, 0, 'an unanswered question is not charged')
  await lonely.stop()
})

test('config helpers: defaults, broken files and atomic merge', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'opencores-hive-test-cfg-'))
  onCleanup(() => fs.rmSync(home, { recursive: true, force: true }))
  // No file at all: defaults.
  const d = loadConfig(home)
  assert.equal(d.modelBaseUrl, 'http://127.0.0.1:8791/v1')
  assert.equal(d.modelName, 'core')
  assert.deepEqual([d.hive.enabled, d.hive.lend, d.hive.listenPort, d.hive.controlPort], [true, true, 8793, 8792])
  // First write creates the file.
  updateHiveConfig({ lend: false }, home)
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(home, 'config.json'), 'utf8')), { hive: { lend: false } })
  // A file we cannot parse is never overwritten.
  fs.writeFileSync(path.join(home, 'config.json'), '{ "theme": "dark", ')
  assert.throws(() => updateHiveConfig({ lend: true }, home))
  assert.equal(fs.readFileSync(path.join(home, 'config.json'), 'utf8'), '{ "theme": "dark", ')
  assert.equal(loadConfig(home).hive.enabled, true)
})

test('bootstrap node: two daemons that only know the bootstrap find each other and trade answers', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'opencores-hive-test-boot-'))
  const child = spawn(process.execPath, [path.join(HIVE_DIR, 'bin', 'bootstrap.mjs'), '--port', '0'], {
    env: { ...process.env, OPENCORES_HOME: home },
    stdio: ['ignore', 'pipe', 'pipe']
  })
  let out = ''
  child.stdout.on('data', (x) => { out += x })
  child.stderr.on('data', (x) => { out += x })
  const exited = new Promise((resolve) => child.once('exit', resolve))
  onCleanup(async () => {
    if (child.exitCode == null) { child.kill('SIGTERM'); await exited }
    fs.rmSync(home, { recursive: true, force: true })
  })
  const addr = await waitFor(() => /^\/ip4\/127\.0\.0\.1\/tcp\/\d+\/p2p\/\S+$/m.exec(out)?.[0], { what: `bootstrap address in:\n${out}` })
  assert.equal(fs.statSync(path.join(home, 'hive', 'bootstrap.key')).mode & 0o777, 0o600)

  const e = await startDaemon('e', { modelPort: model.port, hive: { bootstrap: [addr] } })
  const f = await startDaemon('f', { modelPort: model.port, hive: { bootstrap: [addr] } })
  for (const d of [e, f]) {
    const s = await waitFor(async () => { const st = await d.get('/status'); return st.peers === 1 ? st : null }, { what: `${d.name} to find the other daemon` })
    assert.equal(s.connections, 2, 'bootstrap node is connected but not counted as a hive peer')
  }
  const job = await e.askAndWait({ prompt: 'via bootstrap' })
  assert.equal(job.status, 'done')
  assert.equal(job.answers.length, 1)
  assert.equal(job.answers[0].valid, true)
  assert.equal(job.answers[0].text, 'answer from f: via bootstrap')
  assert.equal(job.asked, 1, 'the bootstrap node is never asked')

  // Experimental relay path: g reserves a slot on the bootstrap node and is asked
  // through a /p2p-circuit address only (the way a peer behind NAT would be reached).
  const g = await startDaemon('g', { modelPort: model.port, hive: { bootstrap: [addr], relay: true } })
  const circuit = await waitFor(async () => (await g.get('/status')).listenAddrs.find((x) => x.includes('/p2p-circuit')), { what: 'g to get a relay address' })
  const p = await startRawPeer(circuit)
  assert.equal(p.remote.toString(), (await g.get('/status')).peerId)
  assert.ok(p.node.getConnections(p.remote).every((conn) => conn.remoteAddr.toString().includes('/p2p-circuit')), 'connection goes through the relay')
  const relayed = await askAndFetch(p, request(p.id, 'through the relay'))
  assert.equal(relayed.text, 'answer from g: through the relay')
  assert.equal(await verifyAnswer(p.remote.toString(), relayed.id, 'through the relay', relayed.text, relayed.sig), true)
  await p.node.stop()

  // A daemon with mDNS on that meets the others through the bootstrap and peer exchange: they are
  // not "found on the local network" (libp2p's peer:discovery fires for every new peer; launch
  // rehearsal: every internet job was counted as local and earned nothing).
  const h = await startDaemon('h', { modelPort: model.port, hive: { bootstrap: [addr], mdns: true } })
  const ids = new Set([(await e.get('/status')).peerId, (await f.get('/status')).peerId, addr.split('/p2p/')[1]])
  const seen = await waitFor(async () => { const ps = (await h.get('/peers')).filter((x) => ids.has(x.peerId) && x.connected); return ps.length === 3 ? ps : null }, { what: 'h to meet e, f and the bootstrap node' })
  assert.deepEqual(seen.map((x) => x.mdns), [false, false, false])
  await h.stop()

  await e.stop()
  await f.stop()
  await g.stop()
  child.kill('SIGTERM')
  assert.equal(await exited, 0)
})

// ---------------------------------------------------------------------------
// Round 2: privacy, receipts, reputation, signed documents, telemetry, social,
// relays between peers, latency.
// ---------------------------------------------------------------------------

test('privacy: outgoing prompts are scrubbed, jobs carry no node name, responders keep no prompt text', async () => {
  assert.equal((await a.post('/profile', { name: 'Alice Node' })).body.name, 'Alice Node')
  assert.equal((await a.post('/profile', { name: 'x' })).status, 400)
  assert.equal(a.readConfig().hive.name, 'Alice Node')
  // A raw peer records exactly what a responder receives.
  const spy = await startRawPeer()
  const got = []
  await serve(spy.node, ASK_PROTOCOL, (req) => { got.push(req); return { id: req.id, error: 'busy' } })
  const { multiaddr } = await import('@multiformats/multiaddr')
  await spy.node.dial(multiaddr(await a.addr()))
  await waitFor(async () => (await a.get('/status')).peers === 3, { what: 'a to see the spy' })

  const marker = 'zebra-umbrella-7731'
  const secret = `${marker}: mail ana.perez@example.com about /Users/ana/notes.txt, key sk-live-abcdefghijklmnop1234, call +54 9 11 5555-1234, host 203.0.113.9`
  const created = await a.post('/ask', { prompt: secret, peers: 3 })
  assert.equal(created.status, 200)
  assert.deepEqual(created.body.redactions.map((r) => r.type).sort(), ['api_key', 'email', 'home_path', 'ip', 'phone'])
  const job = await waitFor(async () => { const j = await a.get(`/jobs/${created.body.id}`); return j.status !== 'pending' ? j : null }, { what: 'scrubbed job' })
  assert.equal(job.sentPrompt, `${marker}: mail [EMAIL] about [HOME]/notes.txt, key [API_KEY], call [PHONE], host [IP]`)
  assert.deepEqual(peersOf(job), [ids.b, ids.c].sort())
  assert.ok(job.answers.every((x) => x.valid), 'signatures cover the scrubbed prompt')
  for (const r of model.requests.filter((x) => x.body.messages[0].content.includes(marker))) assert.equal(r.body.messages[0].content, job.sentPrompt)

  // What went over the wire: the peer id, not the name, and nothing personal.
  assert.equal(got.length, 1)
  assert.deepEqual(Object.keys(got[0]).sort(), ['deadline', 'from', 'id', 'maxTokens', 'prompt', 'version'])
  assert.equal(got[0].from, ids.a)
  assert.equal(got[0].prompt, job.sentPrompt)
  assert.equal(JSON.stringify(got[0]).includes('Alice'), false)

  // Responders: the prompt is not on disk and not in the log. Same for the asker.
  await waitFor(() => b.readLedger().some((r) => r.id === job.id) && c.readLedger().some((r) => r.id === job.id), { what: 'served records' })
  for (const d of [a, b, c]) {
    assert.equal(readTree(d.home).includes(marker), false, `${d.name} wrote prompt text to disk`)
    assert.equal(d.output.includes(marker), false, `${d.name} logged prompt text`)
    assert.equal(readTree(d.home).includes('answer from'), false, `${d.name} wrote answer text to disk`)
  }
  // Opt-out per request.
  const raw = await a.post('/ask', { prompt: 'plain 10.0.0.1', scrub: false, to: [ids.b] })
  assert.deepEqual(raw.body.redactions, [])
  await spy.node.stop()
  await waitFor(async () => (await a.get('/status')).peers === 2, { what: 'spy to leave' })

  // The scrubber leaves ordinary numbers alone.
  assert.equal(scrub('What is 123456789 * 987654321? Pi is 3.14159265358979 and the year is 2024.').redactions.length, 0)
  assert.equal(scrub('token: "abcDEF123456ghiJKL" and C:\\Users\\Bob\\file.txt').text, 'token: "[API_KEY]" and [HOME]\\file.txt')
})

test('receipts: the asker signs one per valid answer; credits come from receipts; vouchers raise the weight', async () => {
  const x = await startDaemon('x', { modelPort: model.port })
  const bootstrap = [await x.addr()]
  const y = await startDaemon('y', { modelPort: model.port, hive: { bootstrap } })
  const w = await startDaemon('w', { modelPort: model.port, hive: { bootstrap } })
  for (const d of [x, y, w]) await waitFor(async () => (await d.get('/status')).peers === 2, { what: `${d.name} peers` })
  const id = Object.fromEntries(await Promise.all([x, y, w].map(async (d) => [d.name, (await d.get('/status')).peerId])))

  // w pays x for work: x now holds a receipt from w.
  assert.equal((await w.askAndWait({ prompt: 'first job for x', to: [id.x] })).status, 'done')
  const rx = await waitFor(async () => { const r = await x.get('/receipts'); return r.receipts.length === 1 ? r : null }, { what: 'x to hold a receipt' })
  const held = rx.receipts[0]
  assert.equal(held.role, 'held')
  assert.deepEqual(Object.keys(held.receipt).sort(), ['answerHash', 'asker', 'jobId', 'local', 'ms', 'promptHash', 'responder', 'responderSig', 'sig', 'tokens', 'ts'])
  assert.equal(held.receipt.asker, id.w)
  assert.equal(held.receipt.responder, id.x)
  assert.ok(held.receipt.tokens >= 4 && held.receipt.ms >= MODEL_DELAY_MS)
  // Both signatures are inside: anyone can verify it, and neither side can alter it alone.
  assert.equal(await verifyReceipt(held.receipt), true)
  assert.equal(await verifyReceipt({ ...held.receipt, tokens: held.receipt.tokens + 100 }), false)
  assert.equal(await verifyReceipt({ ...held.receipt, responderSig: held.receipt.sig }), false)
  assert.equal(await verifyReceipt(await signObject((await startRawPeer()).privateKey, { ...held.receipt, sig: undefined })), false, 're-signed by a third party')
  // Everything here runs on one machine, so every receipt is local: real, auditable, worth zero.
  assert.equal(held.receipt.local, true)
  assert.deepEqual(held.meta, { group: 'lan', local: true, vouchers: 0, oldestVoucherTs: held.receipt.ts, servedTokens: held.receipt.tokens, servedMs: held.receipt.ms })
  assert.deepEqual([rx.summary.credits, rx.summary.pending, rx.summary.receiptsHeld, rx.summary.rejected], [0, 0, 1, { local: 1 }])
  // The asker's side: the same receipt, as issued. A local job costs nothing either.
  const rw = await w.get('/receipts')
  assert.deepEqual(rw.receipts, [{ role: 'issued', receipt: held.receipt }])
  assert.deepEqual([rw.summary.spent, rw.summary.receiptsIssued, rw.summary.credits], [0, 1, 0])
  assert.equal((await x.get(`/receipts?since=${Date.now() + 60_000}`)).receipts.length, 0)
  assert.equal(fs.statSync(path.join(x.home, 'hive', 'receipts.jsonl')).mode & 0o777, 0o600)
  assert.equal(fs.readFileSync(path.join(x.home, 'hive', 'receipts.jsonl'), 'utf8').includes('first job'), false, 'hashes only')

  // x asks y and shows the receipt it earned from w as a voucher; y verifies and records it.
  assert.equal((await x.askAndWait({ prompt: 'job for y with a voucher', to: [id.y] })).status, 'done')
  const ry = await waitFor(async () => { const r = await y.get('/receipts'); return r.receipts.length === 1 ? r : null }, { what: 'y to hold a receipt' })
  assert.equal(ry.receipts[0].meta.vouchers, 1)
  assert.ok(y.readReceipts().some((e) => e.role === 'seen' && e.receipt.sig === held.receipt.sig), 'the voucher is kept for collusion analysis')
  assert.equal((await y.get('/status')).credits, 0)

  // Receipts cannot be made up: wrong job, wrong sender, bad signature, duplicates.
  const p = await startRawPeer(await y.addr())
  const send = (msg) => wire(p.node, p.remote, RESULT_PROTOCOL, msg, AbortSignal.timeout(5000))
  const fake = await signObject(p.privateKey, { jobId: randomUUID(), asker: p.id, responder: id.y, promptHash: 'a'.repeat(64), answerHash: 'b'.repeat(64), tokens: 500, ms: 9000, ts: Date.now(), local: false, responderSig: 'made-up' })
  assert.deepEqual(await send({ type: 'receipt', receipt: fake }), { ok: false, error: 'unknown_job' })
  assert.deepEqual(await send({ type: 'receipt', receipt: ry.receipts[0].receipt }), { ok: false, error: 'bad_receipt' }, 'someone else\'s receipt')
  const req = request(p.id, 'a real job from the raw peer')
  const res = await askAndFetch(p, req)
  const { sha256Hex } = await import('../src/identity.mjs')
  const fields = { jobId: req.id, asker: p.id, responder: id.y, promptHash: sha256Hex(req.prompt), answerHash: sha256Hex(res.text), tokens: res.tokens, ms: res.ms, ts: Date.now(), local: false, responderSig: res.workSig }
  const good = await signObject(p.privateKey, fields)
  assert.equal(await verifyReceipt(good), true)
  assert.deepEqual(await send({ type: 'receipt', receipt: { ...good, tokens: 900 } }), { ok: false, error: 'bad_signature' })
  assert.deepEqual(await send({ type: 'receipt', receipt: await signObject(p.privateKey, { ...fields, tokens: 900 }) }), { ok: false, error: 'bad_signature' }, 'the responder never signed 900 tokens')
  assert.deepEqual(await send({ type: 'receipt', receipt: good }), { ok: true })
  assert.deepEqual(await send({ type: 'receipt', receipt: good }), { ok: true })
  const after = await y.get('/receipts')
  assert.equal(after.receipts.length, 2, 'the duplicate is not stored twice')
  assert.deepEqual([after.summary.credits, after.summary.rejected], [0, { local: 2 }], 'the asker said local:false, but the responder saw a private address')
  // Nobody else can read an answer: only the asker of a job may fetch it.
  const thief = await startRawPeer(await y.addr())
  assert.equal((await wire(thief.node, thief.remote, RESULT_PROTOCOL, { type: 'fetch', id: req.id }, AbortSignal.timeout(5000))).error, 'unknown_job')
  await p.node.stop()
  await thief.node.stop()
  for (const d of [x, y, w]) await d.stop()
})

test('credit rules (pure function): self, too small, too fast, per-pair cap, shared network cap, vouchers', () => {
  const me = 'ME'
  const t0 = Date.UTC(2026, 0, 10, 12)
  let n = 0
  const rec = (asker, over = {}, meta = {}) => ({
    receipt: { jobId: `j${n++}`, asker, responder: me, promptHash: 'p', answerHash: 'a', tokens: 100, ms: 2000, ts: t0 + n, sig: 's', ...over },
    meta: { group: 'unknown', vouchers: 5, oldestVoucherTs: t0 - 2 * RULES.matureMs, servedTokens: 100, servedMs: 2000, ...meta }
  })
  const score = (list) => scoreHeld(list, me)
  assert.equal(score([rec('A')]).credits, 1, 'established counterpart: full credit')
  assert.equal(score([rec('A', {}, { vouchers: 0 })]).credits, RULES.baseWeight)
  assert.equal(score([rec('A', {}, { vouchers: 2 })]).credits, 0.55, 'two vouchers: 0.25 + 2 x 0.15')
  assert.equal(score([rec('A', {}, { vouchers: 5, oldestVoucherTs: t0 })]).credits, RULES.youngCap, 'vouchers younger than a day')
  assert.deepEqual(score([rec(me)]).rejected, { self: 1 })
  assert.deepEqual(score([rec('A', { responder: 'OTHER' })]).rejected, { not_ours: 1 })
  assert.deepEqual(score([rec('A', { tokens: 2 })]).rejected, { too_small: 1 })
  assert.deepEqual(score([rec('A', { tokens: 1000 }, { servedTokens: 2 })]).rejected, { too_small: 1 }, 'our own measurement wins over the receipt')
  assert.deepEqual(score([rec('A', { tokens: 1000, ms: 100 }, { servedTokens: 1000, servedMs: 100 })]).rejected, { too_fast: 1 })
  const dup = rec('A')
  assert.equal(score([dup, dup]).credits, 1)
  // One counterpart cannot give more than the daily pair cap; the next day counts again.
  const many = Array.from({ length: 30 }, () => rec('A'))
  assert.equal(score(many).credits, RULES.pairCapPerDay)
  assert.equal(score([...many, rec('A', { ts: t0 + 25 * 3600_000 })]).credits, RULES.pairCapPerDay + 1)
  // No credit inside a private network, however it was recognised.
  assert.deepEqual(score([rec('A', {}, { group: 'lan' }), rec('B', { local: true }), rec('C', {}, { local: true })]).rejected, { local: 3 })
  assert.equal(score([rec('A', {}, { group: 'lan' })]).credits, 0)
  // Counterparts sharing a /24 with each other share one small cap.
  const farm = ['A', 'B', 'C'].flatMap((who) => Array.from({ length: 4 }, () => rec(who, {}, { group: '198.51.100' })))
  assert.equal(score(farm).credits, RULES.groupCapPerDay)
  const lone = Array.from({ length: 8 }, () => rec('A', {}, { group: '198.51.100' }))
  assert.equal(score(lone).credits, 8, 'a single counterpart on a /24 is only bound by the pair cap')
  // Settling: a receipt is pending for 24 h, and only then counts.
  const fresh = [rec('A'), rec('B')]
  const at = (ms, ctx = {}) => scoreHeld(fresh, me, RULES, { now: t0 + ms, ...ctx })
  assert.deepEqual([at(3600_000).credits, at(3600_000).pending], [0, 2])
  assert.deepEqual([at(RULES.settleMs + 60_000).credits, at(RULES.settleMs + 60_000).pending], [2, 0])
  // A ban, a block issued inside the window, or a collusion signal voids them.
  assert.deepEqual(at(3600_000, { banned: (id) => id === 'A' }).rejected, { banned: 1 })
  assert.deepEqual(at(RULES.settleMs * 3, { voids: new Map([['A', [{ from: t0 - 1000, to: t0 + 1000 }]]]) }).rejected, { voided: 1 })
  assert.equal(at(RULES.settleMs * 3, { voids: new Map([['A', [{ from: t0 - 1000, to: t0 + 1000 }]]]) }).credits, 1)
  assert.deepEqual(at(RULES.settleMs * 3, { zero: new Set(['B']) }).rejected, { collusion: 1 })
})

test('reputation: spot checks, canned answers and bad signatures lower the score until the peer is blocked', async () => {
  const r = await startDaemon('r', { modelPort: model.port })
  const s = await startDaemon('s', { modelPort: model.port, hive: { bootstrap: [await r.addr()] } })
  const sid = (await s.get('/status')).peerId
  // A lazy peer: accepts every job and returns the same signed text whatever the prompt.
  const lazy = await startRawPeer()
  const seen = new Map()
  await serve(lazy.node, ASK_PROTOCOL, (req) => { seen.set(req.id, req); return { id: req.id, accepted: true } })
  await serve(lazy.node, RESULT_PROTOCOL, async (msg) => {
    if (msg.type !== 'fetch') return { ok: true }
    const req = seen.get(msg.id)
    const text = 'I am a helpful assistant.'
    return { id: req.id, text, ms: 50, tokens: 7, model: 'core', peer: lazy.id, sig: await signAnswer(lazy.privateKey, req.id, req.prompt, text) }
  })
  const { multiaddr } = await import('@multiformats/multiaddr')
  await lazy.node.dial(multiaddr(await r.addr()))
  await waitFor(async () => (await r.get('/status')).peers === 2, { what: 'r to see s and the lazy peer' })

  // An honest peer passes a spot check, the lazy one fails it.
  assert.deepEqual(await r.post('/spotcheck', { peer: sid }), { status: 200, body: { peer: sid, checked: true, passed: true } })
  assert.deepEqual((await r.post('/spotcheck', { peer: lazy.id })).body, { peer: lazy.id, checked: true, passed: false })
  let rep = (await r.get('/reputation')).peers
  const honest = rep.find((p) => p.peerId === sid)
  assert.ok(honest.score > 0.5)
  assert.deepEqual(honest.counts, { valid: 1, spot_pass: 1 })
  assert.ok(rep.find((p) => p.peerId === lazy.id).score < 0.5)
  // A failed spot check earns no receipt; a passed one is real work and does.
  assert.equal((await r.get('/receipts')).receipts.filter((e) => e.receipt.responder === lazy.id).length, 0)
  assert.equal((await r.get('/receipts')).receipts.filter((e) => e.receipt.responder === sid).length, 1)

  // Keep asking: the same text for different prompts is noticed and the peer ends up blocked.
  let blocked = null
  for (let i = 0; i < 6 && !blocked; i++) {
    await r.askAndWait({ prompt: `question number ${i}`, to: [lazy.id], timeoutSec: 10 })
    blocked = (await r.get('/reputation')).peers.find((p) => p.peerId === lazy.id && p.blocked)
  }
  assert.ok(blocked, 'lazy peer is blocked')
  assert.equal(blocked.manual, false)
  assert.ok(blocked.blockedUntil > Date.now() + 23 * 3600_000 && blocked.blockedUntil < Date.now() + 25 * 3600_000, 'the block expires in a day')
  assert.ok(blocked.counts.canned >= 1 && blocked.counts.spot_fail === 1)
  assert.ok(r.readLedger().some((l) => l.type === 'spot_check' && l.peer === lazy.id && l.passed === false))
  // Blocked means gone: disconnected, not asked, not served, cannot come back.
  await waitFor(async () => (await r.get('/status')).peers === 1, { what: 'lazy peer to be dropped' })
  assert.equal((await r.askAndWait({ prompt: 'anyone but lazy', to: [lazy.id] })).error, 'no_peers')
  await assert.rejects(lazy.node.dial(multiaddr(await r.addr())).then((conn) => askPeer(lazy.node, conn.remotePeer, request(lazy.id, 'let me in'), AbortSignal.timeout(5000))))
  assert.equal(fs.statSync(path.join(r.home, 'hive', 'reputation.json')).mode & 0o777, 0o600)

  // Unblock by hand gives a second chance.
  assert.deepEqual((await r.post('/unblock', { peerId: lazy.id })).body, { ok: true, blocked: false })
  assert.ok((await r.get('/reputation')).peers.find((p) => p.peerId === lazy.id).score >= 0.35)
  await lazy.node.stop()

  // Verdict: the app's own check of an answer feeds the reputation and the ledger.
  const job = await r.askAndWait({ prompt: 'verdict check', to: [sid] })
  assert.deepEqual([job.answers[0].unverified, job.answers[0].verdict, job.answers[0].usableForTraining], [true, null, false])
  const before = (await r.get('/reputation')).peers.find((p) => p.peerId === sid).score
  const v = await r.post(`/jobs/${job.id}/verdict`, { peer: sid, accepted: true, reason: 'matches the local answer' })
  assert.equal(v.status, 200)
  assert.ok(v.body.score > before)
  const judged = (await r.get(`/jobs/${job.id}`)).answers[0]
  assert.equal(judged.verdict.accepted, true)
  assert.equal(judged.verdict.reason, 'matches the local answer')
  assert.equal(judged.unverified, false)
  assert.equal(judged.usableForTraining, false, 'the daemon never marks a peer answer as training data')
  assert.equal((await r.post(`/jobs/${job.id}/verdict`, { peer: sid, accepted: false })).status, 409)
  assert.equal((await r.post(`/jobs/${job.id}/verdict`, { peer: lazy.id, accepted: true })).status, 404)
  assert.equal((await r.post(`/jobs/${job.id}/verdict`, { peer: sid })).status, 400)
  assert.equal((await r.post('/jobs/nope/verdict', { peer: sid, accepted: true })).status, 404)
  const rejected = await r.askAndWait({ prompt: 'verdict check two', to: [sid] })
  assert.ok((await r.post(`/jobs/${rejected.id}/verdict`, { peer: sid, accepted: false, reason: 'wrong' })).body.score < v.body.score)
  const verdicts = await waitFor(() => { const l = r.readLedger().filter((x) => x.type === 'verdict'); return l.length === 2 ? l : null }, { what: 'verdict records' })
  assert.deepEqual(verdicts.map((x) => [x.peer, x.accepted, x.reason]), [[sid, true, 'matches the local answer'], [sid, false, 'wrong']])

  // Manual block with an expiry: the peer is refused in both directions.
  assert.deepEqual((await r.post('/block', { peerId: sid, hours: 1, reason: 'test' })).body, { ok: true, blocked: true })
  await waitFor(async () => (await r.get('/status')).connections === 0, { what: 's to be dropped' })
  assert.equal((await r.askAndWait({ prompt: 'blocked?' })).error, 'no_peers')
  assert.equal((await r.post('/block', {})).status, 400)
  await r.stop()
  await s.stop()
})

test('maintainer-signed blocklist and release manifest: verified, gossiped, enforced; bad signatures ignored', async () => {
  const maintainer = await generateKeyPair('Ed25519')
  const env = { OPENCORES_MAINTAINER_PUBKEY: Buffer.from(maintainer.publicKey.raw).toString('base64') }
  const u = await startDaemon('u', { modelPort: model.port, env })
  const v = await startDaemon('v', { modelPort: model.port, env, hive: { bootstrap: [await u.addr()] } })
  await waitFor(async () => (await v.get('/status')).peers === 1, { what: 'v to find u' })
  const events = await openEvents(u)
  const now = Date.now()
  const release = await signObject(maintainer, { kind: 'release', version: '9.9.9', minVersion: '0.1.0', notes: 'Faster relay.', repo: 'https://example.com/opencores/app', tag: 'v9.9.9', commit: 'c0ffee', ts: now })

  // Pull: a bootstrap-like peer that already holds the manifest; u fetches it on connect.
  const source = await startRawPeer()
  const docs = { release }
  await serve(source.node, SIGNED_PROTOCOL, (msg) => ({ doc: docs[msg.kind] ?? null }))
  const { multiaddr } = await import('@multiformats/multiaddr')
  source.remote = (await source.node.dial(multiaddr(await u.addr()))).remotePeer
  const up = await waitFor(async () => { const x = await u.get('/update'); return x.updateAvailable ? x : null }, { what: 'u to learn about the release' })
  assert.deepEqual([up.current, up.latest, up.signed, up.upgradeRequired, up.auto], ['0.2.0', '9.9.9', true, false, false])
  assert.deepEqual(up.manifest, release)
  assert.equal((await u.get('/status')).updateAvailable, true)
  const evt = await waitFor(() => events.events.find((e) => e.type === 'update-available'), { what: 'update-available event' })
  assert.deepEqual([evt.data.latest, evt.data.signed, evt.data.notes], ['9.9.9', true, 'Faster relay.'])
  // Gossip: v never met the source; u passed the manifest on.
  assert.deepEqual((await waitFor(async () => { const x = await v.get('/update'); return x.updateAvailable ? x : null }, { what: 'v to get the manifest from u' })).manifest, release)

  // Push, and everything that must be ignored.
  const offer = (doc) => wire(source.node, source.remote, SIGNED_PROTOCOL, { offer: doc }, AbortSignal.timeout(5000))
  const stranger = await generateKeyPair('Ed25519')
  const evil = await startRawPeer(await u.addr())
  const banned = { kind: 'blocklist', v: 1, ts: now + 1, peers: [evil.id] }
  assert.deepEqual(await offer(await signObject(stranger, banned)), { ok: false }, 'signed by someone else')
  assert.deepEqual(await offer(banned), { ok: false }, 'unsigned')
  const signedList = await signObject(maintainer, banned)
  assert.deepEqual(await offer({ ...signedList, peers: [evil.id, ids.a] }), { ok: false }, 'altered after signing')
  assert.deepEqual(await offer(await signObject(stranger, { ...release, version: '10.0.0', ts: now + 5 })), { ok: false })
  assert.deepEqual(await offer(await signObject(maintainer, { ...release, version: '0.0.1', ts: now - 1000 })), { ok: false }, 'older than what we hold')
  assert.equal((await u.get('/reputation')).networkBlocklist, null)
  assert.ok(u.output.includes('signature does not verify against the maintainer key'))
  assert.equal((await askAndFetch(evil, request(evil.id, 'before the ban'))).text, 'answer from u: before the ban')

  // The real blocklist: the banned peer is dropped and refused, on u and (by gossip) on v.
  assert.deepEqual(await offer(signedList), { ok: true })
  assert.deepEqual((await u.get('/reputation')).networkBlocklist, { ts: banned.ts, peers: [evil.id] })
  await waitFor(() => evil.node.getConnections().length === 0, { what: 'banned peer to be disconnected' })
  await assert.rejects(evil.node.dial(multiaddr(await u.addr())).then((conn) => askPeer(evil.node, conn.remotePeer, request(evil.id, 'after the ban'), AbortSignal.timeout(5000))))
  await waitFor(async () => (await v.get('/reputation')).networkBlocklist?.peers.includes(evil.id), { what: 'blocklist to reach v' })

  // minVersion: older peers are refused by the ask protocol.
  assert.deepEqual(await offer(await signObject(maintainer, { ...release, minVersion: '5.0.0', ts: now + 10 })), { ok: true })
  const old = await startRawPeer(await u.addr())
  assert.equal((await askAndFetch(old, request(old.id, 'old client'))).error, 'upgrade_required')
  assert.equal((await askAndFetch(old, request(old.id, 'new client', { version: '5.0.1' }))).text, 'answer from u: new client')
  assert.equal((await u.get('/status')).upgradeRequired, true)

  // Kept across a restart, re-verified on load.
  await waitFor(async () => (await v.get('/update')).manifest?.minVersion === '5.0.0', { what: 'v to get the newer manifest' })
  await v.stop()
  await v.start()
  assert.equal((await v.get('/update')).manifest.minVersion, '5.0.0')
  assert.ok((await v.get('/reputation')).networkBlocklist.peers.includes(evil.id))
  assert.equal(fs.statSync(path.join(v.home, 'hive', 'signed-docs.json')).mode & 0o777, 0o600)

  // Without a maintainer key (the default today) every document is ignored.
  const p = await startRawPeer(await b.addr())
  assert.deepEqual(await wire(p.node, p.remote, SIGNED_PROTOCOL, { offer: release }, AbortSignal.timeout(5000)), { ok: false })
  assert.equal((await b.get('/update')).updateAvailable, false)

  assert.deepEqual([compareVersions('1.10.0', '1.9.3'), compareVersions('v0.2.0', '0.2.0'), compareVersions('0.1.9', '0.2.0')], [1, 0, -1])
  for (const x of [source, evil, old, p]) await x.node.stop()
  events.close()
  await u.stop()
  await v.stop()
})

test('update: the repository tags are a second, unsigned source', async () => {
  let hits = 0
  const tags = http.createServer((req, res) => {
    hits++
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify([{ name: 'v0.1.5', commit: { sha: 'aaa' } }, { name: 'v0.3.0', commit: { sha: 'deadbeef' } }, { name: 'nightly' }]))
  })
  await new Promise((resolve) => tags.listen(0, '127.0.0.1', resolve))
  onCleanup(() => new Promise((resolve) => { tags.closeAllConnections(); tags.close(resolve) }))
  const d = await startDaemon('tags', { modelPort: model.port, extraConfig: { update: { repoUrl: `http://127.0.0.1:${tags.address().port}/tags`, auto: true } } })
  const up = await waitFor(async () => { const x = await d.get('/update'); return x.repoTag?.tag ? x : null }, { what: 'tag check' })
  assert.deepEqual([up.latest, up.updateAvailable, up.signed, up.manifest, up.auto, up.command], ['0.3.0', true, false, null, true, 'opencores update'])
  assert.deepEqual([up.repoTag.tag, up.repoTag.commit, up.commitMatches], ['v0.3.0', 'deadbeef', null])
  // At most once a day: a restart does not ask again.
  await d.stop()
  await d.start()
  assert.equal((await d.get('/update')).repoTag.tag, 'v0.3.0')
  await sleep(300)
  assert.equal(hits, 1)
  await d.stop()
})

test('telemetry heartbeat: signed, exactly the contract fields, nothing personal, can be turned off', async () => {
  const received = []
  const shared = []
  const registry = http.createServer((req, res) => {
    const chunks = []
    req.on('data', (x) => chunks.push(x))
    req.on('end', () => {
      const entry = { url: req.url, method: req.method, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) }
      if (req.url === '/v1/receipts') shared.push(entry)
      else received.push(entry)
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}')
    })
  })
  await new Promise((resolve) => registry.listen(0, '127.0.0.1', resolve))
  onCleanup(() => new Promise((resolve) => { registry.closeAllConnections(); registry.close(resolve) }))
  const registryUrl = `http://127.0.0.1:${registry.address().port}`
  const t = await startDaemon('t', { modelPort: model.port, hive: { name: 'Test Node' }, extraConfig: { telemetry: { registryUrl, intervalSec: 1, benchmark: true } } })

  const first = await waitFor(() => received[0], { what: 'first heartbeat' })
  assert.deepEqual([first.method, first.url], ['POST', '/v1/heartbeat'])
  const hb = first.body
  assert.deepEqual(Object.keys(hb).sort(), ['hive', 'hw', 'load', 'model', 'name', 'peerId', 'perf', 'sig', 'stats', 'ts', 'v', 'version'])
  assert.deepEqual(Object.keys(hb.hive).sort(), ['enabled', 'lend', 'path', 'peers'])
  assert.deepEqual(Object.keys(hb.hw).sort(), ['arch', 'cores', 'cpu', 'gpu', 'os', 'ramGb'])
  assert.deepEqual(Object.keys(hb.model).sort(), ['name', 'sizeGb'])
  assert.deepEqual(Object.keys(hb.perf), ['tokPerSec'])
  assert.deepEqual(Object.keys(hb.load).sort(), ['busy', 'load1'])
  assert.deepEqual(Object.keys(hb.stats).sort(), ['credits', 'jobsAsked', 'jobsServed', 'uptimeSec'])
  assert.deepEqual([hb.v, hb.version, hb.name, hb.peerId], [1, '0.2.0', 'Test Node', (await t.get('/status')).peerId])
  assert.deepEqual(hb.hive, { enabled: true, lend: true, peers: 0, path: 'none' })
  assert.deepEqual([hb.hw.cores, hb.hw.arch, hb.hw.ramGb > 0], [os.cpus().length, os.arch(), true])
  assert.deepEqual(hb.model, { name: 'core', sizeGb: 2.5 })
  assert.ok(hb.perf.tokPerSec > 0, 'benchmark ran against the local model before the first heartbeat')
  assert.equal(await verifyObjectByPeer(hb.peerId, hb), true)
  assert.equal(await verifyObjectByPeer(hb.peerId, { ...hb, stats: { ...hb.stats, credits: 999 } }), false)
  // Nothing personal: no host name, no user name, no paths.
  const text = JSON.stringify(hb)
  for (const s of [os.hostname(), os.hostname().split('.')[0], os.userInfo().username, t.home, os.homedir()]) assert.equal(text.includes(s), false, `heartbeat contains ${s}`)

  // GET /telemetry shows exactly the last body sent.
  const view = await t.get('/telemetry')
  assert.deepEqual([view.enabled, view.active, view.registryUrl, view.lastStatus], [true, true, registryUrl, 200])
  assert.deepEqual(view.payload, received.find((r) => r.body.ts === view.payload.ts).body)

  // Receipts for the network audit travel with the heartbeat: hashes and signatures only.
  assert.equal(shared.length, 0, 'nothing to share yet')
  assert.equal(view.shareReceipts, true)
  const t2 = await startDaemon('t2', { modelPort: model.port, hive: { bootstrap: [await t.addr()] } })
  await waitFor(async () => (await t.get('/status')).peers === 1, { what: 't to find t2' })
  await t.askAndWait({ prompt: 'a job whose receipt gets shared' })
  const batch = (await waitFor(() => shared[0], { what: 'receipts to reach the registry' })).body
  assert.deepEqual(Object.keys(batch).sort(), ['peerId', 'receipts', 'sig', 'ts'])
  assert.equal(await verifyObjectByPeer(batch.peerId, batch), true)
  assert.equal(batch.receipts.length, 1)
  assert.deepEqual(Object.keys(batch.receipts[0]).sort(), ['answerHash', 'asker', 'jobId', 'local', 'ms', 'promptHash', 'responder', 'responderSig', 'sig', 'tokens', 'ts'])
  assert.equal(await verifyReceipt(batch.receipts[0]), true)
  assert.equal(JSON.stringify(batch).includes('shared'), false, 'no prompt or answer text')
  await sleep(2500)
  assert.equal(shared.length, 1, 'a receipt is sent once')
  // Opt-out: with shareReceipts off, heartbeats continue and receipts stay home.
  assert.equal((await t.post('/telemetry', { shareReceipts: false })).body.shareReceipts, false)
  assert.equal(t.readConfig().telemetry.shareReceipts, false)
  await t.askAndWait({ prompt: 'a job whose receipt stays home' })
  const beats = received.length
  await waitFor(() => received.length >= beats + 2, { what: 'two more heartbeats' })
  assert.equal(shared.length, 1)
  await t2.stop()

  // Telemetry is separate from the hive: with the hive off it still reports.
  await t.post('/enabled', { enabled: false })
  const off = await waitFor(() => received.find((r) => r.body.hive.enabled === false), { what: 'heartbeat with the hive off' })
  assert.deepEqual(off.body.hive, { enabled: false, lend: true, peers: 0, path: 'none' })

  // Off means off, and the setting is written to config.json without losing the URL.
  const res = await t.post('/telemetry', { enabled: false })
  assert.deepEqual([res.status, res.body.enabled, res.body.active], [200, false, false])
  assert.deepEqual([t.readConfig().telemetry.enabled, t.readConfig().telemetry.registryUrl], [false, registryUrl])
  await sleep(1200)
  const count = received.length
  await sleep(2500)
  assert.equal(received.length, count, 'no heartbeat while telemetry is off')
  assert.equal((await t.post('/telemetry', { enabled: 'no' })).status, 400)
  await t.post('/telemetry', { enabled: true })
  await waitFor(() => received.length > count, { what: 'heartbeats to resume' })

  // No registry URL (the default today): nothing is sent, but the preview shows what would be.
  const none = await a.get('/telemetry')
  assert.deepEqual([none.enabled, none.active, none.payload, none.lastSentAt], [true, false, null, null])
  assert.equal(none.preview.peerId, ids.a)
  await t.stop()
})

test('friends, messages and buzz', async () => {
  // Two daemons that have never met: the invite code carries the address.
  const f1 = await startDaemon('f1', { modelPort: model.port, hive: { name: 'Ana' } })
  const f2 = await startDaemon('f2', { modelPort: model.port, hive: { name: 'Beto' } })
  const id1 = (await f1.get('/status')).peerId
  const id2 = (await f2.get('/status')).peerId
  const e1 = await openEvents(f1)
  const e2 = await openEvents(f2)
  const got = (e, type) => waitFor(() => e.events.find((x) => x.type === type), { what: `${type} event` })

  const invite = await f2.post('/friends/invite')
  assert.match(invite.body.code, /^oc1-[A-Za-z0-9_-]+$/)
  assert.equal(invite.body.peerId, id2)
  assert.equal((await f1.post('/friends/add', { code: 'oc1-garbage' })).status, 400)
  assert.equal((await f1.post('/friends/add', { peerId: id1 })).status, 400)
  const added = await f1.post('/friends/add', { code: invite.body.code })
  assert.deepEqual([added.status, added.body.peerId, added.body.state], [200, id2, 'outgoing'])
  assert.deepEqual((await got(e2, 'friend-request')).data.peerId, id1)
  assert.equal(e2.events.find((x) => x.type === 'friend-request').data.name, 'Ana')
  assert.deepEqual((await f2.get('/friends')).map((f) => [f.peerId, f.state, f.name]), [[id1, 'incoming', 'Ana']])
  // Not friends yet: no messages, no buzz.
  assert.deepEqual(await f1.post('/messages', { peer: id2, text: 'too early' }), { status: 403, body: { error: 'not_friends' } })
  assert.equal((await f1.post('/buzz', { peer: id2 })).status, 403)

  assert.equal((await f2.post(`/friends/${id1}/accept`)).body.state, 'friend')
  assert.equal((await got(e1, 'friend-accepted')).data.name, 'Beto')
  const friends = await f1.get('/friends')
  assert.deepEqual(friends.map((f) => [f.peerId, f.state, f.name, f.online, f.path]), [[id2, 'friend', 'Beto', true, 'direct']])

  // A message arrives, signed, and shows up on both sides.
  const sent = await f1.post('/messages', { peer: id2, text: 'hello Beto' })
  assert.deepEqual([sent.status, sent.body.status, sent.body.dir, sent.body.text], [200, 'delivered', 'out', 'hello Beto'])
  const msgEvt = await got(e2, 'message')
  assert.deepEqual([msgEvt.data.peer, msgEvt.data.name, msgEvt.data.text], [id1, 'Ana', 'hello Beto'])
  assert.deepEqual((await f2.get(`/messages?peer=${id1}`)).map((m) => [m.id, m.dir, m.text, m.status]), [[sent.body.id, 'in', 'hello Beto', 'received']])
  assert.equal((await f2.get(`/messages?since=${Date.now() + 1000}`)).length, 0)
  assert.equal((await f1.post('/messages', { peer: id2, text: 'x'.repeat(2001) })).status, 413)
  assert.equal((await f1.post('/messages', { peer: id2, text: '' })).status, 400)

  // Buzz, once per 30 seconds per friend.
  assert.deepEqual(await f1.post('/buzz', { peer: id2 }), { status: 200, body: { ok: true } })
  assert.equal((await got(e2, 'buzz')).data.peer, id1)
  const again = await f1.post('/buzz', { peer: id2 })
  assert.deepEqual([again.status, again.body.error, again.body.retryAfterMs > 25_000], [429, 'cooldown', true])

  // A stranger (connected, not a friend) cannot message or buzz, and a friend's name cannot be borrowed.
  const stranger = await startRawPeer(await f2.addr())
  const social = (msg) => wire(stranger.node, stranger.remote, SOCIAL_PROTOCOL, msg, AbortSignal.timeout(5000))
  const forged = await signObject(stranger.privateKey, { id: randomUUID(), from: id1, to: id2, text: 'I am Ana, honest', ts: Date.now() })
  assert.deepEqual(await social({ type: 'message', ...forged }), { ok: false, error: 'not_friends' })
  assert.deepEqual(await social({ type: 'buzz', ts: Date.now() }), { ok: false, error: 'not_friends' })
  assert.deepEqual(await social({ type: 'friend-accept', name: 'Mallory' }), { ok: false, error: 'no_request' })
  assert.equal((await f2.get('/messages')).length, 1)
  await stranger.node.stop()

  // Offline: the message is queued and delivered when the friend is back.
  await f2.post('/enabled', { enabled: false })
  await got(e1, 'friend-offline')
  assert.equal((await f1.get('/friends'))[0].online, false)
  const queued = await f1.post('/messages', { peer: id2, text: 'while you were away' })
  assert.equal(queued.body.status, 'queued')
  assert.equal((await f1.post('/buzz', { peer: id2 })).status, 429, 'still in cooldown')
  await f2.post('/enabled', { enabled: true })
  await waitFor(async () => (await f2.get('/messages')).some((m) => m.text === 'while you were away'), { what: 'queued message to arrive', timeout: 45_000 })
  await waitFor(async () => (await f1.get(`/messages?peer=${id2}`)).find((m) => m.id === queued.body.id)?.status === 'delivered', { what: 'delivery status' })
  assert.ok(e1.events.some((x) => x.type === 'friend-online'))
  assert.equal(fs.statSync(path.join(f1.home, 'hive', 'social.json')).mode & 0o777, 0o600)

  // Friends and messages survive a restart.
  await f1.stop()
  await f1.start()
  assert.deepEqual((await f1.get('/friends')).map((f) => [f.peerId, f.state]), [[id2, 'friend']])
  assert.equal((await f1.get('/messages')).length, 2)
  await waitFor(async () => (await f1.get('/friends'))[0].online, { what: 'f1 to reconnect to its friend', timeout: 45_000 })

  // Remove, then a request that is declined, then a block.
  assert.deepEqual((await f1.post(`/friends/${id2}/remove`)).body, { ok: true })
  await got(e2, 'friend-removed')
  assert.deepEqual(await f2.get('/friends'), [])
  assert.equal((await f1.post('/friends/add', { peerId: id2 })).body.state, 'outgoing')
  await waitFor(async () => (await f2.get('/friends'))[0]?.state === 'incoming', { what: 'second request' })
  assert.deepEqual((await f2.post(`/friends/${id1}/decline`)).body, { ok: true })
  await waitFor(async () => (await f1.get('/friends')).length === 0, { what: 'decline to reach f1' })
  assert.deepEqual((await f2.post(`/friends/${id1}/block`)).body, { ok: true })
  assert.deepEqual((await f2.get('/friends')).map((f) => [f.peerId, f.state]), [[id1, 'blocked']])
  assert.ok((await f2.get('/reputation')).peers.find((p) => p.peerId === id1).blocked)
  await waitFor(async () => (await f2.get('/status')).connections === 0, { what: 'blocked friend to be dropped' })
  e1.close()
  e2.close()
  await f1.stop()
  await f2.stop()
})

test('a reachable daemon serves as relay and peer-exchange source for two that cannot be dialed (no bootstrap server)', async () => {
  const p = await startDaemon('pub', { modelPort: model.port, hive: { reachability: 'public' } })
  const sp = await p.get('/status')
  assert.deepEqual([sp.servingRelay, sp.reachable, sp.path], [true, true, 'direct'])
  // Like two home machines behind NAT: no open port, and the address they announce is dead.
  const nat = { bootstrap: [await p.addr()], directListen: false, reachability: 'private' }
  const m = await startDaemon('nat1', { modelPort: model.port, hive: { ...nat, announce: ['/ip4/127.0.0.1/tcp/9'] } })
  const n = await startDaemon('nat2', { modelPort: model.port, hive: { ...nat, announce: ['/ip4/127.0.0.1/tcp/19'] } })
  const idn = (await n.get('/status')).peerId
  for (const d of [m, n]) await waitFor(async () => (await d.get('/status')).peers === 2, { what: `${d.name} to reach the relay and the other peer`, timeout: 60_000 })
  const sm = await m.get('/status')
  assert.deepEqual([sm.servingRelay, sm.reachable, sm.path], [false, false, 'relay'])
  assert.ok(sm.listenAddrs.some((x) => x.includes(`/p2p/${sp.peerId}/p2p-circuit`)), 'reserved a slot on the reachable peer')
  const peers = await m.get('/peers')
  assert.deepEqual([peers.find((x) => x.peerId === idn).path, peers.find((x) => x.peerId === idn).relayed], ['relay', true])
  assert.deepEqual([peers.find((x) => x.peerId === sp.peerId).path, peers.find((x) => x.peerId === sp.peerId).relayed], ['direct', false])
  assert.ok((m.output + n.output).includes('through a relay after the direct dial failed'))

  const job = await m.askAndWait({ prompt: 'through a peer relay', to: [idn] })
  assert.deepEqual(job.answers.map((x) => [x.peer, x.valid, x.path, x.text]), [[idn, true, 'relay', 'answer from nat2: through a peer relay']], JSON.stringify(job) + m.output.slice(-600) + n.output.slice(-600))
  // Direct and low-latency peers are preferred: with one answer wanted, the reachable peer is chosen.
  const pick = await m.askAndWait({ prompt: 'who answers', peers: 1 })
  assert.deepEqual(pick.answers.map((x) => [x.peer, x.path]), [[sp.peerId, 'direct']])

  // Opt-out: a reachable daemon with serveRelay off does not relay.
  const q = await startDaemon('norelay', { modelPort: model.port, hive: { reachability: 'public', serveRelay: false } })
  assert.equal((await q.get('/status')).servingRelay, false)
  for (const d of [p, m, n, q]) await d.stop()
})

test('latency: overhead the hive adds to one question on localhost', async (t) => {
  const overheads = []
  for (let i = 0; i < 10; i++) {
    const job = await a.askAndWait({ prompt: `latency ${i}`, to: [ids.b] })
    assert.equal(job.answers[0].valid, true)
    overheads.push(job.answers[0].ms - MODEL_DELAY_MS)
  }
  overheads.sort((x, y) => x - y)
  const mean = overheads.reduce((x, y) => x + y, 0) / overheads.length
  t.diagnostic(`hive overhead over a ${MODEL_DELAY_MS} ms model call, 10 asks: min ${overheads[0]} ms, median ${overheads[5]} ms, mean ${mean.toFixed(1)} ms, max ${overheads[9]} ms`)
  assert.ok(overheads[5] < 300, `median overhead ${overheads[5]} ms`)
})

test('prepared, not enabled: ledger adapters and plan flags', async () => {
  const zero = new ZeroGAdapter()
  await assert.rejects(zero.publishReceiptBatch([]), /not enabled/)
  await assert.rejects(zero.attestNode({}), /not enabled/)
  await assert.rejects(zero.readBalance('x'), /not enabled/)
  const logs = []
  assert.equal(createLedgerAdapter('0g', { me: 'x', summary: () => ({ credits: 3 }) }, (m) => logs.push(m)).name, 'local')
  assert.equal(logs.length, 1)
  const local = createLedgerAdapter('local', { me: 'x', summary: () => ({ credits: 3 }) })
  assert.deepEqual(await local.readBalance('x'), { credits: 3, source: 'local' })
  assert.deepEqual(await local.publishReceiptBatch([1, 2]), { published: 0, kept: 2, ref: null })
  assert.deepEqual(features('pro').map((f) => [f.id, f.active]), [['priority', false], ['fanout', false], ['private_relay', false], ['concurrency', false]])
  const plan = await a.get('/plan')
  assert.deepEqual([plan.plan, plan.effective, plan.features.every((f) => f.active === false)], ['free', 'free', true])
  assert.deepEqual([(await a.get('/status')).plan, (await a.get('/status')).ledgerBackend], ['free', 'local'])
})

test('collusion signals (pure function): each signal, and the false positives that must not ban', async () => {
  const { COLLUSION, analyze, offenders } = await import('../src/collusion.mjs')
  const now = Date.UTC(2026, 5, 1)
  let n = 0
  // One receipt. Honest defaults: varied prompts, varied sizes and times.
  const r = (asker, responder, at, over = {}) => {
    n++
    return { jobId: `j${n}`, asker, responder, promptHash: `p${n}`, answerHash: `a${n}`, tokens: 60 + (n * 37) % 200, ms: 3000 + (n * 911) % 9000, ts: now - at, ...over }
  }
  const hours = (h) => h * 3600_000
  const jitter = (i) => hours(i * 5) + ((i * 7919) % 97) * 60_000 // irregular gaps of about five hours
  const run = (list) => analyze(list, COLLUSION, now)
  const signalsOf = (res, peer) => (res.peers.get(peer)?.signals ?? []).map((s) => s.signal).sort()

  // A healthy network: everyone trades with several others, nothing regular.
  const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
  const healthy = []
  for (let i = 0; i < 120; i++) {
    const a = names[i % 8]
    const b = names[(i * 3 + 1 + (i % 5)) % 8]
    if (a !== b) healthy.push(r(a, b, jitter(i)))
  }
  const clean = run(healthy)
  assert.equal(clean.peers.size, 0, JSON.stringify([...clean.peers]))
  assert.equal(clean.zeroPairs.size, 0)
  assert.equal(offenders(clean).length, 0)

  // reciprocity: two friends who mostly serve each other. Zero-value receipts, NOT a ban.
  const friends = [...healthy]
  for (let i = 0; i < 30; i++) friends.push(i % 2 ? r('X', 'Y', jitter(i)) : r('Y', 'X', jitter(i)))
  const fr = run(friends)
  assert.deepEqual(signalsOf(fr, 'X'), ['reciprocity'])
  assert.deepEqual(signalsOf(fr, 'Y'), ['reciprocity'])
  assert.deepEqual([...fr.zeroPairs], ['X|Y'])
  assert.equal(fr.peers.get('X').trust, 0.85)
  assert.equal(offenders(fr).length, 0, 'friends helping each other are never blocked for that alone')
  assert.deepEqual(fr.peers.get('X').signals[0].evidence[0], { with: 'Y', receipts: 30, each: [15, 15], shareOfActivity: 1 })
  // A lender who also serves the rest of the network is not flagged for a busy pair.
  const busy = [...healthy]
  for (let i = 0; i < 12; i++) busy.push(i % 2 ? r('A', 'B', jitter(i) + 1000) : r('B', 'A', jitter(i) + 1000))
  assert.deepEqual(signalsOf(run(busy), 'A'), [])
  // One-way traffic (a heavy user of one good lender) is not reciprocity.
  const oneWay = [...healthy]
  for (let i = 0; i < 30; i++) oneWay.push(r('X', 'Y', jitter(i)))
  assert.deepEqual(signalsOf(run(oneWay), 'X'), [])

  // closed_cluster: four peers whose receipts never leave the set.
  const ring = [...healthy]
  const set = ['P', 'Q', 'R', 'S']
  for (let i = 0; i < 40; i++) ring.push(r(set[i % 4], set[(i + 1 + (i % 3)) % 4], jitter(i)))
  const cl = run(ring)
  for (const m of set) assert.ok(signalsOf(cl, m).includes('closed_cluster'), `${m} flagged`)
  assert.equal(cl.zeroPairs.has('P|Q') && cl.zeroPairs.has('R|S'), true)
  assert.equal(offenders(cl).length, 0, 'a closed set alone (a family, a lab) is zero-valued, not banned')
  assert.ok(cl.peers.get('P').trust >= 0.65)
  assert.deepEqual(signalsOf(cl, 'A'), [], 'the rest of the network is untouched')
  // The same four, but most of their work is for outsiders: not closed.
  const open = [...ring]
  for (let i = 0; i < 60; i++) open.push(r(names[i % 8], set[i % 4], jitter(i) + 5000))
  assert.equal(set.some((m) => signalsOf(run(open), m).includes('closed_cluster')), false)

  // regular_timing: a script firing every 10 minutes sharp.
  const clock = [...healthy]
  for (let i = 0; i < 12; i++) clock.push(r('X', 'Y', i * 600_000))
  assert.deepEqual(signalsOf(run(clock), 'X'), ['regular_timing'])
  assert.deepEqual(signalsOf(run(clock), 'Y'), ['regular_timing'])
  // A person asking about every ten minutes, give or take a few: not regular.
  const human = [...healthy]
  for (let i = 0; i < 12; i++) human.push(r('X', 'Y', i * 600_000 + ((i * 7919) % 13) * 20_000))
  assert.deepEqual(signalsOf(run(human), 'X'), [])

  // burst: more receipts for one pair in a minute than the default rate limit allows.
  const burst = [...healthy]
  for (let i = 0; i < 9; i++) burst.push(r('X', 'Y', i * 4000 + ((i * 31) % 7) * 300))
  assert.deepEqual(signalsOf(run(burst), 'X'), ['burst'])
  const six = [...healthy]
  for (let i = 0; i < 6; i++) six.push(r('X', 'Y', i * 4000 + ((i * 31) % 7) * 300))
  assert.deepEqual(signalsOf(run(six), 'X'), [], 'six in a minute is allowed')

  // duplicate_prompts: the same prompt hash over and over.
  const dup = [...healthy]
  for (let i = 0; i < 6; i++) dup.push(r('X', 'Y', jitter(i), { promptHash: 'same' }))
  assert.deepEqual(signalsOf(run(dup), 'X'), ['duplicate_prompts'])
  const retry = [...healthy]
  for (let i = 0; i < 3; i++) retry.push(r('X', 'Y', jitter(i), { promptHash: 'same' }))
  assert.deepEqual(signalsOf(run(retry), 'X'), [], 'asking the same thing three times is not a pattern')

  // canned_answers: one answer for different prompts. Blames the responder only.
  const canned = [...healthy]
  for (let i = 0; i < 4; i++) canned.push(r(names[i], 'Y', jitter(i), { answerHash: 'boilerplate' }))
  const cn = run(canned)
  assert.deepEqual(signalsOf(cn, 'Y'), ['canned_answers'])
  assert.deepEqual(signalsOf(cn, 'A'), [])

  // identical_fingerprint: every receipt the same size and duration.
  const print = [...healthy]
  for (let i = 0; i < 10; i++) print.push(r('X', 'Y', jitter(i), { tokens: 128, ms: 4000 + i }))
  assert.deepEqual(signalsOf(run(print), 'X'), ['identical_fingerprint'])

  // too_fast: more tokens than the time allows.
  const fast = [...healthy]
  for (let i = 0; i < 4; i++) fast.push(r('X', 'Y', jitter(i), { tokens: 900, ms: 300 }))
  assert.deepEqual(signalsOf(run(fast), 'Y'), ['too_fast'])
  assert.deepEqual(signalsOf(run(fast), 'X'), ['too_fast'], 'the asker signed a time it measured itself')
  assert.equal(run(fast).peers.get('Y').trust, 0.6)
  assert.equal(offenders(run(fast)).length, 0, 'one hard signal lowers trust but does not block')

  // A farm: two nodes trading scripted jobs. Several signals together: blocked.
  const farm = [...healthy]
  for (let i = 0; i < 40; i++) farm.push(r(i % 2 ? 'X' : 'Y', i % 2 ? 'Y' : 'X', i * 30_000, { promptHash: `farm${i % 2}`, tokens: 200, ms: 1000 }))
  const fm = run(farm)
  assert.deepEqual(signalsOf(fm, 'X'), ['duplicate_prompts', 'identical_fingerprint', 'reciprocity', 'regular_timing'])
  assert.deepEqual(offenders(fm).map((o) => o.peerId).sort(), ['X', 'Y'])
  assert.ok(fm.peers.get('X').trust < COLLUSION.blockBelow)
  // Friends with ONE other signal (their two machines produce similar-sized answers): still no ban.
  const twins = [...healthy]
  for (let i = 0; i < 30; i++) twins.push(r(i % 2 ? 'X' : 'Y', i % 2 ? 'Y' : 'X', jitter(i), { tokens: 128, ms: 4000 }))
  const tw = run(twins)
  assert.deepEqual(signalsOf(tw, 'X'), ['identical_fingerprint', 'reciprocity'])
  assert.equal(offenders(tw).length, 0)

  // Old receipts fall out of the window; duplicates of one receipt count once.
  assert.equal(run(farm.map((x) => ({ ...x, ts: x.ts - COLLUSION.windowMs - hours(48) }))).stats.receipts, 0)
  assert.equal(run([...farm, ...farm]).stats.receipts, farm.length)

  // Repeat offences double the block: 24 h, 48 h, 96 h. A block voids the unsettled receipts.
  const { Reputation } = await import('../src/reputation.mjs')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opencores-hive-test-rep-'))
  onCleanup(() => fs.rmSync(dir, { recursive: true, force: true }))
  const rep = new Reputation(path.join(dir, 'reputation.json'))
  assert.deepEqual([rep.blockEscalating('X', 'one'), rep.blockEscalating('X', 'two'), rep.blockEscalating('X', 'three')], [24, 48, 96])
  assert.equal(rep.isBlocked('X'), true)
  const voids = rep.voids().get('X')
  assert.equal(voids.length, 3)
  assert.ok(voids[0].to - voids[0].from === 24 * 3600_000)
  rep.flush() // write now, so nothing is written after the temp directory is removed
})
