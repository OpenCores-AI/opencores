// Shared learning (/opencores/learn/1.0.0): real daemon processes on localhost
// with temporary homes, raw libp2p peers in this process playing hostile or
// maintainer nodes, and, for the last test, the learning engine (python3 -m
// learn) in mock mode at both ends. Files the engine would write (identity,
// outbox, switches) are written directly by the other tests.
import assert from 'node:assert/strict'
import { execFile, spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { generateKeyPair } from '@libp2p/crypto/keys'
import { multiaddr } from '@multiformats/multiaddr'
import { signObject, verifyObjectByPeer } from '../src/identity.mjs'
import { CHUNK_SIZE, checkEnvelope, decodeLongCode, normaliseCode, offerBody, pairProof } from '../src/learnshare.mjs'
import { LEARN_PROTOCOL, SIGNED_PROTOCOL, request as wire, serve } from '../src/protocol.mjs'
import { HIVE_DIR, cleanupAll, onCleanup, openEvents, startDaemon, startMockModel, startRawPeer, waitFor } from './helpers.mjs'

const APP_DIR = path.resolve(HIVE_DIR, '..')
const sha = (buf) => createHash('sha256').update(buf).digest('hex')
const IDENT = { format: 'opencores-adapter/1', share_version: 1, model: 'Mock-1', base_sha256: 'b'.repeat(64), pack_sha256: 'c'.repeat(64), suite_sha256: 'd'.repeat(64), serving_format: 'mock' }
const BASE = { model: 'Mock-1', base_sha256: IDENT.base_sha256, pack_sha256: IDENT.pack_sha256, suite_sha256: IDENT.suite_sha256 }

let model, maintainer, env
let a, b, c
const ids = {}

const shareDir = (d) => path.join(d.home, 'learn', 'share')
function writeFile (file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data))
}
const identity = (d, over = {}) => writeFile(path.join(shareDir(d), 'identity.json'), { ...IDENT, ...over })
const switches = (d, { share = false, devices = false, friends = false, project = false } = {}) =>
  writeFile(path.join(shareDir(d), 'settings.json'), { share, receive: { devices, friends, project } })

function manifestFor (data, over = {}) {
  const chunks = []
  for (let i = 0; i * CHUNK_SIZE < data.length; i++) chunks.push(sha(data.subarray(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE)))
  return {
    format: 'opencores-adapter/1',
    share_version: 1,
    adapter: { sha256: sha(data), bytes: data.length, format: 'mock', chunk_size: CHUNK_SIZE, chunks },
    base: { ...BASE },
    engine: { share_version: 1, sha256: 'e'.repeat(64) },
    lora: { rank: 8, alpha: 16, tensors: 0 },
    generation: 'gen-0002',
    created_at: 1,
    parent: null,
    training: { examples: 120, own_examples: 60, replay_examples: 60 },
    gate: { coding: { before: 0.5, after: 0.9, wins: 20, losses: 1 } },
    private_data: false,
    audience: ['devices', 'friends'],
    ...over
  }
}

/** What `learn share sync` leaves in the outbox: the adapter and the engine's manifest (no trainer, no signature). */
function outbox (d, data, over = {}) {
  const m = manifestFor(data, over)
  fs.rmSync(path.join(shareDir(d), 'outbox'), { recursive: true, force: true })
  writeFile(path.join(shareDir(d), 'outbox', m.adapter.sha256, 'adapter.mock.json'), data)
  writeFile(path.join(shareDir(d), 'outbox', m.adapter.sha256, 'manifest.json'), m)
  return m.adapter.sha256
}

async function envelope (key, trainer, data, over = {}, maintainerKey = null) {
  const manifest = { ...manifestFor(data, over), trainer }
  const sigs = [{ by: 'node', sig: (await signObject(key, offerBody(manifest))).sig }]
  if (maintainerKey) sigs.push({ by: 'maintainer', sig: (await signObject(maintainerKey, offerBody(manifest))).sig })
  return { v: 1, kind: 'adapter-offer', manifest, sigs, attestations: [] }
}

const inboxState = (d, id) => { try { return JSON.parse(fs.readFileSync(path.join(shareDir(d), 'inbox', id, 'state.json'), 'utf8')) } catch { return null } }
const status = (d) => d.get('/learn/status')
const sync = (d) => d.post('/learn/sync', {})

async function pair (x, y) {
  const { body } = await x.post('/learn/pair/start', {})
  const res = await y.post('/learn/pair/join', { code: body.code })
  assert.equal(res.status, 200, JSON.stringify(res.body))
  return body
}

