// Shared learning over /opencores/learn/1.0.0: a machine that learned a better
// adapter offers it to the user's own devices, to friends the user explicitly
// trusts for learning, and (with a maintainer signature) to everyone. The
// receiver checks the signature, the trust group, the base model and pack, the
// size, and every chunk's hash, then leaves the bytes in an inbox for the
// learning engine, which checks the file's structure and runs its own gate on
// its own model before anything is used (learn/share.py, learn/SHARED-LEARNING.md).
//
// Rules this file follows:
//   - default deny: nothing is accepted from a peer that is not a paired device,
//     a friend marked "trusted for learning", or a maintainer-signed offer, and
//     only when the user switched that source on;
//   - weights are bytes here: never parsed, loaded or executed by the daemon;
//   - nothing about the user's chats or code is sent: the manifest is written by
//     the engine (counts and hashes only) and signed here as it is.
//
// Messages (one request, one reply, length-prefixed JSON, like the other protocols):
//   {type:'announce', envelope}   -> {ok, want} | {ok:false, error}
//   {type:'list'}                 -> {offers:[envelope]}   (what the asker may fetch)
//   {type:'chunk', id, index}     -> {id, index, data(base64)} | {error}
//   {type:'pair', nonce, proof, name} -> {ok, nonce, proof, name} | {ok:false, error}
//   {type:'unpair'}               -> {ok}
//   {type:'adoption', record}     -> {ok} | {ok:false, error}
//
// Envelope (the wire format of an offer; `attestations` is reserved for a later
// open mode with stake or attestation and is ignored by this version):
//   {v:1, kind:'adapter-offer', manifest:{...}, sigs:[{by:'node'|'maintainer', sig}], attestations:[]}
//   sig = Ed25519 over sha256(canonical({kind:'adapter-offer', v:1, manifest})), by the trainer's node
//   key (manifest.trainer) or by the maintainer key.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { peerIdFromString } from '@libp2p/peer-id'
import { maintainerPublicKey } from './constants.mjs'
import { HiveError } from './errors.mjs'
import { canonical, signObject, verifyObjectByKey, verifyObjectByPeer } from './identity.mjs'
import { LEARN_PROTOCOL, isPublicAddr, knownAddrs, ownDirectAddrs, request, serve } from './protocol.mjs'

export const SHARE_FORMAT = 'opencores-adapter/1'
export const CHUNK_SIZE = 256 * 1024
export const LIMITS = Object.freeze({
  maxBytes: 128 * 1024 * 1024,
  maxRank: 64,
  maxEnvelopeBytes: 96 * 1024,
  maxInbox: 3, // bundles waiting for the engine or downloading
  chunkRequestsPerMinute: 1200, // per requesting peer (240 capped a transfer at 1 MB/s, below the upload pace)
  badChunks: 3, // chunks with a wrong hash before an offer is dropped as tampered
  pairingMs: 10 * 60_000,
  pairingFailures: 5
})
const ADAPTER_FILE = Object.freeze({ 'gguf-lora': 'adapter.gguf', mock: 'adapter.mock.json' })
const GROUPS = ['devices', 'friends', 'project']
const MAX_CHUNK_REPLY = Math.ceil(CHUNK_SIZE / 3) * 4 + 4096
const HEX64 = /^[0-9a-f]{64}$/
const PEER_ID = /^[1-9A-HJ-NP-Za-km-z]{40,80}$/
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ' // Crockford base32: no I, L, O, U
const LONG_PREFIX = 'ocdev1-'
const TICK_MIN_MS = 2000
const LIST_EVERY_MS = 2 * 60_000
const DEVICE_DIAL_EVERY_MS = 60_000
const FINAL_REFUSALS = new Set(['tampered', 'bad_signature'])
const FETCH_PARALLEL = 4 // chunk requests in flight per download
const RETRY_BUSY_MS = 3000
const ADOPTION_GIVE_UP_MS = 7 * 24 * 3600_000

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')
const cleanName = (name) => (typeof name === 'string' ? name.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 24) : '')

function readJson (file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return fallback }
}

