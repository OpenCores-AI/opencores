// Friends, direct messages and buzz over /opencores/social/1.0.0.
//
// Rules: messages and buzzes are accepted only from accepted friends; the
// sender is the authenticated peer of the connection; messages are also signed
// so a stored message stays attributable. Everything is kept in
// $OPENCORES_HOME/hive/social.json (mode 600). Message text is stored there in
// clear: it is the user's own conversation.
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { HiveError } from './errors.mjs'
import { signObject, verifyObjectByPeer } from './identity.mjs'
import { orderHints } from './learnshare.mjs'
import { SOCIAL_PROTOCOL, ownDirectAddrs, request, serve } from './protocol.mjs'

export const MAX_MESSAGE_CHARS = 2000
export const MESSAGE_TTL_MS = 7 * 24 * 3600_000
export const BUZZ_COOLDOWN_MS = 30_000
export const MESSAGES_PER_MINUTE = 30
const MAX_MESSAGES_KEPT = 2000
const MAX_INCOMING_REQUESTS = 100
const INVITE_PREFIX = 'oc1-'
const TICK_MS = 15_000

function cleanName (name) {
  return typeof name === 'string' ? name.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 24) : ''
}

export function encodeInvite ({ peerId, addrs, name }) {
  return INVITE_PREFIX + Buffer.from(JSON.stringify({ p: peerId, a: addrs.slice(0, 4), n: name || undefined }), 'utf8').toString('base64url')
}

export function decodeInvite (code) {
  if (typeof code !== 'string' || !code.startsWith(INVITE_PREFIX) || code.length > 4000) throw new HiveError('invalid_code')
  try {
    const o = JSON.parse(Buffer.from(code.slice(INVITE_PREFIX.length), 'base64url').toString('utf8'))
    if (typeof o.p !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{40,80}$/.test(o.p)) throw new Error('peer')
    const addrs = (Array.isArray(o.a) ? o.a : []).filter((s) => typeof s === 'string' && s.startsWith('/') && s.length <= 300).slice(0, 4)
    return { peerId: o.p, addrs, name: cleanName(o.n) }
  } catch {
    throw new HiveError('invalid_code')
  }
}

export class Social {
  constructor (hive) {
    this.hive = hive
    this.file = hive.paths.social
    this.friends = new Map() // peer id -> { state, name, addrs, since, lastSeen, pendingAccept }
    this.messages = [] // { id, peer, dir, text, ts, status, sig }
    this.buzzOut = new Map()
    this.buzzIn = new Map()
    this.rate = new Map()
    this.saveTimer = null
    this.timer = null
    this.ticking = false
  }

  load () {
    try {
      const data = JSON.parse(fs.readFileSync(this.file, 'utf8'))
      for (const [id, f] of Object.entries(data.friends ?? {})) this.friends.set(id, f)
      if (Array.isArray(data.messages)) this.messages = data.messages
    } catch {}
  }

  start () {
    this.timer = setInterval(() => { this.tick().catch(() => {}) }, TICK_MS)
    this.timer.unref()
  }

  stop () {
    clearInterval(this.timer)
    this.flush()
  }