/** A raw peer that answers the learn protocol with `handler(msg, remote)`. */
async function learnPeer (addr, handler) {
  const p = await startRawPeer()
  await serve(p.node, LEARN_PROTOCOL, handler, { maxBytes: 200 * 1024 })
  p.remote = (await p.node.dial(multiaddr(addr))).remotePeer
  p.say = (msg) => wire(p.node, p.remote, LEARN_PROTOCOL, msg, AbortSignal.timeout(10_000), 512 * 1024)
  return p
}

/** A raw peer pairs with daemon `d` through d's long code, as a real device would. */
async function pairRaw (p, d) {
  const { body } = await d.post('/learn/pair/start', {})
  const { code, peerId } = decodeLongCode(body.longCode)
  assert.equal(peerId, ids[d.name])
  const nonce = randomBytes(16).toString('hex')
  const res = await p.say({ type: 'pair', nonce, proof: pairProof(code, 'hello', p.id, peerId, nonce), name: 'Raw box' })
  assert.equal(res.ok, true, JSON.stringify(res))
  assert.equal(res.proof, pairProof(code, 'ack', peerId, p.id, nonce, res.nonce))
}

/** Serves chunks of `data` for offer `id` (optionally corrupted). */
const chunkServer = (getData, corrupt = null) => (msg) => {
  if (msg?.type !== 'chunk') return { ok: false, error: 'bad_request' }
  const data = getData()
  let buf = data.subarray(msg.index * CHUNK_SIZE, (msg.index + 1) * CHUNK_SIZE)
  if (corrupt) buf = corrupt(Buffer.from(buf), msg.index)
  return { id: msg.id, index: msg.index, data: buf.toString('base64') }
}

before(async () => {
  model = await startMockModel()
  maintainer = await generateKeyPair('Ed25519')
  env = { OPENCORES_MAINTAINER_PUBKEY: Buffer.from(maintainer.publicKey.raw).toString('base64') }
  a = await startDaemon('a', { modelPort: model.port, env, hive: { name: 'Studio Mac' } })
  const bootstrap = [await a.addr()]
  b = await startDaemon('b', { modelPort: model.port, env, hive: { bootstrap, name: 'Laptop' } })
  c = await startDaemon('c', { modelPort: model.port, env, hive: { bootstrap, name: 'Friend' } })
  for (const d of [a, b, c]) ids[d.name] = (await d.get('/status')).peerId
  for (const d of [b, c]) await waitFor(async () => (await d.get('/status')).connections >= 1, { what: `${d.name} to reach a` })
})

after(async () => {
  await cleanupAll()
})

test('codes: normalised as typed, long codes carry the machine, bad envelopes are caught', () => {
  assert.equal(normaliseCode('abcd-efgh-jkmn'), 'ABCDEFGHJKMN')
  assert.equal(normaliseCode(' o1il 2345 6789 '), '011123456789')
  assert.equal(normaliseCode('short'), null)
  assert.equal(normaliseCode('ABCD-EFGH-JKMU'), null, 'U is not in the alphabet')
  assert.equal(decodeLongCode('ocdev1-!!!'), null)
  assert.equal(checkEnvelope(null), 'bad_manifest')
  const m = { ...manifestFor(Buffer.from('x')), trainer: ids.a }
  assert.equal(checkEnvelope({ v: 1, kind: 'adapter-offer', manifest: m, sigs: [{ by: 'node', sig: 'x' }], attestations: [] }), null)
  assert.equal(checkEnvelope({ v: 1, kind: 'adapter-offer', manifest: { ...m, audience: ['everyone'] }, sigs: [{ by: 'node', sig: 'x' }] }), 'bad_manifest')
  assert.equal(checkEnvelope({ v: 1, kind: 'adapter-offer', manifest: { ...m, adapter: { ...m.adapter, chunk_size: 1024 } }, sigs: [{ by: 'node', sig: 'x' }] }), 'bad_manifest')
})