function writeJsonAtomic (file, data, mode = 0o600) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
  const tmp = `${file}.${process.pid}.${randomBytes(3).toString('hex')}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(data), { mode })
  fs.renameSync(tmp, file)
}

function readJsonl (file) {
  try {
    return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean)
  } catch { return [] }
}

/** The bytes both sides sign or verify for an offer. */
export function offerBody (manifest) {
  return { kind: 'adapter-offer', v: 1, manifest }
}

/** Shape and bounds of an envelope. Returns null when acceptable, else a reason code. */
export function checkEnvelope (env) {
  if (env === null || typeof env !== 'object' || env.v !== 1 || env.kind !== 'adapter-offer') return 'bad_manifest'
  if (canonical(env).length > LIMITS.maxEnvelopeBytes) return 'bad_manifest'
  if (!Array.isArray(env.sigs) || env.sigs.length === 0 || env.sigs.length > 4) return 'bad_manifest'
  if (!env.sigs.every((s) => s && ['node', 'maintainer'].includes(s.by) && typeof s.sig === 'string' && s.sig.length <= 200)) return 'bad_manifest'
  if (env.attestations !== undefined && (!Array.isArray(env.attestations) || env.attestations.length > 8)) return 'bad_manifest'
  const m = env.manifest
  if (m === null || typeof m !== 'object' || m.format !== SHARE_FORMAT || m.share_version !== 1) return 'bad_manifest'
  const a = m.adapter
  if (!a || !HEX64.test(a.sha256 ?? '') || !Number.isInteger(a.bytes) || a.bytes <= 0 || !(a.format in ADAPTER_FILE)) return 'bad_manifest'
  if (a.chunk_size !== CHUNK_SIZE || !Array.isArray(a.chunks) || a.chunks.length !== Math.ceil(a.bytes / CHUNK_SIZE) || !a.chunks.every((h) => HEX64.test(h ?? ''))) {
    return a.bytes > LIMITS.maxBytes ? 'too_large' : 'bad_manifest'
  }
  const b = m.base
  if (!b || !HEX64.test(b.base_sha256 ?? '') || !HEX64.test(b.pack_sha256 ?? '') || !HEX64.test(b.suite_sha256 ?? '')) return 'bad_manifest'
  if (typeof m.trainer !== 'string' || !PEER_ID.test(m.trainer)) return 'bad_manifest'
  if (!Array.isArray(m.audience) || !m.audience.every((x) => x === 'devices' || x === 'friends')) return 'bad_manifest'
  if (!m.lora || !Number.isInteger(m.lora.rank) || m.lora.rank < 1) return 'bad_manifest'
  return null
}

// ---- pairing codes ---------------------------------------------------------

/** Order address hints for a long code (see LearnShare #hints) and keep four. */
export function orderHints (addrs, originIds = []) {
  const origins = new Set(originIds)
  const loop = (s) => s.startsWith('/ip4/127.') || s.startsWith('/ip6/::1/')
  const rank = (s) => {
    if (loop(s)) return 5
    const i = s.indexOf('/p2p-circuit')
    if (i < 0) return isPublicAddr(s) ? 1 : 4
    const relay = s.slice(0, i)
    if (!isPublicAddr(relay)) return 4.5
    return origins.has(/\/p2p\/([^/]+)$/.exec(relay)?.[1]) ? 2 : 3
  }
  return [...new Set(addrs)].map((s, i) => ({ s, r: rank(s), i })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.s).slice(0, 4)
}

export function newPairCode () {
  const bytes = randomBytes(12)
  let out = ''
  for (let i = 0; i < 12; i++) out += CODE_ALPHABET[bytes[i] % 32]
  return out
}

export function formatCode (code) {
  return `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8, 12)}`
}

/** Normalises what a person typed: case, spaces and dashes, O for 0, I and L for 1. */
export function normaliseCode (text) {
  const s = String(text ?? '').toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  return /^[0-9A-HJKMNP-TV-Z]{12}$/.test(s) ? s : null
}

export function encodeLongCode ({ peerId, addrs, code }) {
  return LONG_PREFIX + Buffer.from(JSON.stringify({ p: peerId, a: addrs.slice(0, 4), c: code }), 'utf8').toString('base64url')
}

export function decodeLongCode (text) {
  try {
    const o = JSON.parse(Buffer.from(String(text).trim().slice(LONG_PREFIX.length), 'base64url').toString('utf8'))
    const code = normaliseCode(o.c)
    if (!PEER_ID.test(o.p ?? '') || !code) return null
    return { peerId: o.p, addrs: (Array.isArray(o.a) ? o.a : []).filter((s) => typeof s === 'string' && s.startsWith('/') && s.length <= 300).slice(0, 4), code }
  } catch {
    return null
  }
}

export function pairProof (code, ...parts) {
  return createHmac('sha256', code).update(['ocpair1', ...parts].join('|')).digest('hex')
}

function sameHex (a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || !/^[0-9a-f]+$/.test(a)) return false
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'))
}

// ---- the service -------------------------------------------------------------

export class LearnShare {
  constructor (hive) {
    this.hive = hive
    this.file = path.join(hive.paths.hiveDir, 'learning.json')
    this.learnDir = process.env.OPENCORES_LEARN_HOME || path.join(hive.home, 'learn')
    this.shareDir = path.join(this.learnDir, 'share')
    this.state = { v: 1, devices: {}, refused: [], reported: {}, adoptions: { issued: [], held: [] }, offered: [] }
    this.session = null // pairing session: { code, expires, failures }
    this.offer = null // { id, dir, envelope, file, public }
    this.offerMtime = ''
    this.announced = new Map() // peer -> offer id announced to it
    this.listed = new Map() // peer -> time we last asked it for its offers
    this.dialed = new Map() // device -> time we last tried to reach it
    this.fetching = new Set()
    this.retry = new Map() // download id -> timer, after the sender said it was busy
    this.rate = new Map() // peer -> chunk request timestamps
    this.nextFree = 0 // upload pacing
    this.stats = { chunksServed: 0, bytesServed: 0, chunksFetched: 0 }
    this.saveTimer = null
    this.lastTick = 0
    this.ticking = null
  }

  load () {
    const s = readJson(this.file)
    if (s && typeof s === 'object') {
      this.state.devices = s.devices && typeof s.devices === 'object' ? s.devices : {}
      this.state.refused = Array.isArray(s.refused) ? s.refused.slice(-50) : []
      this.state.reported = s.reported && typeof s.reported === 'object' ? s.reported : {}
      this.state.adoptions = { issued: s.adoptions?.issued ?? [], held: s.adoptions?.held ?? [] }
      this.state.offered = Array.isArray(s.offered) ? s.offered.slice(-50) : []
    }
  }

  #save () {
    if (this.saveTimer) return
    this.saveTimer = setTimeout(() => { this.saveTimer = null; this.flush() }, 200)
    this.saveTimer.unref()
  }

  flush () {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null }
    try { writeJsonAtomic(this.file, this.state) } catch (err) { this.hive.log(`learning state write failed: ${err.message}`) }
  }

  stop () {
    for (const t of this.retry.values()) clearTimeout(t)
    this.retry.clear()
    this.flush()
  }

  // ---- what the user chose (written by the engine: `learn share set ...`) --

  switches () {
    const s = readJson(path.join(this.shareDir, 'settings.json'), {}) ?? {}
    const r = s.receive && typeof s.receive === 'object' ? s.receive : {}
    return { share: s.share === true, receive: { devices: r.devices === true, friends: r.friends === true, project: r.project === true } }
  }

  receiving () {
    const r = this.switches().receive
    return r.devices || r.friends || r.project
  }

  identity () {
    return readJson(path.join(this.shareDir, 'identity.json'))
  }

  revoked () {
    const doc = this.hive.docs?.get('revocations')
    return { adapters: new Set(doc?.adapters ?? []), trainers: new Set(doc?.trainers ?? []) }
  }

  isRevoked (adapter, trainer) {
    const r = this.revoked()
    return r.adapters.has(adapter) || r.trainers.has(trainer)
  }

  /** The trust group of a peer: 'devices', 'friends' (marked trusted for learning), or null. */
  groupOf (peerId) {
    if (this.state.devices[peerId]) return 'devices'
    const f = this.hive.social?.friends.get(peerId)
    if (f?.state === 'friend' && f.learnTrusted === true) return 'friends'
    return null
  }

  #myName () {
    return this.hive.cfg.hive.name || ''
  }

  // ---- protocol --------------------------------------------------------------

  async register (node) {
    await serve(node, LEARN_PROTOCOL, (msg, remote) => this.#onMessage(msg, remote), { maxBytes: LIMITS.maxEnvelopeBytes + 4096, maxInboundStreams: 8 })
  }

  async #onMessage (msg, remote) {
    if (this.hive.isRefused(remote)) return { ok: false, error: 'blocked' }
    switch (msg?.type) {
      case 'announce': {
        const res = await this.#consider(msg.envelope, remote)
        return res.error ? { ok: false, error: res.error } : { ok: true, want: res.want }
      }
      case 'list': {
        const offer = this.#currentOffer()
        return { offers: offer && await this.#allowedFor(offer, remote) ? [offer.envelope] : [] }
      }
      case 'chunk': return this.#serveChunk(msg, remote)
      case 'pair': return this.#onPair(msg, remote)
      case 'unpair':
        if (this.state.devices[remote]) {
          delete this.state.devices[remote]
          this.#dropInboxFrom(remote)
          this.#save()
          this.hive.emit('device-removed', { peerId: remote })
        }
        return { ok: true }
      case 'adoption': return this.#onAdoption(msg.record, remote)
      default: return { ok: false, error: 'bad_request' }
    }
  }

  // ---- receiving -------------------------------------------------------------

  #refuse (env, remote, reason, known) {
    // Refusals are remembered (and shown) only for sources the user knows: devices, friends, the project.
    if (known) {
      const id = env?.manifest?.adapter?.sha256 ?? null
      this.state.refused = [...this.state.refused.filter((r) => !(r.id === id && r.from === remote)), { id, from: remote, name: this.#nameOf(remote), reason, at: Date.now() }].slice(-50)
      this.#save()
      this.hive.emit('learn-refused', { id, from: remote, reason })
      this.hive.log(`refused adapter ${String(id).slice(0, 12)} from ${remote}: ${reason}`)
    }
    return { error: reason }
  }

  #nameOf (peerId) {
    return this.state.devices[peerId]?.name || this.hive.social?.friends.get(peerId)?.name || ''
  }

  #processed () {
    return new Set(readJsonl(path.join(this.shareDir, 'results.jsonl')).map((r) => r.id))
  }

  #inboxIds () {
    try { return fs.readdirSync(path.join(this.shareDir, 'inbox')).filter((n) => HEX64.test(n)) } catch { return [] }
  }

  /** Decide on an offer. Returns {want} or {error}. Downloads start in the background. */
  async #consider (env, remote) {
    const sw = this.switches()
    // Known: a paired device or any friend (a friend not trusted for learning is refused, and told so).
    const known = Boolean(this.groupOf(remote) || this.hive.social?.friends.get(remote)?.state === 'friend')
    if (!sw.receive.devices && !sw.receive.friends && !sw.receive.project) return this.#refuse(env, remote, 'receiving_off', known)
    const shape = checkEnvelope(env)
    if (shape) return this.#refuse(env, remote, shape, known)
    const m = env.manifest
    const id = m.adapter.sha256
    if (this.isRevoked(id, m.trainer)) return this.#refuse(env, remote, 'revoked', known)
    const body = offerBody(m)
    const key = maintainerPublicKey()
    const mSig = env.sigs.find((s) => s.by === 'maintainer')
    const nSig = env.sigs.find((s) => s.by === 'node')
    const byMaintainer = Boolean(mSig && key && await verifyObjectByKey(key, { ...body, sig: mSig.sig }))
    const byNode = Boolean(nSig && await verifyObjectByPeer(m.trainer, { ...body, sig: nSig.sig }))
    if (!byMaintainer && !byNode) return this.#refuse(env, remote, 'bad_signature', known || Boolean(mSig))
    // Devices and friends must offer their own work: the trainer is the sender.
    const personal = byNode && m.trainer === remote ? this.groupOf(remote) : null
    let group = null
    if (personal && sw.receive[personal] && m.audience.includes(personal)) group = personal
    else if (byMaintainer && sw.receive.project) group = 'project'
    if (!group) {
      const reason = personal && !sw.receive[personal] ? 'group_off' : personal ? 'not_for_this_group' : byMaintainer ? 'group_off' : 'untrusted'
      return this.#refuse(env, remote, reason, known || byMaintainer)
    }
    const ident = this.identity()
    if (!ident) return this.#refuse(env, remote, 'no_identity', true)
    if (m.base.base_sha256 !== ident.base_sha256) return this.#refuse(env, remote, 'wrong_base', true)
    if (m.base.pack_sha256 !== ident.pack_sha256 || m.base.suite_sha256 !== ident.suite_sha256) return this.#refuse(env, remote, 'wrong_pack', true)
    if (m.adapter.format !== ident.serving_format) return this.#refuse(env, remote, 'wrong_format', true)
    const maxBytes = Math.min(LIMITS.maxBytes, ident.limits?.max_bytes ?? LIMITS.maxBytes)
    const maxRank = Math.min(LIMITS.maxRank, ident.limits?.max_rank ?? LIMITS.maxRank)
    if (m.adapter.bytes > maxBytes) return this.#refuse(env, remote, 'too_large', true)
    if (m.lora.rank > maxRank) return this.#refuse(env, remote, 'rank_too_high', true)
    // Final for that sender only: a device that sends corrupt chunks of an adapter must not stop the same
    // adapter from arriving intact from its real trainer.
    const prior = this.state.refused.find((r) => r.id === id && r.from === remote && FINAL_REFUSALS.has(r.reason))
    if (prior) return { error: prior.reason }
    // Already judged, or being judged right now (the engine moved it to quarantine): measured on two VMs, the
    // two-minute poll fetched a 70 MB adapter a second time while the engine was testing the first copy.
    if (this.#processed().has(id) || fs.existsSync(path.join(this.shareDir, 'received', id))) return { want: false }
    const dir = path.join(this.shareDir, 'inbox', id)
    const st = readJson(path.join(dir, 'state.json'))
    if (st) {
      // Already here. Another source for the same bytes is welcome if it is allowed the same way.
      if (st.state === 'downloading' && !st.sources?.includes(remote) && st.group === group) {
        st.sources = [...(st.sources ?? []), remote].slice(0, 8)
        writeJsonAtomic(path.join(dir, 'state.json'), st, 0o644)
      }
      if (st.state === 'downloading') this.#fetch(id).catch(() => {})
      return { want: st.state === 'downloading' }
    }
    if (this.#inboxIds().length >= LIMITS.maxInbox) return this.#refuse(env, remote, 'inbox_full', true)
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
    writeJsonAtomic(path.join(dir, 'envelope.json'), env, 0o644)
    writeJsonAtomic(path.join(dir, 'state.json'), {
      state: 'downloading', from: remote, sources: [remote], name: this.#nameOf(remote) || (group === 'project' ? 'OpenCores' : ''),
      group, trainer: m.trainer, maintainer: byMaintainer, total: m.adapter.chunks.length, done: 0, have: [], bad: 0, startedAt: Date.now()
    }, 0o644)
    this.hive.log(`accepted an adapter offer from ${remote} (${group}, ${m.adapter.bytes} bytes)`)
    this.hive.emit('learn-offer', { id, from: remote, name: this.#nameOf(remote), group })
    this.#fetch(id).catch((err) => this.hive.log(`adapter download ${id.slice(0, 12)} failed: ${err.message}`))
    return { want: true }
  }

  #abandon (id, from, reason) {
    fs.rmSync(path.join(this.shareDir, 'inbox', id), { recursive: true, force: true })
    this.#refuse({ manifest: { adapter: { sha256: id } } }, from, reason, true)
    if (reason === 'tampered') this.hive.reputation.record(from, 'invalid')
    this.hive.log(`dropped adapter ${id.slice(0, 12)} from ${from}: ${reason}`)
  }

  /** Download the missing chunks of an inbox entry, verifying each one. Resumable at any point. */
  async #fetch (id) {
    if (this.fetching.has(id)) return
    this.fetching.add(id)
    const dir = path.join(this.shareDir, 'inbox', id)
    let fd = null
    try {
      const env = readJson(path.join(dir, 'envelope.json'))
      let st = readJson(path.join(dir, 'state.json'))
      if (!env || !st || st.state !== 'downloading') return
      const a = env.manifest.adapter
      const have = new Set(st.have ?? [])
      const part = path.join(dir, 'adapter.part')
      fd = fs.openSync(part, fs.existsSync(part) ? 'r+' : 'w+', 0o600)
      // Several chunks in flight: one request at a time was bound by the round trip (measured between
      // us-central1 and europe-west4: 1 MB/s, one chunk per 257 ms). The sender's upload pace still applies.
      const missing = []
      for (let i = 0; i < a.chunks.length; i++) if (!have.has(i)) missing.push(i)
      let stop = null // why the workers stop early: 'later' (resume at the next tick), 'gone', or a refusal
      let culprit = null
      const worker = async () => {
        while (!stop && missing.length > 0) {
          const node = this.hive.node
          if (!node || !this.receiving()) { stop = 'later'; return }
          const source = (st.sources ?? [st.from]).find((p) => this.hive.isConnected(p))
          if (!source) { stop = 'later'; return } // resumes when a source is back (tick, or the peer reconnects)
          const i = missing.shift()
          let res
          try {
            res = await request(node, peerIdFromString(source), LEARN_PROTOCOL, { type: 'chunk', id, index: i }, AbortSignal.timeout(30_000), MAX_CHUNK_REPLY)
          } catch {
            missing.unshift(i)
            stop = stop ?? 'later' // the connection dropped: the chunks we have are kept
            return
          }
          if (stop === 'tampered' || stop === 'sender_stopped' || stop === 'gone') return
          const now = readJson(path.join(dir, 'state.json'))
          if (!now) { stop = 'gone'; return } // removed meanwhile (receiving switched off, revoked, device removed)
          st = { ...now, have: st.have, done: st.done, bad: Math.max(now.bad ?? 0, st.bad ?? 0) }
          if (typeof res?.error === 'string') {
            missing.unshift(i)
            if (['not_sharing', 'not_offered', 'not_allowed'].includes(res.error)) { stop = 'sender_stopped'; culprit = source; return }
            stop = stop ?? 'busy' // rate limited or busy: try again in a few seconds
            return
          }
          const expected = i < a.chunks.length - 1 ? CHUNK_SIZE : a.bytes - CHUNK_SIZE * (a.chunks.length - 1)
          const buf = typeof res?.data === 'string' && res.data.length <= MAX_CHUNK_REPLY ? Buffer.from(res.data, 'base64') : Buffer.alloc(0)
          if (res?.id !== id || res.index !== i || buf.length !== expected || sha256(buf) !== a.chunks[i]) {
            st.bad = (st.bad ?? 0) + 1
            writeJsonAtomic(path.join(dir, 'state.json'), st, 0o644)
            if (st.bad >= LIMITS.badChunks) { stop = 'tampered'; culprit = source; return }
            missing.unshift(i) // ask for the same chunk again
            continue
          }
          fs.writeSync(fd, buf, 0, buf.length, i * CHUNK_SIZE)
          fs.fsyncSync(fd) // a chunk is listed as had only once it is on disk
          have.add(i)
          this.stats.chunksFetched++
          st.have = [...have].sort((x, y) => x - y)
          st.done = have.size
          writeJsonAtomic(path.join(dir, 'state.json'), st, 0o644)
        }
      }
      await Promise.all(Array.from({ length: FETCH_PARALLEL }, worker))
      if (stop === 'tampered' || stop === 'sender_stopped') return this.#abandon(id, culprit, stop)
      if (stop || have.size < a.chunks.length) {
        if (stop === 'busy' && !this.retry.has(id)) {
          const t = setTimeout(() => { this.retry.delete(id); this.#fetch(id).catch(() => {}) }, RETRY_BUSY_MS)
          t.unref?.()
          this.retry.set(id, t)
        }
        return
      }
      fs.closeSync(fd)
      fd = null
      if (fs.statSync(part).size !== a.bytes || sha256(fs.readFileSync(part)) !== a.sha256) return this.#abandon(id, st.from, 'tampered')
      fs.renameSync(part, path.join(dir, ADAPTER_FILE[a.format]))
      st.state = 'complete'
      st.receivedAt = Date.now()
      writeJsonAtomic(path.join(dir, 'state.json'), st, 0o644)
      this.hive.log(`adapter ${id.slice(0, 12)} received from ${st.from}; waiting for this computer's own checks`)
      this.hive.emit('learn-received', { id, from: st.from, name: st.name, group: st.group })
    } finally {
      if (fd != null) try { fs.closeSync(fd) } catch {}
      this.fetching.delete(id)
    }
  }

  #dropInboxFrom (peerId) {
    for (const id of this.#inboxIds()) {
      const st = readJson(path.join(this.shareDir, 'inbox', id, 'state.json'))
      if (st?.group !== 'project' && (st?.from === peerId || st?.trainer === peerId)) fs.rmSync(path.join(this.shareDir, 'inbox', id), { recursive: true, force: true })
    }
  }

  // ---- sharing -----------------------------------------------------------------

  /** The adapter this computer offers: the engine's outbox, signed by this node. */
  async #loadOffer () {
    const sw = this.switches()
    const outbox = path.join(this.shareDir, 'outbox')
    let ids = []
    try { ids = fs.readdirSync(outbox).filter((n) => HEX64.test(n)) } catch {}
    if (!sw.share || ids.length !== 1) { this.offer = null; return null }
    const id = ids[0]
    const dir = path.join(outbox, id)
    const manifest = readJson(path.join(dir, 'manifest.json'))
    if (!manifest || manifest.adapter?.sha256 !== id || !(manifest.adapter?.format in ADAPTER_FILE)) { this.offer = null; return null }
    const file = path.join(dir, ADAPTER_FILE[manifest.adapter.format])
    const stamp = (f) => { try { return fs.statSync(f).mtimeMs } catch { return 0 } }
    if (!stamp(file)) { this.offer = null; return null }
    let mtime = `${stamp(path.join(dir, 'manifest.json'))}|${stamp(file)}|${stamp(path.join(dir, 'envelope.json'))}`
    if (this.offer?.id === id && this.offerMtime === mtime) return this.offer
    const signed = { ...manifest, trainer: this.hive.peerId }
    let env = readJson(path.join(dir, 'envelope.json'))
    if (!env || canonical(env.manifest) !== canonical(signed) || !Array.isArray(env.sigs)) {
      const { sig } = await signObject(this.hive.privateKey, offerBody(signed))
      env = { v: 1, kind: 'adapter-offer', manifest: signed, sigs: [{ by: 'node', sig }], attestations: [] }
      writeJsonAtomic(path.join(dir, 'envelope.json'), env, 0o644)
      mtime = `${stamp(path.join(dir, 'manifest.json'))}|${stamp(file)}|${stamp(path.join(dir, 'envelope.json'))}`
    }
    if (checkEnvelope(env)) { this.offer = null; return null }
    // The file must be exactly the one the engine described; the engine wrote both.
    if (fs.statSync(file).size !== manifest.adapter.bytes || sha256(fs.readFileSync(file)) !== id) { this.offer = null; return null }
    const key = maintainerPublicKey()
    const mSig = env.sigs.find((s) => s.by === 'maintainer')
    const pub = Boolean(mSig && key && await verifyObjectByKey(key, { ...offerBody(env.manifest), sig: mSig.sig }))
    if (this.offer?.id !== id) {
      this.announced.clear()
      if (!this.state.offered.includes(id)) { this.state.offered = [...this.state.offered, id].slice(-50); this.#save() }
    }
    this.offer = { id, dir, file, envelope: env, public: pub }
    this.offerMtime = mtime
    return this.offer
  }

  #currentOffer () {
    const o = this.offer
    if (!o || !this.switches().share || this.isRevoked(o.id, this.hive.peerId)) return null
    return o
  }

  async #allowedFor (offer, peer) {
    if (offer.public) return true
    const g = this.groupOf(peer)
    return Boolean(g && offer.envelope.manifest.audience.includes(g))
  }

  async #serveChunk (msg, remote) {
    const offer = this.#currentOffer()
    if (!this.switches().share) return { error: 'not_sharing' }
    if (!offer || msg.id !== offer.id) return { error: 'not_offered' }
    if (!await this.#allowedFor(offer, remote)) return { error: 'not_allowed' }
    const a = offer.envelope.manifest.adapter
    const i = msg.index
    if (!Number.isInteger(i) || i < 0 || i >= a.chunks.length) return { error: 'bad_request' }
    const now = Date.now()
    const recent = (this.rate.get(remote) ?? []).filter((t) => now - t < 60_000)
    if (recent.length >= LIMITS.chunkRequestsPerMinute) return { error: 'rate_limited' }
    recent.push(now)
    if (this.rate.size > 1000) this.rate.clear()
    this.rate.set(remote, recent)
    const len = i < a.chunks.length - 1 ? CHUNK_SIZE : a.bytes - CHUNK_SIZE * (a.chunks.length - 1)
    const buf = Buffer.alloc(len)
    const fd = fs.openSync(offer.file, 'r')
    try { fs.readSync(fd, buf, 0, len, i * CHUNK_SIZE) } finally { fs.closeSync(fd) }
    if (sha256(buf) !== a.chunks[i]) return { error: 'not_offered' } // the file changed under us
    // Upload pacing: at most hive.learnUploadKBps for all peers together.
    const rate = this.hive.cfg.hive.learnUploadKBps * 1024
    const start = Math.max(now, this.nextFree)
    this.nextFree = start + (len / rate) * 1000
    if (start > now) await new Promise((resolve) => setTimeout(resolve, Math.min(start - now, 8000)))
    this.stats.chunksServed++
    this.stats.bytesServed += len
    return { id: offer.id, index: i, data: buf.toString('base64') }
  }

  async #announce () {
    const offer = this.#currentOffer()
    const node = this.hive.node
    if (!offer || !node) return
    for (const peerId of node.getPeers()) {
      const peer = peerId.toString()
      if (this.announced.get(peer) === offer.id || this.hive.isRefused(peer)) continue
      if (!await this.#allowedFor(offer, peer)) continue
      try {
        const p = await node.peerStore.get(peerId)
        if (!p.protocols.includes(LEARN_PROTOCOL)) continue
        const res = await request(node, peerId, LEARN_PROTOCOL, { type: 'announce', envelope: offer.envelope }, AbortSignal.timeout(10_000), 4096)
        if (res) this.announced.set(peer, offer.id)
      } catch {}
    }
  }

  /** Ask trusted peers what they offer (covers announcements we missed while offline). */
  async #pollOffers () {
    if (!this.receiving()) return
    const node = this.hive.node
    if (!node) return
    for (const peerId of node.getPeers()) {
      const peer = peerId.toString()
      if (!this.groupOf(peer) || Date.now() - (this.listed.get(peer) ?? 0) < LIST_EVERY_MS) continue
      this.listed.set(peer, Date.now())
      try {
        const res = await request(node, peerId, LEARN_PROTOCOL, { type: 'list' }, AbortSignal.timeout(10_000), 2 * LIMITS.maxEnvelopeBytes)
        for (const env of (Array.isArray(res?.offers) ? res.offers : []).slice(0, 2)) await this.#consider(env, peer)
      } catch {}
    }
  }

  // ---- adoption records (credit for training work: signed, no balance change) --

  async #reportAdoptions () {
    const rows = readJsonl(path.join(this.shareDir, 'results.jsonl'))
    const node = this.hive.node
    for (const r of rows.slice(-50)) {
      if (!HEX64.test(r?.id ?? '') || !PEER_ID.test(r?.trainer ?? '') || this.state.reported[r.id]?.done) continue
      if (!['adopted', 'rejected'].includes(r.outcome)) continue
      let entry = this.state.reported[r.id]
      if (!entry) {
        const record = await signObject(this.hive.privateKey, { kind: 'adapter-adoption', v: 1, adapter: r.id, trainer: r.trainer, adopter: this.hive.peerId, outcome: r.outcome, ts: Date.now() })
        entry = this.state.reported[r.id] = { record, done: false, since: Date.now() }
        this.state.adoptions.issued = [...this.state.adoptions.issued, record].slice(-500)
        this.#save()
      }
      if (Date.now() - entry.since > ADOPTION_GIVE_UP_MS) { entry.done = true; this.#save(); continue }
      if (!node || !this.hive.isConnected(r.trainer)) continue
      try {
        const res = await request(node, peerIdFromString(r.trainer), LEARN_PROTOCOL, { type: 'adoption', record: entry.record }, AbortSignal.timeout(10_000), 4096)
        if (res?.ok || res?.error) { entry.done = true; this.#save() }
      } catch {}
    }
  }

  async #onAdoption (record, remote) {
    if (record?.kind !== 'adapter-adoption' || record.v !== 1 || record.adopter !== remote || record.trainer !== this.hive.peerId) return { ok: false, error: 'bad_record' }
    if (!HEX64.test(record.adapter ?? '') || !['adopted', 'rejected'].includes(record.outcome) || !Number.isFinite(record.ts)) return { ok: false, error: 'bad_record' }
    if (!this.state.offered.includes(record.adapter)) return { ok: false, error: 'not_offered' }
    if (!await verifyObjectByPeer(remote, record)) return { ok: false, error: 'bad_signature' }
    const held = this.state.adoptions.held.filter((x) => !(x.adapter === record.adapter && x.adopter === remote))
    this.state.adoptions.held = [...held, record].slice(-500)
    this.#save()
    this.hive.emit('learn-adoption', { adapter: record.adapter, adopter: remote, outcome: record.outcome, name: this.#nameOf(remote) })
    return { ok: true }
  }

  // ---- revocation ----------------------------------------------------------------

  /** A maintainer-signed revocation list arrived (or was loaded): tell the engine, drop what is listed. */
  onRevocations (doc) {
    if (!doc) return
    try {
      writeJsonAtomic(path.join(this.shareDir, 'revocations.json'), { ts: doc.ts, adapters: doc.adapters, trainers: doc.trainers, sig: doc.sig }, 0o644)
    } catch (err) {
      this.hive.log(`could not write revocations for the engine: ${err.message}`)
    }
    let dropped = 0
    for (const id of this.#inboxIds()) {
      const env = readJson(path.join(this.shareDir, 'inbox', id, 'envelope.json'))
      if (this.isRevoked(id, env?.manifest?.trainer)) {
        fs.rmSync(path.join(this.shareDir, 'inbox', id), { recursive: true, force: true })
        dropped++
      }
    }
    if (this.offer && this.isRevoked(this.offer.id, this.hive.peerId)) this.offer = null
    this.hive.emit('learn-revoked', { adapters: doc.adapters.length, trainers: doc.trainers.length, dropped })
  }

  // ---- pairing ("my devices") ----------------------------------------------------

  startPairing () {
    if (!this.hive.node) throw new HiveError('disabled', 409)
    const code = newPairCode()
    this.session = { code, expires: Date.now() + LIMITS.pairingMs, failures: 0 }
    const addrs = this.#hints()
    return { code: formatCode(code), longCode: encodeLongCode({ peerId: this.hive.peerId, addrs, code }), expiresAt: this.session.expires }
  }

  /**
   * Address hints for the long code (four at most), most useful first:
   *   1. our public address, when the origin's reach check (or AutoNAT, UPnP) confirmed it;
   *   2. circuits through a configured bootstrap/origin server: reachable from anywhere, and they keep
   *      working when our own address changes;
   *   3. circuits through other public relays (another user's machine: may go away);
   *   4. private addresses (same LAN), circuits through a relay's private address last among them;
   *   5. loopback (the other computer would dial itself).
   * Measured: on two VMs the long code listed 127.0.0.1 first and the public address was crowded out;
   * in the launch rehearsal a node behind NAT listed a peer relay's private-address circuit ahead of
   * the origin's.
   */
  #hints () {
    const node = this.hive.node
    if (!node) return []
    const origins = this.hive.cfg.hive.bootstrap.map((a) => /\/p2p\/([^/]+)$/.exec(a)?.[1]).filter(Boolean)
    const all = [...ownDirectAddrs(node), ...node.getMultiaddrs().map(String).filter((s) => s.includes('/p2p-circuit'))]
    return orderHints(all, origins)
  }

  cancelPairing () {
    this.session = null
    return { ok: true }
  }

  #onPair (msg, remote) {
    const s = this.session
    if (!s || Date.now() > s.expires) { this.session = null; return { ok: false, error: 'no_session' } }
    if (typeof msg.nonce !== 'string' || !/^[0-9a-f]{32}$/.test(msg.nonce)) return { ok: false, error: 'bad_request' }
    if (!sameHex(msg.proof, pairProof(s.code, 'hello', remote, this.hive.peerId, msg.nonce))) {
      s.failures++
      if (s.failures >= LIMITS.pairingFailures) {
        this.session = null
        this.hive.emit('pairing-cancelled', { reason: 'too_many_attempts' })
      }
      return { ok: false, error: 'bad_code' }
    }
    this.session = null // one-time
    const nonce = randomBytes(16).toString('hex')
    this.#addDevice(remote, cleanName(msg.name))
    return { ok: true, nonce, proof: pairProof(s.code, 'ack', this.hive.peerId, remote, msg.nonce, nonce), name: this.#myName() }
  }

  #addDevice (peerId, name) {
    this.state.devices[peerId] = { name: name || this.state.devices[peerId]?.name || '', pairedAt: Date.now(), addrs: this.state.devices[peerId]?.addrs ?? [] }
    this.flush() // at once: the engine checks the sender of a received adapter against this file
    this.#rememberAddrs(peerId).catch(() => {})
    this.listed.delete(peerId)
    this.announced.delete(peerId)
    this.hive.log(`paired with device ${peerId}`)
    this.hive.emit('device-paired', { peerId, name })
  }

  async joinPairing (text) {
    if (!this.hive.node) throw new HiveError('disabled', 409)
    const long = typeof text === 'string' && text.trim().startsWith(LONG_PREFIX) ? decodeLongCode(text) : null
    const code = long ? long.code : normaliseCode(text)
    if (!code) throw new HiveError('invalid_code')
    let targets
    if (long) {
      if (long.peerId === this.hive.peerId) throw new HiveError('cannot_pair_self')
      // The long code names the machine: when none of its addresses answers, say so (not "no computer
      // with this code"), so the user knows the network is the problem, not the code.
      if (!await this.hive.connectTo(long.peerId, long.addrs, { viaRelays: true })) throw new HiveError('device_unreachable', 404)
      targets = [long.peerId]
    } else {
      // A short code names no machine: try the peers we are connected to (same network, or met through the hive).
      targets = []
      for (const peerId of this.hive.node.getPeers()) {
        const id = peerId.toString()
        if (this.hive.isRefused(id)) continue
        try { if ((await this.hive.node.peerStore.get(peerId)).protocols.includes(LEARN_PROTOCOL)) targets.push(id) } catch {}
        if (targets.length >= 32) break
      }
    }
    // All candidates at once (each exchange is bound to that peer's id), so the call stays well under the
    // control API's request timeout however many peers are connected.
    let wrong = false
    const tries = await Promise.all(targets.map(async (target) => {
      const nonce = randomBytes(16).toString('hex')
      let res
      try {
        res = await request(this.hive.node, peerIdFromString(target), LEARN_PROTOCOL, { type: 'pair', nonce, proof: pairProof(code, 'hello', this.hive.peerId, target, nonce), name: this.#myName() }, AbortSignal.timeout(10_000), 4096)
      } catch { return null }
      if (res?.error === 'bad_code') wrong = true
      if (!res?.ok || typeof res.nonce !== 'string' || !sameHex(res.proof, pairProof(code, 'ack', target, this.hive.peerId, nonce, res.nonce))) return null
      return { target, name: cleanName(res.name) }
    }))
    const found = tries.find(Boolean)
    if (found) {
      this.#addDevice(found.target, found.name)
      return { ok: true, device: this.#deviceView(found.target) }
    }
    throw new HiveError(wrong ? 'bad_code' : 'device_not_found', wrong ? 403 : 404)
  }

  async removeDevice (peerId) {
    if (!this.state.devices[peerId]) throw new HiveError('not_found', 404)
    delete this.state.devices[peerId]
    this.#dropInboxFrom(peerId)
    this.flush()
    const node = this.hive.node
    if (node && this.hive.isConnected(peerId)) {
      request(node, peerIdFromString(peerId), LEARN_PROTOCOL, { type: 'unpair' }, AbortSignal.timeout(5000), 1024).catch(() => {})
    }
    return { ok: true }
  }

  /** Called when a friend's "trusted for learning" switch changes. */
  onFriendTrust (peerId, trusted) {
    if (!trusted) this.#dropInboxFrom(peerId)
    this.listed.delete(peerId)
    this.announced.delete(peerId)
  }

  // ---- housekeeping ----------------------------------------------------------------

  /** Where a device can be dialed again, so either side can reconnect after a restart or a new address. */
  async #rememberAddrs (id) {
    const d = this.state.devices[id]
    const node = this.hive.node
    if (!d || !node) return
    const addrs = await knownAddrs(node, peerIdFromString(id))
    if (addrs.length > 0 && canonical(addrs) !== canonical(d.addrs ?? [])) { d.addrs = addrs.slice(0, 6); this.#save() }
  }

  onPeer (id, online, addrs = []) {
    const d = this.state.devices[id]
    if (d && addrs.length > 0) { d.addrs = addrs.slice(0, 6); this.#save() } else if (d && online) this.#rememberAddrs(id).catch(() => {})
    if (online && this.groupOf(id)) this.tick().catch(() => {})
  }

  /** Runs every maintenance round and on demand: offer, announce, resume downloads, report adoptions. */
  async tick (force = false) {
    if (this.ticking) return this.ticking
    if (!force && Date.now() - this.lastTick < TICK_MIN_MS) return
    this.lastTick = Date.now()
    this.ticking = (async () => {
      try {
        await this.#loadOffer()
        if (!this.hive.node) return
        for (const [id, d] of Object.entries(this.state.devices)) {
          if (this.hive.isConnected(id) || Date.now() - (this.dialed.get(id) ?? 0) < DEVICE_DIAL_EVERY_MS) continue
          this.dialed.set(id, Date.now())
          this.hive.connectTo(id, d.addrs ?? [], { viaRelays: true }).catch(() => {})
        }
        await this.#announce()
        await this.#pollOffers()
        if (!this.receiving()) {
          // Receiving switched off: nothing waits in the inbox (the engine also discards it).
          for (const id of this.#inboxIds()) fs.rmSync(path.join(this.shareDir, 'inbox', id), { recursive: true, force: true })
        } else {
          for (const id of this.#inboxIds()) this.#fetch(id).catch(() => {})
        }
        await this.#reportAdoptions()
      } finally {
        this.ticking = null
      }
    })()
    return this.ticking
  }

  #deviceView (peerId) {
    const d = this.state.devices[peerId]
    return { peerId, name: d?.name ?? '', pairedAt: d?.pairedAt ?? null, online: this.hive.isConnected(peerId) }
  }

  status () {
    const sw = this.switches()
    const ident = this.identity()
    const offer = this.#currentOffer()
    const held = this.state.adoptions.held
    const transfers = this.#inboxIds().map((id) => {
      const st = readJson(path.join(this.shareDir, 'inbox', id, 'state.json')) ?? {}
      return { id, from: st.from ?? null, name: st.name ?? '', group: st.group ?? null, state: st.state ?? 'downloading', done: st.done ?? 0, total: st.total ?? 0 }
    })
    return {
      switches: sw,
      identity: ident ? { model: ident.model, baseSha256: ident.base_sha256, packSha256: ident.pack_sha256, servingFormat: ident.serving_format } : null,
      devices: Object.keys(this.state.devices).map((id) => this.#deviceView(id)),
      trustedFriends: [...(this.hive.social?.friends ?? new Map())].filter(([, f]) => f.state === 'friend' && f.learnTrusted === true).map(([id]) => id),
      pairing: this.session && Date.now() < this.session.expires ? { expiresAt: this.session.expires } : null,
      offer: offer
        ? {
            id: offer.id,
            generation: offer.envelope.manifest.generation ?? null,
            audience: offer.public ? ['public'] : offer.envelope.manifest.audience,
            bytes: offer.envelope.manifest.adapter.bytes,
            announcedTo: [...this.announced.values()].filter((x) => x === offer.id).length,
            adoptedBy: held.filter((r) => r.adapter === offer.id && r.outcome === 'adopted').length,
            rejectedBy: held.filter((r) => r.adapter === offer.id && r.outcome === 'rejected').length
          }
        : null,
      transfers,
      refused: this.state.refused.slice(-20),
      adoptions: { issued: this.state.adoptions.issued.length, held: held.length },
      stats: { ...this.stats }
    }
  }
}