  #save () {
    if (this.saveTimer) return
    this.saveTimer = setTimeout(() => { this.saveTimer = null; this.flush() }, 200)
    this.saveTimer.unref()
  }

  flush () {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null }
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 })
      const tmp = `${this.file}.${process.pid}.tmp`
      fs.writeFileSync(tmp, JSON.stringify({ v: 1, friends: Object.fromEntries(this.friends), messages: this.messages }), { mode: 0o600 })
      fs.renameSync(tmp, this.file)
    } catch (err) {
      this.hive.log(`social write failed: ${err.message}`)
    }
  }

  #isFriend (id) {
    return this.friends.get(id)?.state === 'friend'
  }

  #name () {
    return this.hive.cfg.hive.name || ''
  }

  // ---- incoming ------------------------------------------------------------

  async register (node) {
    await serve(node, SOCIAL_PROTOCOL, (msg, remote) => this.#onMessage(msg, remote), { maxBytes: 16 * 1024, maxInboundStreams: 16 })
  }

  async #onMessage (msg, remote) {
    const f = this.friends.get(remote)
    if (f?.state === 'blocked' || this.hive.isRefused(remote)) return { ok: false, error: 'blocked' }
    switch (msg?.type) {
      case 'friend-request': {
        const name = cleanName(msg.name)
        const addrs = (Array.isArray(msg.addrs) ? msg.addrs : []).filter((s) => typeof s === 'string' && s.startsWith('/') && s.length <= 300).slice(0, 4)
        if (f?.state === 'friend') return { ok: true, accepted: true, name: this.#name() }
        if (f?.state === 'outgoing') {
          // Both sides asked: that is an accept.
          Object.assign(f, { state: 'friend', name: name || f.name, since: Date.now() })
          this.#save()
          this.hive.emit('friend-accepted', { peerId: remote, name: f.name })
          return { ok: true, accepted: true, name: this.#name() }
        }
        if (!f && [...this.friends.values()].filter((x) => x.state === 'incoming').length >= MAX_INCOMING_REQUESTS) return { ok: false, error: 'too_many_requests' }
        this.friends.set(remote, { state: 'incoming', name, addrs, since: Date.now(), lastSeen: Date.now() })
        this.#save()
        if (!f) this.hive.emit('friend-request', { peerId: remote, name })
        return { ok: true, accepted: false }
      }
      case 'friend-accept':
        if (f?.state !== 'outgoing' && f?.state !== 'friend') return { ok: false, error: 'no_request' }
        Object.assign(f, { state: 'friend', name: cleanName(msg.name) || f.name, since: f.state === 'friend' ? f.since : Date.now() })
        this.#save()
        this.hive.emit('friend-accepted', { peerId: remote, name: f.name })
        return { ok: true }
      case 'friend-decline':
      case 'friend-remove':
        if (!f || f.state === 'incoming') return { ok: true }
        this.friends.delete(remote)
        this.#save()
        this.hive.learn?.onFriendTrust(remote, false)
        this.hive.emit(msg.type === 'friend-decline' ? 'friend-declined' : 'friend-removed', { peerId: remote })
        return { ok: true }
      case 'hello':
        if (f?.state === 'friend' && cleanName(msg.name) && cleanName(msg.name) !== f.name) {
          f.name = cleanName(msg.name)
          this.#save()
        }
        return { ok: true }
      case 'message': {
        if (f?.state !== 'friend') return { ok: false, error: 'not_friends' }
        if (typeof msg.id !== 'string' || msg.id.length > 64 || typeof msg.text !== 'string' || msg.text === '' || msg.text.length > MAX_MESSAGE_CHARS || !Number.isFinite(msg.ts)) return { ok: false, error: 'bad_message' }
        const now = Date.now()
        const recent = (this.rate.get(remote) ?? []).filter((t) => now - t < 60_000)
        if (recent.length >= MESSAGES_PER_MINUTE) return { ok: false, error: 'rate_limited' }
        recent.push(now)
        this.rate.set(remote, recent)
        const signed = { id: msg.id, from: remote, to: this.hive.peerId, text: msg.text, ts: msg.ts, sig: msg.sig }
        if (!await verifyObjectByPeer(remote, signed)) return { ok: false, error: 'bad_signature' }
        if (this.messages.some((m) => m.id === msg.id && m.peer === remote)) return { ok: true, duplicate: true }
        this.#push({ id: msg.id, peer: remote, dir: 'in', text: msg.text, ts: msg.ts, receivedAt: now, status: 'received', sig: msg.sig })
        this.hive.emit('message', { id: msg.id, peer: remote, name: f.name, text: msg.text, ts: msg.ts })
        return { ok: true }
      }
      case 'buzz': {
        if (f?.state !== 'friend') return { ok: false, error: 'not_friends' }
        const now = Date.now()
        if (now - (this.buzzIn.get(remote) ?? 0) < BUZZ_COOLDOWN_MS) return { ok: false, error: 'cooldown' }
        this.buzzIn.set(remote, now)
        this.hive.emit('buzz', { peer: remote, name: f.name, ts: now })
        return { ok: true }
      }
      default:
        return { ok: false, error: 'bad_request' }
    }
  }

  #push (m) {
    this.messages.push(m)
    if (this.messages.length > MAX_MESSAGES_KEPT) this.messages.splice(0, this.messages.length - MAX_MESSAGES_KEPT)
    this.#save()
  }

  // ---- outgoing ------------------------------------------------------------

  async #send (peerId, msg) {
    const f = this.friends.get(peerId)
    if (!await this.hive.connectTo(peerId, f?.addrs ?? [], { viaRelays: true })) return null
    try {
      return await request(this.hive.node, this.hive.peerIdObject(peerId), SOCIAL_PROTOCOL, msg, AbortSignal.timeout(10_000), 4096)
    } catch {
      return null
    }
  }

  /** A copyable code with this node's peer id and a few address hints. */
  #hints () {
    const node = this.hive.node
    if (!node) return []
    // Same order as the pairing code: confirmed public address, origin relay, other public relays,
    // private, loopback (learnshare.mjs orderHints).
    const origins = this.hive.cfg.hive.bootstrap.map((a) => /\/p2p\/([^/]+)$/.exec(a)?.[1]).filter(Boolean)
    return orderHints([...ownDirectAddrs(node), ...node.getMultiaddrs().map(String).filter((s) => s.includes('/p2p-circuit'))], origins)
  }

  invite () {
    if (!this.hive.node) throw new HiveError('disabled', 409)
    return { code: encodeInvite({ peerId: this.hive.peerId, addrs: this.#hints(), name: this.#name() }), peerId: this.hive.peerId }
  }

  async add ({ code, peerId }) {
    let target
    if (typeof code === 'string' && code) target = decodeInvite(code)
    else if (typeof peerId === 'string' && /^[1-9A-HJ-NP-Za-km-z]{40,80}$/.test(peerId)) target = { peerId, addrs: [], name: '' }
    else throw new HiveError('code_or_peerId_required')
    try { this.hive.peerIdObject(target.peerId) } catch { throw new HiveError('invalid_peer_id') }
    if (target.peerId === this.hive.peerId) throw new HiveError('cannot_add_self')
    const f = this.friends.get(target.peerId)
    if (f?.state === 'blocked') throw new HiveError('blocked', 409)
    if (f?.state === 'friend') return this.#view(target.peerId, f)
    if (f?.state === 'incoming') return this.accept(target.peerId)
    const entry = f ?? { state: 'outgoing', name: target.name, addrs: target.addrs, since: Date.now(), lastSeen: 0 }
    if (target.addrs.length > 0) entry.addrs = target.addrs
    this.friends.set(target.peerId, entry)
    this.#save()
    await this.#sendRequest(target.peerId)
    return this.#view(target.peerId, this.friends.get(target.peerId))
  }

  async #sendRequest (peerId) {
    const res = await this.#send(peerId, { type: 'friend-request', name: this.#name(), addrs: this.#hints() })
    const f = this.friends.get(peerId)
    if (res?.ok && f?.state === 'outgoing') {
      f.requestSent = Date.now()
      if (res.accepted) {
        Object.assign(f, { state: 'friend', name: cleanName(res.name) || f.name, since: Date.now() })
        this.hive.emit('friend-accepted', { peerId, name: f.name })
      }
      this.#save()
    }
  }

  async accept (peerId) {
    const f = this.friends.get(peerId)
    if (f?.state !== 'incoming') throw new HiveError('no_request', 404)
    Object.assign(f, { state: 'friend', since: Date.now(), pendingAccept: true })
    this.#save()
    await this.#sendAccept(peerId)
    return this.#view(peerId, f)
  }

  async #sendAccept (peerId) {
    const res = await this.#send(peerId, { type: 'friend-accept', name: this.#name() })
    const f = this.friends.get(peerId)
    if (res?.ok && f) {
      delete f.pendingAccept
      this.#save()
    }
  }

  async decline (peerId) {
    const f = this.friends.get(peerId)
    if (f?.state !== 'incoming') throw new HiveError('no_request', 404)
    this.friends.delete(peerId)
    this.#save()
    this.#send(peerId, { type: 'friend-decline' }).catch(() => {})
    return { ok: true }
  }

  async remove (peerId) {
    const f = this.friends.get(peerId)
    if (!f) throw new HiveError('not_found', 404)
    await this.#send(peerId, { type: 'friend-remove' }).catch(() => {})
    this.friends.delete(peerId)
    this.#save()
    this.hive.learn?.onFriendTrust(peerId, false)
    return { ok: true }
  }

  /**
   * Shared learning: a separate, explicit trust for adapters from this friend. Being a friend for
   * messages is not enough; the user turns this on per friend (learnshare.mjs).
   */
  setLearningTrust (peerId, trusted) {
    if (typeof trusted !== 'boolean') throw new HiveError('trusted_must_be_boolean')
    const f = this.friends.get(peerId)
    if (f?.state !== 'friend') throw new HiveError('not_friends', 403)
    if (trusted) f.learnTrusted = true
    else delete f.learnTrusted
    this.#save()
    this.hive.learn?.onFriendTrust(peerId, trusted)
    return this.#view(peerId, f)
  }

  /** Block: no friendship, no messages, and the peer is refused by the whole daemon. */
  block (peerId) {
    try { this.hive.peerIdObject(peerId) } catch { throw new HiveError('invalid_peer_id') }
    const f = this.friends.get(peerId)
    this.friends.set(peerId, { state: 'blocked', name: f?.name ?? '', addrs: [], since: Date.now(), lastSeen: f?.lastSeen ?? 0 })
    this.#save()
    this.hive.learn?.onFriendTrust(peerId, false)
    this.hive.reputation.block(peerId, { hours: null, reason: 'blocked by user', manual: true })
    return { ok: true }
  }

  async sendMessage (peer, text) {
    if (!this.#isFriend(peer)) throw new HiveError('not_friends', 403)
    if (typeof text !== 'string' || text.trim() === '') throw new HiveError('text_required')
    if (text.length > MAX_MESSAGE_CHARS) throw new HiveError('text_too_long', 413)
    const base = { id: randomUUID(), from: this.hive.peerId, to: peer, text, ts: Date.now() }
    const signed = await signObject(this.hive.privateKey, base)
    const m = { id: base.id, peer, dir: 'out', text, ts: base.ts, status: 'queued', sig: signed.sig }
    this.#push(m)
    await this.#deliver(m)
    return this.#messageView(m)
  }

  async #deliver (m) {
    if (Date.now() - m.ts > MESSAGE_TTL_MS) {
      m.status = 'expired'
      this.#save()
      return false
    }
    const res = await this.#send(m.peer, { type: 'message', id: m.id, text: m.text, ts: m.ts, sig: m.sig })
    if (res?.ok) {
      m.status = 'delivered'
      m.deliveredAt = Date.now()
    } else if (res && ['not_friends', 'blocked', 'bad_message', 'bad_signature'].includes(res.error)) {
      m.status = 'failed'
      m.error = res.error
    } else {
      return false // offline or rate limited: stays queued
    }
    this.#save()
    this.hive.emit('message-status', { id: m.id, peer: m.peer, status: m.status })
    return true
  }

  async buzz (peer) {
    if (!this.#isFriend(peer)) throw new HiveError('not_friends', 403)
    const now = Date.now()
    const wait = BUZZ_COOLDOWN_MS - (now - (this.buzzOut.get(peer) ?? 0))
    if (wait > 0) throw new HiveError('cooldown', 429, { retryAfterMs: wait })
    this.buzzOut.set(peer, now)
    const res = await this.#send(peer, { type: 'buzz', ts: now })
    if (!res) { this.buzzOut.delete(peer); throw new HiveError('offline', 409) }
    if (!res.ok) throw new HiveError(res.error === 'cooldown' ? 'cooldown' : 'refused', res.error === 'cooldown' ? 429 : 409)
    return { ok: true }
  }

  /** Retry everything that is waiting: requests, accepts, queued messages. Also keeps friends connected. */
  async tick () {
    if (this.ticking || !this.hive.node) return
    this.ticking = true
    try {
      const now = Date.now()
      for (const [id, f] of this.friends) {
        if (f.state === 'outgoing' && now - f.since < MESSAGE_TTL_MS && !f.requestSent) await this.#sendRequest(id)
        else if (f.state === 'friend' && f.pendingAccept) await this.#sendAccept(id)
        else if (f.state === 'friend' && !this.hive.isConnected(id)) await this.hive.connectTo(id, f.addrs ?? [], { viaRelays: true })
      }
      for (const m of this.messages) {
        if (m.dir === 'out' && m.status === 'queued' && this.#isFriend(m.peer)) await this.#deliver(m)
      }
    } finally {
      this.ticking = false
    }
  }

  /** Called by the hive when a peer connects or disconnects. */
  onPeer (id, online, addrs = []) {
    const f = this.friends.get(id)
    if (!f || f.state === 'blocked') return
    f.lastSeen = Date.now()
    if (addrs.length > 0) f.addrs = addrs.slice(0, 6)
    this.#save()
    if (f.state !== 'friend') {
      if (online) this.tick().catch(() => {})
      return
    }
    this.hive.emit(online ? 'friend-online' : 'friend-offline', { peerId: id, name: f.name })
    if (online) {
      this.#send(id, { type: 'hello', name: this.#name() }).catch(() => {})
      this.tick().catch(() => {})
    }
  }

  // ---- views ---------------------------------------------------------------

  #view (peerId, f) {
    const online = this.hive.isConnected(peerId)
    return { peerId, name: f.name || '', state: f.state, online, since: f.since, lastSeen: online ? Date.now() : (f.lastSeen || null), path: online ? this.hive.pathOf(peerId) : null, learnTrusted: f.state === 'friend' && f.learnTrusted === true }
  }

  list () {
    return [...this.friends].map(([id, f]) => this.#view(id, f))
  }

  #messageView (m) {
    return { id: m.id, peer: m.peer, dir: m.dir, text: m.text, ts: m.ts, status: m.status }
  }

  listMessages ({ peer, since = 0 } = {}) {
    return this.messages.filter((m) => (!peer || m.peer === peer) && (m.receivedAt ?? m.ts) > since).map((m) => this.#messageView(m))
  }
}