test('pairing: a one-time short code, wrong codes, the attempt limit, unpairing and the long code', async () => {
  const events = await openEvents(a)
  const { body: started } = await a.post('/learn/pair/start', {})
  assert.match(started.code, /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/)
  assert.ok(started.longCode.startsWith('ocdev1-'))
  assert.ok((await status(a)).pairing.expiresAt > Date.now())
  const wrong = await b.post('/learn/pair/join', { code: started.code.replace(/^./, (ch) => (ch === 'A' ? 'B' : 'A')) })
  assert.deepEqual([wrong.status, wrong.body.error], [403, 'bad_code'])
  assert.equal((await b.post('/learn/pair/join', { code: 'not a code' })).body.error, 'invalid_code')
  const ok = await b.post('/learn/pair/join', { code: started.code.toLowerCase() })
  assert.equal(ok.status, 200)
  assert.deepEqual([ok.body.device.peerId, ok.body.device.name], [ids.a, 'Studio Mac'])
  assert.deepEqual((await status(a)).devices.map((d) => [d.peerId, d.name]), [[ids.b, 'Laptop']])
  assert.equal((await status(a)).pairing, null, 'one-time: the session is closed')
  assert.equal((await b.post('/learn/pair/join', { code: started.code })).status, 404, 'the same code cannot be used twice')
  await waitFor(() => events.events.find((e) => e.type === 'device-paired'), { what: 'device-paired event' })

  // Five wrong attempts close the session.
  const { body: s2 } = await a.post('/learn/pair/start', {})
  for (let i = 0; i < 5; i++) await c.post('/learn/pair/join', { code: 'ZZZZ-ZZZZ-ZZZ' + i })
  assert.equal((await status(a)).pairing, null)
  assert.equal((await c.post('/learn/pair/join', { code: s2.code })).status, 404, 'too late, even with the right code')
  assert.equal((await status(c)).devices.length, 0)

  // Unpairing on one side removes it on both; the long code pairs again.
  assert.equal((await b.post(`/learn/devices/${ids.a}/remove`, {})).status, 200)
  await waitFor(async () => (await status(a)).devices.length === 0, { what: 'a to drop b' })
  const { body: s3 } = await a.post('/learn/pair/start', {})
  // Loopback goes last in the long code (another computer would dial itself), when there is anything else.
  const hints = decodeLongCode(s3.longCode).addrs
  if (hints.some((s) => !s.startsWith('/ip4/127.'))) assert.ok(!hints[0].startsWith('/ip4/127.'), hints.join(' '))
  // A long code whose machine cannot be reached says so, instead of "no computer with this code".
  const gone = await startRawPeer()
  await gone.node.stop()
  const unreachable = `ocdev1-${Buffer.from(JSON.stringify({ p: gone.id, a: [`/ip4/127.0.0.1/tcp/9/p2p/${gone.id}`], c: decodeLongCode(s3.longCode).code })).toString('base64url')}`
  const unr = await b.post('/learn/pair/join', { code: unreachable })
  assert.deepEqual([unr.status, unr.body.error], [404, 'device_unreachable'])
  assert.equal((await b.post('/learn/pair/join', { code: s3.longCode })).status, 200)
  assert.deepEqual((await status(a)).devices.map((d) => d.peerId), [ids.b])
  await waitFor(() => fs.existsSync(path.join(a.home, 'hive', 'learning.json')), { what: 'learning.json' })
  assert.equal(fs.statSync(path.join(a.home, 'hive', 'learning.json')).mode & 0o777, 0o600)
  events.close()
})

let offerId, offerData
test('between two paired devices: announced, fetched in chunks, every hash checked, left for the engine', async () => {
  for (const d of [a, b, c]) identity(d)
  switches(a, { share: true })
  switches(b, { devices: true })
  offerData = randomBytes(2 * CHUNK_SIZE + 1000)
  offerId = outbox(a, offerData)
  const events = await openEvents(b)
  await sync(a)
  const st = await waitFor(() => inboxState(b, offerId)?.state === 'complete' && inboxState(b, offerId), { what: 'b to receive the adapter' })
  assert.deepEqual([st.group, st.from, st.trainer, st.name, st.done, st.total], ['devices', ids.a, ids.a, 'Studio Mac', 3, 3])
  const dir = path.join(shareDir(b), 'inbox', offerId)
  assert.deepEqual(fs.readFileSync(path.join(dir, 'adapter.mock.json')), offerData)
  assert.equal(fs.existsSync(path.join(dir, 'adapter.part')), false)
  const envl = JSON.parse(fs.readFileSync(path.join(dir, 'envelope.json'), 'utf8'))
  assert.equal(envl.manifest.trainer, ids.a, 'the daemon adds its node id and signs')
  assert.equal(await verifyObjectByPeer(ids.a, { ...offerBody(envl.manifest), sig: envl.sigs[0].sig }), true)
  assert.deepEqual(envl.attestations, [])
  const sa = await status(a)
  assert.equal(sa.offer.id, offerId)
  assert.deepEqual(sa.offer.audience, ['devices', 'friends'])
  assert.equal(sa.stats.chunksServed, 3)
  assert.equal((await status(b)).transfers[0].state, 'complete')
  assert.ok(events.events.some((e) => e.type === 'learn-received' && e.data.id === offerId))
  // Announcing again changes nothing: it is already here.
  assert.deepEqual(await (await learnPeer(await b.addr(), () => ({}))).say({ type: 'list' }), { offers: [] }, 'b offers nothing')
  events.close()
})

test('a friend is refused until marked "trusted for learning", in both directions; the friends switch must be on', async () => {
  const { body: inv } = await c.post('/friends/invite', {})
  await a.post('/friends/add', { code: inv.code })
  await waitFor(async () => (await c.get('/friends')).some((f) => f.peerId === ids.a && f.state === 'incoming'), { what: 'friend request' })
  await c.post(`/friends/${ids.a}/accept`, {})
  await waitFor(async () => (await a.get('/friends')).some((f) => f.peerId === ids.c && f.state === 'friend'), { what: 'friendship' })
  assert.equal((await a.get('/friends')).find((f) => f.peerId === ids.c).learnTrusted, false, 'a friend for messages only')
  switches(c, { friends: true })
  const asked = await learnPeer(await a.addr(), () => ({}))
  assert.equal((await wire(asked.node, asked.remote, LEARN_PROTOCOL, { type: 'chunk', id: offerId, index: 0 }, AbortSignal.timeout(5000), 512 * 1024)).error, 'not_allowed', 'strangers get no chunks')

  // a trusts c (so a offers to c), c does not trust a yet: c refuses.
  assert.equal((await a.post(`/friends/${ids.c}/learning`, { trusted: true })).body.learnTrusted, true)
  await sync(a)
  await waitFor(async () => (await status(c)).refused.some((r) => r.from === ids.a && r.reason === 'untrusted'), { what: 'c to refuse an untrusted friend' })
  assert.equal(inboxState(c, offerId), null)

  // c trusts a, but the friends switch is off: refused for that reason.
  switches(c, { devices: true })
  await c.post(`/friends/${ids.a}/learning`, { trusted: true })
  await sync(c)
  await waitFor(async () => (await status(c)).refused.some((r) => r.from === ids.a && r.reason === 'group_off'), { what: 'c to refuse with the switch off' })
  assert.equal(inboxState(c, offerId), null)

  // Both trust, switch on: c asks a for its offers and fetches it.
  switches(c, { friends: true })
  await c.post(`/friends/${ids.a}/learning`, { trusted: true })
  await sync(c)
  const st = await waitFor(() => inboxState(c, offerId)?.state === 'complete' && inboxState(c, offerId), { what: 'c to receive from a trusted friend' })
  assert.equal(st.group, 'friends')
  assert.deepEqual((await status(c)).trustedFriends, [ids.a])
  // Untrusting a friend drops what came from it.
  await c.post(`/friends/${ids.a}/learning`, { trusted: false })
  assert.equal(inboxState(c, offerId), null)
  assert.equal((await c.post(`/friends/${ids.b}/learning`, { trusted: true })).status, 403, 'only friends can be trusted')
})

test('a version learned from the user\'s own work goes only to their own devices', async () => {
  switches(c, { friends: true })
  await c.post(`/friends/${ids.a}/learning`, { trusted: true })
  const priv = randomBytes(5000)
  const id = outbox(a, priv, { private_data: true, audience: ['devices'] })
  await sync(a)
  await waitFor(() => inboxState(b, id)?.state === 'complete', { what: 'b (a device) to receive it' })
  await sync(c)
  assert.equal(inboxState(c, id), null, 'a trusted friend does not get it')
  const fromC = await learnPeer(await c.addr(), () => ({}))
  assert.ok(fromC)
  // Back to the shared version for the next tests.
  outbox(a, offerData)
  await sync(a)
  fs.rmSync(path.join(shareDir(b), 'inbox', id), { recursive: true, force: true })
})

test('hostile sender: tampered chunks, a manifest changed after signing, wrong base or pack, oversize, strangers', async () => {
  let data = randomBytes(CHUNK_SIZE + 500)
  const raw = await learnPeer(await b.addr(), chunkServer(() => data, (buf) => { buf[0] ^= 0xff; return buf }))
  await pairRaw(raw, b)
  assert.ok((await status(b)).devices.some((d) => d.peerId === raw.id))
  const offer = async (over = {}, d = data) => raw.say({ type: 'announce', envelope: await envelope(raw.privateKey, raw.id, d, over) })

  // Every chunk it serves is corrupted: dropped as tampered after three bad chunks, never accepted again.
  const env1 = await envelope(raw.privateKey, raw.id, data)
  assert.deepEqual(await raw.say({ type: 'announce', envelope: env1 }), { ok: true, want: true })
  const id1 = env1.manifest.adapter.sha256
  await waitFor(async () => (await status(b)).refused.some((r) => r.id === id1 && r.reason === 'tampered'), { what: 'tampered chunks to be refused' })
  assert.equal(inboxState(b, id1), null)
  assert.deepEqual(await raw.say({ type: 'announce', envelope: env1 }), { ok: false, error: 'tampered' })
  assert.ok((await b.get('/reputation')).peers.find((p) => p.peerId === raw.id).score < 0.5)
  // That refusal is final for that sender only: the same bytes, served intact by another device, still arrive.
  const good = await learnPeer(await b.addr(), chunkServer(() => data))
  await pairRaw(good, b)
  assert.deepEqual(await good.say({ type: 'announce', envelope: await envelope(good.privateKey, good.id, data) }), { ok: true, want: true })
  await waitFor(() => inboxState(b, id1)?.state === 'complete', { what: 'the intact copy from another device' })
  // While the engine tests it (moved to quarantine), the same offer is not fetched a second time.
  fs.mkdirSync(path.join(shareDir(b), 'received'), { recursive: true })
  fs.renameSync(path.join(shareDir(b), 'inbox', id1), path.join(shareDir(b), 'received', id1))
  assert.deepEqual(await good.say({ type: 'announce', envelope: await envelope(good.privateKey, good.id, data) }), { ok: true, want: false })
  assert.equal(inboxState(b, id1), null)
  fs.rmSync(path.join(shareDir(b), 'received', id1), { recursive: true, force: true })
  await b.post(`/learn/devices/${good.id}/remove`, {})
  assert.match(b.output, /refused adapter [0-9a-f]{12} from \S+: tampered/, 'every refusal is in the log, with its reason')

  // A manifest edited after signing (a bigger rank, another base) does not verify.
  const env2 = await envelope(raw.privateKey, raw.id, randomBytes(100))
  env2.manifest.lora.rank = 4
  assert.deepEqual(await raw.say({ type: 'announce', envelope: env2 }), { ok: false, error: 'bad_signature' })
  // Signed, but not for this computer's model, pack or format.
  data = randomBytes(200)
  assert.deepEqual(await offer({ base: { ...BASE, base_sha256: '1'.repeat(64) } }), { ok: false, error: 'wrong_base' })
  assert.deepEqual(await offer({ base: { ...BASE, pack_sha256: '2'.repeat(64) } }), { ok: false, error: 'wrong_pack' })
  assert.deepEqual(await offer({ adapter: { ...manifestFor(data).adapter, format: 'gguf-lora' } }), { ok: false, error: 'wrong_format' })
  // Too large, or a rank above the limit: refused before a byte is downloaded.
  const huge = { sha256: 'f'.repeat(64), bytes: 200 * 1024 * 1024, format: 'mock', chunk_size: CHUNK_SIZE, chunks: Array.from({ length: 800 }, () => 'f'.repeat(64)) }
  assert.deepEqual(await offer({ adapter: huge }), { ok: false, error: 'too_large' })
  assert.deepEqual(await offer({ lora: { rank: 512, alpha: 16, tensors: 0 } }), { ok: false, error: 'rank_too_high' })
  // Chunks of the wrong length are as bad as wrong bytes.
  const short = await learnPeer(await b.addr(), chunkServer(() => data, (buf) => buf.subarray(1)))
  await pairRaw(short, b)
  const env3 = await envelope(short.privateKey, short.id, data)
  assert.deepEqual(await short.say({ type: 'announce', envelope: env3 }), { ok: true, want: true })
  await waitFor(async () => (await status(b)).refused.some((r) => r.id === env3.manifest.adapter.sha256 && r.reason === 'tampered'), { what: 'short chunks to be refused' })
  // A stranger (not paired, not a friend) is refused whatever it sends, and nothing is kept.
  const stranger = await learnPeer(await b.addr(), chunkServer(() => data))
  assert.deepEqual(await stranger.say({ type: 'announce', envelope: await envelope(stranger.privateKey, stranger.id, data) }), { ok: false, error: 'untrusted' })
  // A device cannot pass off another machine's work as its own.
  assert.deepEqual(await raw.say({ type: 'announce', envelope: await envelope(stranger.privateKey, stranger.id, data) }), { ok: false, error: 'untrusted' })
  const refused = (await status(b)).refused
  assert.ok(refused.some((r) => r.from === raw.id && r.reason === 'untrusted'))
  assert.ok(!refused.some((r) => r.from === stranger.id), 'refusals from strangers are not stored')
  assert.ok(!fs.readdirSync(path.join(shareDir(b), 'inbox')).includes(sha(data)))
  for (const p of [raw, short, stranger]) await b.post(`/learn/devices/${p.id}/remove`, {}).catch(() => {})
})

test('resume after a dropped connection: the chunks already here are kept', async () => {
  const e = await startDaemon('e', { modelPort: model.port, env, hive: { name: 'Big box', learnUploadKBps: 192 } })
  const f = await startDaemon('f', { modelPort: model.port, env, hive: { name: 'Small', bootstrap: [await e.addr()] } })
  ids.e = (await e.get('/status')).peerId
  await waitFor(async () => (await f.get('/status')).connections >= 1, { what: 'f to reach e' })
  await pair(e, f)
  identity(e)
  identity(f)
  switches(e, { share: true })
  switches(f, { devices: true })
  const data = randomBytes(6 * CHUNK_SIZE)
  const id = outbox(e, data)
  await sync(e)
  const mid = await waitFor(() => (inboxState(f, id)?.done ?? 0) >= 2 && inboxState(f, id), { timeout: 30_000, what: 'two chunks' })
  await e.stop()
  await new Promise((resolve) => setTimeout(resolve, 1500))
  const cut = inboxState(f, id)
  assert.equal(cut.state, 'downloading')
  assert.ok(cut.done >= mid.done && cut.done < 6)
  await e.start()
  await waitFor(() => inboxState(f, id)?.state === 'complete', { timeout: 60_000, what: 'f to finish after e is back' })
  assert.deepEqual(fs.readFileSync(path.join(shareDir(f), 'inbox', id, 'adapter.mock.json')), data)
  const served = (await status(e)).stats.chunksServed
  assert.ok(served <= 6 - cut.done + 1 && served < 6, `after the restart only the missing chunks were sent (${served}, had ${cut.done})`)
  await e.stop()
  await f.stop()
})

test('several chunks in flight, and a busy sender is asked again a few seconds later', async () => {
  switches(b, { devices: true })
  const data = randomBytes(8 * CHUNK_SIZE)
  let busy = 2
  let inFlight = 0
  let most = 0
  const serveData = chunkServer(() => data)
  const p = await learnPeer(await b.addr(), async (msg) => {
    if (msg?.type !== 'chunk') return { ok: false, error: 'bad_request' }
    if (busy-- > 0) return { error: 'rate_limited' }
    inFlight++
    most = Math.max(most, inFlight)
    await new Promise((resolve) => setTimeout(resolve, 50))
    inFlight--
    return serveData(msg)
  })
  await pairRaw(p, b)
  assert.deepEqual(await p.say({ type: 'announce', envelope: await envelope(p.privateKey, p.id, data) }), { ok: true, want: true })
  await waitFor(() => inboxState(b, sha(data))?.state === 'complete', { timeout: 15_000, what: 'the download to finish without waiting for a maintenance round' })
  assert.ok(most > 1, `chunks in flight at once: ${most}`)
  assert.deepEqual(fs.readFileSync(path.join(shareDir(b), 'inbox', sha(data), 'adapter.mock.json')), data)
  fs.rmSync(path.join(shareDir(b), 'inbox', sha(data)), { recursive: true, force: true })
  await b.post(`/learn/devices/${p.id}/remove`, {})
})

test('maintainer-signed adapters: from any peer when "the project" is on; refused when off', async () => {
  const data = randomBytes(3000)
  const m = await learnPeer(await b.addr(), chunkServer(() => data))
  const env1 = await envelope(m.privateKey, m.id, data, {}, maintainer)
  switches(b, { devices: true })
  assert.deepEqual(await m.say({ type: 'announce', envelope: env1 }), { ok: false, error: 'group_off' })
  const forged = await envelope(m.privateKey, m.id, data, {}, await generateKeyPair('Ed25519'))
  switches(b, { devices: true, project: true })
  assert.deepEqual(await m.say({ type: 'announce', envelope: forged }), { ok: false, error: 'untrusted' }, 'signed by some other key')
  assert.deepEqual(await m.say({ type: 'announce', envelope: env1 }), { ok: true, want: true })
  const st = await waitFor(() => inboxState(b, sha(data))?.state === 'complete' && inboxState(b, sha(data)), { what: 'project adapter' })
  assert.deepEqual([st.group, st.maintainer, st.name], ['project', true, 'OpenCores'])
  fs.rmSync(path.join(shareDir(b), 'inbox', sha(data)), { recursive: true, force: true })
})

test('revocation: the signed list reaches the engine, drops what is listed, and stops the offer', async () => {
  assert.equal(inboxState(b, offerId)?.state, 'complete')
  const events = await openEvents(b)
  const src = await startRawPeer()
  const doc = await signObject(maintainer, { kind: 'revocations', v: 1, ts: Date.now(), adapters: [offerId], trainers: [] })
  await serve(src.node, SIGNED_PROTOCOL, () => ({ ok: false }))
  src.remote = (await src.node.dial(multiaddr(await b.addr()))).remotePeer
  const bad = await signObject(await generateKeyPair('Ed25519'), { ...doc, ts: doc.ts + 1 })
  assert.deepEqual(await wire(src.node, src.remote, SIGNED_PROTOCOL, { offer: bad }, AbortSignal.timeout(5000)), { ok: false })
  assert.deepEqual(await wire(src.node, src.remote, SIGNED_PROTOCOL, { offer: doc }, AbortSignal.timeout(5000)), { ok: true })
  await waitFor(() => inboxState(b, offerId) === null, { what: 'the revoked adapter to leave the inbox' })
  const written = JSON.parse(fs.readFileSync(path.join(shareDir(b), 'revocations.json'), 'utf8'))
  assert.deepEqual(written.adapters, [offerId])
  await waitFor(() => events.events.some((e) => e.type === 'learn-revoked'), { what: 'learn-revoked event' })
  // Gossip reaches a, which stops offering it; announcing it again is refused.
  await waitFor(async () => (await status(a)).offer === null, { what: 'a to stop offering the revoked adapter' })
  const p = await learnPeer(await b.addr(), chunkServer(() => offerData))
  await pairRaw(p, b)
  assert.deepEqual(await p.say({ type: 'announce', envelope: await envelope(p.privateKey, p.id, offerData) }), { ok: false, error: 'revoked' })
  events.close()
})

test('sharing off and receiving off', async () => {
  const data = randomBytes(4000)
  const id = outbox(a, data)
  switches(a, { share: false })
  await sync(a)
  const asB = await learnPeer(await a.addr(), () => ({}))
  assert.equal((await asB.say({ type: 'chunk', id, index: 0 })).error, 'not_sharing')
  assert.deepEqual(await asB.say({ type: 'list' }), { offers: [] })
  assert.equal((await status(a)).offer, null)
  // Receiving off: offers are refused and nothing waits in the inbox.
  switches(b, {})
  const p = await learnPeer(await b.addr(), chunkServer(() => data))
  await pairRaw(p, b)
  assert.deepEqual(await p.say({ type: 'announce', envelope: await envelope(p.privateKey, p.id, data) }), { ok: false, error: 'receiving_off' })
  writeFile(path.join(shareDir(b), 'inbox', 'a'.repeat(64), 'state.json'), { state: 'complete' })
  await sync(b)
  assert.deepEqual(fs.readdirSync(path.join(shareDir(b), 'inbox')), [])
})

// ---- with the learning engine at both ends ---------------------------------

const PY = process.env.OPENCORES_PYTHON || 'python3'
const havePython = spawnSync(PY, ['-c', 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)']).status === 0

/** One engine command, asynchronously (a blocking spawn would stall this process's HTTP connections). */
function engine (d, ...args) {
  return new Promise((resolve, reject) => {
    execFile(PY, ['-m', 'learn', '--json', ...args], {
      cwd: APP_DIR,
      env: { ...process.env, OPENCORES_HOME: d.home, OPENCORES_BATTERY: '100,ac', OPENCORES_LEARN_IDLE_SECONDS: '999999', OPENCORES_DB: path.join(d.home, 'none.db') },
      timeout: 300_000,
      maxBuffer: 8 << 20
    }, (_err, stdout, stderr) => {
      try { resolve(JSON.parse(String(stdout).trim().split('\n').pop())) } catch { reject(new Error(`learn ${args.join(' ')} failed: ${stdout}\n${stderr}`)) }
    })
  })
}

test('with the learning engine at both ends: exported, received, judged here, adopted, credited, revoked', { skip: !havePython && 'python3 is not available' }, async () => {
  const g = await startDaemon('g', { modelPort: model.port, env, hive: { name: 'Trainer' } })
  const h = await startDaemon('h', { modelPort: model.port, env, hive: { name: 'Receiver', bootstrap: [await g.addr()] } })
  ids.g = (await g.get('/status')).peerId
  await waitFor(async () => (await h.get('/status')).connections >= 1, { what: 'h to reach g' })
  // The installed learning pack is read-only (0444/0555): make it removable when the homes are cleaned up.
  const writable = (dir) => { try { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); fs.chmodSync(p, 0o700); if (e.isDirectory()) writable(p) } } catch {} }
  onCleanup(() => { for (const d of [g, h]) writable(d.home) })
  const packSrc = path.join(g.home, 'pack-src')
  const setup = `
import json, os, sys
from learn.testing import make_pack, make_mock_settings
make_pack(${JSON.stringify(packSrc)}, per_area=24)
for home in ${JSON.stringify([g.home, h.home])}:
    os.makedirs(os.path.join(home, 'learn'), exist_ok=True)
    s = make_mock_settings(candidate={'coding': 0.97, 'math': 0.6, 'instruction': 0.6, 'test_writing': 0.6})
    s['mock']['base_skills']['coding'] = 0.5
    json.dump(s, open(os.path.join(home, 'learn', 'settings.json'), 'w'))
`
  await new Promise((resolve, reject) => execFile(PY, ['-c', setup], { cwd: APP_DIR }, (err, _o, stderr) => (err ? reject(new Error(stderr)) : resolve())))
  for (const d of [g, h]) assert.equal((await engine(d, 'pack', 'install', packSrc)).ok, true)
  // The trainer learns a better version on its own.
  const run = await engine(g, 'run', '--now')
  assert.equal(run.outcome, 'adopted', JSON.stringify(run))
  assert.equal((await engine(g, 'share', 'set', 'share', 'on')).export.offer.generation, 'gen-0001')
  assert.equal((await engine(h, 'share', 'set', 'devices', 'on')).ok, true)
  await pair(g, h)
  await sync(g)
  const offer = (await status(g)).offer
  assert.ok(offer, 'g offers its version')
  await waitFor(() => inboxState(h, offer.id)?.state === 'complete', { what: 'h to receive it' })
  // h checks it and runs its own gate on its own (mock) model.
  const judged = await engine(h, 'receive', 'run', '--now')
  assert.equal(judged.outcome, 'adopted', JSON.stringify(judged))
  assert.equal(judged.name, 'Trainer')
  const st = await engine(h, 'share', 'status')
  assert.equal(st.active_received, true)
  assert.equal(st.notices.at(-1).kind, 'received_adopted')
  assert.equal(st.received.at(-1).trainer, ids.g)
  assert.equal((await engine(h, 'history', '--verify')).verify.ok, true)
  // A received version is not offered again by h.
  await engine(h, 'share', 'set', 'share', 'on')
  assert.equal((await engine(h, 'share', 'sync')).export.reason, 'received_version')
  // h tells g, with a signed record; balances do not change.
  await sync(h)
  await waitFor(async () => (await status(g)).offer?.adoptedBy === 1, { what: 'the adoption record to reach g' })
  assert.equal((await g.get('/status')).credits, 0)
  // The project revokes it: h's engine rolls back on its next sync and says so.
  const src = await startRawPeer()
  src.remote = (await src.node.dial(multiaddr(await h.addr()))).remotePeer
  const doc = await signObject(maintainer, { kind: 'revocations', v: 1, ts: Date.now() + 10, adapters: [offer.id], trainers: [] })
  assert.deepEqual(await wire(src.node, src.remote, SIGNED_PROTOCOL, { offer: doc }, AbortSignal.timeout(5000)), { ok: true })
  await waitFor(() => fs.existsSync(path.join(shareDir(h), 'revocations.json')), { what: 'revocations for the engine' })
  assert.deepEqual((await engine(h, 'serve-args')).args, [], 'never served again')
  const after = await engine(h, 'share', 'sync')
  assert.equal(after.revocations.rolled_back.to, null)
  assert.equal((await engine(h, 'status')).active.generation, null)
  assert.equal((await engine(h, 'share', 'status')).notices.at(-1).kind, 'revoked')
  await g.stop()
  await h.stop()
})
