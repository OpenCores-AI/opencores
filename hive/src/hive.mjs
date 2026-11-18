// The hive itself: lending the local model to peers, asking peers, discovery,
// connectivity, receipts, reputation, and the state the control API reports.
//
// Safety rule for everything in this file: a peer job is ONE text completion.
// The prompt is passed to the local model as a single user message with no
// tools, no files and no network access on the peer's behalf, and the only
// thing sent back is the text the model produced. Prompt text from peers is
// never logged and never written to disk (only its sha256).
import { randomBytes, randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { RELAY_V2_HOP_CODEC } from '@libp2p/circuit-relay-v2'
import { peerIdFromPrivateKey, peerIdFromString } from '@libp2p/peer-id'
import { multiaddr } from '@multiformats/multiaddr'
import { COLLUSION, analyze } from './collusion.mjs'
import { configMtime, loadConfig, paths, updateConfigSection, validName } from './config.mjs'
import { HiveError } from './errors.mjs'
import { loadOrCreateIdentity, sha256Hex, signAnswer, verifyAnswer } from './identity.mjs'
import { Ledger } from './ledger.mjs'
import { createLedgerAdapter } from './ledger-adapter.mjs'
import { features } from './plan.mjs'
import {
  ASK_PROTOCOL, DEFAULT_MAX_TOKENS, MAX_PROMPT_CHARS, MAX_TOKENS_CAP, PEERS_PROTOCOL, PEER_RELAY_LIMITS, REACH_PROTOCOL, RESULT_PROTOCOL, SIGNED_PROTOCOL,
  askPeer, createNode, fetchPeers, fetchResult, isPublicAddr, knownAddrs, registerPeerExchange, request, serve
} from './protocol.mjs'
import { RULES, ReceiptStore, ipGroup, makeReceipt, signWork, verifyReceipt, verifyWork, wellFormed } from './receipts.mjs'
import { scrub } from './redact.mjs'
import { Reputation } from './reputation.mjs'
import { KINDS, MAX_SIGNED_BYTES, SignedDocs, compareVersions } from './signed.mjs'
import { LearnShare } from './learnshare.mjs'
import { ASK_MARGIN_SECONDS, MAX_JOB_SECONDS, jobLimits } from './limits.mjs'
import { Social } from './social.mjs'
import { Telemetry } from './telemetry.mjs'

export { HiveError }

// A peer job's time limits (no progress, and an overall cap scaled by the answer length) are in
// src/limits.mjs. An ask waits at most as long as a relay keeps one relayed connection (10 minutes).
export const MAX_ASK_TIMEOUT_SEC = MAX_JOB_SECONDS
export const MAX_FANOUT = 8
const MAX_ANSWER_CHARS = 32_000
const MAX_JOBS_KEPT = 200
const MAX_PEERS_KEPT = 500
const MAX_RESULTS_KEPT = 200
const RESULT_GRACE_MS = 5 * 60_000 // an answer is kept this long after the job deadline
const MAINTAIN_EVERY_MS = 20_000
const CONFIG_POLL_MS = 5_000
const DIAL_BACKOFF_MS = 5 * 60_000
const REFUSAL_MEMORY_MS = 60_000
const DOCS_EVERY_MS = 10 * 60_000
const REPO_CHECK_EVERY_MS = 24 * 3600_000
const PING_EVERY_MS = 60_000
const REACH_EVERY_MS = 10 * 60_000 // ask the origin server again for our public address

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function clampInt (v, fallback, min, max) {
  const n = Number(v)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, Math.floor(n)))
}

/** Tokens to put on a receipt: what the responder reported, bounded by what the text can be. */
function boundTokens (reported, text, maxTokens) {
  const estimate = Math.max(1, Math.ceil(text.length / 4))
  const n = Number.isFinite(reported) && reported > 0 && reported <= estimate * 2 + 16 ? Math.floor(reported) : estimate
  return Math.min(n, maxTokens)
}

export class Hive {
  constructor ({ home, version = '0.0.0', log = () => {} }) {
    this.paths = paths(home)
    this.home = this.paths.home
    this.version = version
    this.log = log
    this.cfg = loadConfig(this.home)
    this.cfgMtime = configMtime(this.home)
    this.events = new EventEmitter()
    this.events.setMaxListeners(100)
    this.node = null
    this.servingRelay = false
    this.wantRelayServer = false
    this.jobs = new Map() // id -> job we asked
    this.pending = new Map() // "jobId|peer" -> resolve(result) for answers pushed to us
    this.results = new Map() // job id -> answers we produced, kept until fetched or expired
    this.peers = new Map() // peer id -> { addrs, lastSeen, hive, refusedAt, rttMs, pingedAt, spotChecks }
    this.punched = new Set() // peers whose direct connection came after a relayed one
    this.mdnsPeers = new Set() // peers found on the local network
    this.zeroPeers = new Set() // peers whose receipts count for nothing (collusion signals)
    this.collusion = new Map() // peer id -> { trust, signals }
    this.rate = new Map() // peer id -> timestamps of accepted jobs
    this.dialBackoff = new Map() // peer id -> time of last failed dial
    this.activeJobs = 0
    this.lastBusy = 0
    this.lastDocsPoll = 0
    this.repo = { checkedAt: 0, tag: null, version: null, commit: null, error: null }
    this.announcedUpdate = null
    // What the origin server last told us: public IP we connect from, and whether our TCP port answered there.
    this.reach = { ip: null, port: null, ok: false, checkedAt: 0, mapped: null }
    this.reachBusy = false
    this.transition = Promise.resolve()
    this.timers = []
  }

  emit (type, data = {}) {
    this.events.emit('event', { type, ts: Date.now(), data })
  }

  peerIdObject (id) {
    return peerIdFromString(id)
  }

  async start () {
    this.privateKey = await loadOrCreateIdentity(this.paths.identity)
    this.peerId = peerIdFromPrivateKey(this.privateKey).toString()
    this.ledger = new Ledger(this.paths.ledger, this.privateKey, this.peerId)
    this.ledger.load()
    this.receipts = new ReceiptStore(this.paths.receipts, this.peerId)
    this.receipts.load()
    this.ledgerAdapter = createLedgerAdapter(this.cfg.ledger.backend, this.receipts, this.log)
    this.reputation = new Reputation(this.paths.reputation, this.log)
    this.reputation.load()
    this.reputation.settleMs = RULES.settleMs
    this.reputation.onBlock = (id) => { this.receipts.invalidate(); this.#hangUp(id) }
    this.receipts.context = () => ({ zero: this.zeroPeers, banned: (id) => this.docs.isBanned(id), voids: this.reputation.voids() })
    this.docs = new SignedDocs(this.paths.signedDocs, this.log)
    await this.docs.load()
    this.docs.onChange = (doc) => this.#onSignedDoc(doc)
    this.social = new Social(this)
    this.social.load()
    this.learn = new LearnShare(this)
    this.learn.load()
    this.learn.onRevocations(this.docs.get('revocations'))
    this.telemetry = new Telemetry(this)
    try { Object.assign(this.repo, JSON.parse(fs.readFileSync(path.join(this.paths.hiveDir, 'update-check.json'), 'utf8'))) } catch {}
    if (this.cfg.error) this.log(`config.json could not be read (${this.cfg.error.message}); using defaults`)
    if (this.cfg.hive.enabled) await this.#startNode()
    this.social.start()
    await this.telemetry.start() // independent of hive.enabled
    const poll = setInterval(() => { this.#pollConfig().catch(() => {}) }, CONFIG_POLL_MS)
    const maintain = setInterval(() => { this.#maintain().catch(() => {}) }, MAINTAIN_EVERY_MS)
    poll.unref()
    maintain.unref()
    this.timers.push(poll, maintain)
    this.#checkRepo().catch(() => {})
  }

  async stop () {
    for (const t of this.timers) clearInterval(t)
    this.timers = []
    this.telemetry?.stop()
    this.social?.stop()
    this.learn?.stop()
    await this.#serial(() => this.#stopNode())
    this.reputation?.flush()
    await this.receipts?.flush()
    await this.ledger?.flush()
  }

  // ---- blocklists ----------------------------------------------------------

  /** Peers this daemon will not talk to: local blocklist or the signed network blocklist. */
  isRefused (id) {
    return this.reputation.isBlocked(id) || this.docs.isBanned(id)
  }

  #hangUp (id) {
    const node = this.node
    if (!node) return
    try { node.hangUp(peerIdFromString(id)).catch(() => {}) } catch {}
  }

  // ---- node lifecycle ------------------------------------------------------

  #serial (fn) {
    const run = this.transition.then(fn, fn)
    this.transition = run.catch(() => {})
    return run
  }

  async #startNode () {
    if (this.node) return
    const h = this.cfg.hive
    const relayServer = h.serveRelay && (h.reachability === 'public' || this.wantRelayServer) ? PEER_RELAY_LIMITS : null
    const opts = {
      privateKey: this.privateKey,
      listenPort: h.listenPort,
      wsPort: h.wsPort,
      useMdns: h.mdns,
      onMdnsPeer: (info) => { this.mdnsPeers.add(info.id.toString()) },
      relayListen: h.relay,
      directListen: h.directListen,
      announce: h.announce,
      useUpnp: h.upnp && h.directListen,
      relayServer,
      refuse: (id) => this.isRefused(id),
      maxConnections: Math.max(h.maxPeers * 2, 16) + (relayServer ? relayServer.maxReservations : 0)
    }
    let node
    try {
      node = await createNode(opts)
    } catch (err) {
      // Most likely the listen port is taken. A random port still lets us dial out.
      this.log(`could not listen on port ${h.listenPort} (${String(err.message).split('\n')[0]}); using a random port`)
      try {
        node = await createNode({ ...opts, listenPort: 0, wsPort: 0 })
      } catch {
        node = await createNode({ ...opts, listenPort: 0, wsPort: 0, relayListen: false })
      }
    }
    await registerPeerExchange(node, (id) => this.isRefused(id))
    await serve(node, ASK_PROTOCOL, (msg, remote, conn) => this.#onAsk(msg, remote, conn), { maxInboundStreams: 8 })
    await serve(node, RESULT_PROTOCOL, (msg, remote) => this.#onResult(msg, remote), { maxBytes: 300 * 1024, maxInboundStreams: 16 })
    await serve(node, SIGNED_PROTOCOL, async (msg, remote) => {
      // A peer may hand us a newer document; it is kept only if the maintainer signed it.
      if (msg?.offer) return { ok: await this.docs.offer(msg.offer, remote) }
      return { doc: KINDS.includes(msg?.kind) ? this.docs.get(msg.kind) : null }
    }, { maxBytes: MAX_SIGNED_BYTES })
    await this.social.register(node)
    await this.learn.register(node)

    node.addEventListener('peer:connect', (evt) => {
      const id = evt.detail.toString()
      this.#touch(id)
      this.social.onPeer(id, true)
      this.learn.onPeer(id, true)
    })
    node.addEventListener('peer:disconnect', (evt) => {
      const id = evt.detail.toString()
      this.#touch(id)
      this.punched.delete(id)
      this.social.onPeer(id, false)
    })
    node.addEventListener('connection:open', (evt) => {
      // A direct connection appearing while a relayed one exists is a hole punch (DCUtR).
      const conn = evt.detail
      if (conn.limits != null) return
      const id = conn.remotePeer.toString()
      if (node.getConnections(conn.remotePeer).some((c) => c.limits != null)) this.punched.add(id)
    })
    node.addEventListener('peer:identify', (evt) => {
      const d = evt.detail
      const id = d.peerId.toString()
      const info = this.#touch(id)
      info.hive = d.protocols.includes(ASK_PROTOCOL)
      info.addrs = d.listenAddrs.slice(0, 8).map((a) => a.toString())
      this.social.onPeer(id, true, info.addrs.map((a) => (a.endsWith(`/p2p/${id}`) ? a : `${a}/p2p/${id}`)))
      this.learn.onPeer(id, true, info.addrs.map((a) => (a.endsWith(`/p2p/${id}`) ? a : `${a}/p2p/${id}`)))
      if (d.protocols.includes(PEERS_PROTOCOL)) this.#exchangeWith(d.peerId).catch(() => {})
      if (d.protocols.includes(SIGNED_PROTOCOL)) this.#fetchDocs(d.peerId).catch(() => {})
      if (d.protocols.includes(REACH_PROTOCOL)) this.#checkReach(d.peerId).catch(() => {})
    })
    node.addEventListener('peer:update', (evt) => {
      const peer = evt.detail.peer
      const info = this.peers.get(peer.id.toString())
      if (info && peer.protocols.length > 0) info.hive = peer.protocols.includes(ASK_PROTOCOL)
    })
    node.addEventListener('peer:discovery', (evt) => {
      // libp2p fires this for EVERY peer new to its peer store (mDNS, peer exchange, a relay's
      // listing, an inbound dial), not only for mDNS. Dial it, but do not treat it as local: only
      // the mDNS service's own results (onMdnsPeer) mean "on this network" (launch rehearsal: every
      // job between two homes was counted as local and earned nothing).
      this.connectTo(evt.detail.id.toString(), evt.detail.multiaddrs.map(String), { discovered: true }).catch(() => {})
    })
    this.node = node
    this.servingRelay = relayServer != null
    this.log(`hive node up as ${this.peerId} on ${node.getMultiaddrs().map(String).join(', ') || '(no listen address)'}${this.servingRelay ? ' (serving as relay)' : ''}`)
    this.#maintain().catch(() => {})
  }

  async #stopNode () {
    const node = this.node
    if (!node) return
    this.node = null
    this.servingRelay = false
    this.punched.clear()
    this.reach.mapped = null // the address mapping lived in the stopped node
    try {
      await node.stop()
    } catch (err) {
      this.log(`error while stopping the hive node: ${err.message}`)
    }
    this.log('hive node stopped')
  }

  #touch (id) {
    let info = this.peers.get(id)
    if (!info) {
      if (this.peers.size >= MAX_PEERS_KEPT) this.peers.delete(this.peers.keys().next().value)
      info = { addrs: [], lastSeen: 0, hive: null, refusedAt: 0, rttMs: null, pingedAt: 0, spotChecks: 0 }
      this.peers.set(id, info)
    }
    info.lastSeen = Date.now()
    return info
  }

  #connectedIds () {
    return this.node ? this.node.getPeers().map((p) => p.toString()) : []
  }

  isConnected (id) {
    return this.#connectedIds().includes(id)
  }

  /** How we are connected to a peer right now: "direct", "punched", "relay", or null. */
  pathOf (id) {
    const node = this.node
    if (!node) return null
    const conns = node.getConnections().filter((c) => c.remotePeer.toString() === id)
    if (conns.length === 0) return null
    if (conns.every((c) => c.limits != null)) return 'relay'
    return this.punched.has(id) ? 'punched' : 'direct'
  }

  /** True when other machines on the internet can dial us directly. */
  reachable () {
    const mode = this.cfg.hive.reachability
    if (mode === 'public') return this.node != null
    if (mode === 'private' || !this.node) return false
    // libp2p only lists a public address once AutoNAT (or a port mapping) confirmed it.
    return this.node.getMultiaddrs().some((a) => isPublicAddr(a.toString()))
  }

  /** How the rest of the network reaches this node. */
  #ownPath () {
    if (!this.node) return 'none'
    if (this.reachable()) return 'direct'
    if (this.punched.size > 0) return 'punched'
    if (this.node.getMultiaddrs().some((a) => a.toString().includes('/p2p-circuit'))) return 'relay'
    return 'none'
  }

  // ---- discovery and connectivity -----------------------------------------

  async #maintain () {
    const node = this.node
    if (!node || this.maintaining) return
    this.maintaining = true
    try {
      // A node that turns out to be publicly reachable starts serving as a relay.
      if (this.cfg.hive.serveRelay && !this.servingRelay && this.reachable()) {
        this.wantRelayServer = true
        this.log('publicly reachable: restarting the node to also serve as a relay')
        this.#serial(async () => { await this.#stopNode(); await this.#startNode() }).catch(() => {})
        return
      }
      const connected = new Set(this.#connectedIds())
      await Promise.allSettled(this.cfg.hive.bootstrap.map(async (addr) => {
        const id = /\/p2p\/([^/]+)$/.exec(addr)?.[1]
        if (id === this.peerId || (id && connected.has(id))) return
        if (!id && node.getConnections().some((c) => c.remoteAddr.toString().startsWith(addr))) return
        try {
          await node.dial(multiaddr(addr), { signal: AbortSignal.timeout(10_000) })
        } catch (err) {
          const why = err.name === 'AbortError' || err.name === 'TimeoutError' ? 'no answer within 10 s (offline, or the network blocks it)' : String(err.message).split('\n')[0]
          this.log(`bootstrap dial failed for ${addr}: ${why}; trying again in 20 s`)
        }
      }))
      const pollDocs = Date.now() - this.lastDocsPoll > DOCS_EVERY_MS
      if (pollDocs) this.lastDocsPoll = Date.now()
      for (const peerId of node.getPeers().slice(0, 16)) {
        if (this.node !== node) return
        const id = peerId.toString()
        if (this.isRefused(id)) { this.#hangUp(id); continue }
        try {
          const peer = await node.peerStore.get(peerId)
          if (peer.protocols.includes(PEERS_PROTOCOL)) await this.#exchangeWith(peerId)
          if (pollDocs && peer.protocols.includes(SIGNED_PROTOCOL)) await this.#fetchDocs(peerId)
          if (peer.protocols.includes(REACH_PROTOCOL) && Date.now() - this.reach.checkedAt > REACH_EVERY_MS) await this.#checkReach(peerId)
          const info = this.#touch(id)
          if (peer.protocols.includes(ASK_PROTOCOL) && Date.now() - info.pingedAt > PING_EVERY_MS) {
            info.pingedAt = Date.now()
            info.rttMs = await node.services.ping.ping(peerId, { signal: AbortSignal.timeout(5000) }).catch(() => null)
          }
        } catch {}
      }
      this.#checkRepo().catch(() => {})
      this.learn.tick().catch((err) => this.log(`shared learning: ${err.message}`))
      this.#pruneResults()
      this.#reviewSoon()
    } finally {
      this.maintaining = false
    }
  }

  /** Our TCP listen port (not WebSockets, not relayed), or null when we open none. */
  #tcpListenPort () {
    for (const a of this.node?.getMultiaddrs() ?? []) {
      const m = /^\/ip4\/[\d.]+\/tcp\/(\d+)(\/p2p\/[^/]+)?$/.exec(a.toString())
      if (m) return Number(m[1])
    }
    return null
  }

  /**
   * Ask the origin server which public IP we come from and whether our TCP port answers there.
   * libp2p does not learn a TCP node's public address from identify, and AutoNAT needs four
   * different networks to agree, so this is how a machine with a forwarded port or a 1:1 NAT
   * (a cloud VM) finds out it can be dialed, and how an address change is noticed.
   */
  async #checkReach (peerId) {
    const node = this.node
    if (!node || this.reachBusy) return
    this.reachBusy = true
    try {
      const port = this.cfg.hive.directListen ? this.#tcpListenPort() : null
      const res = await request(node, peerId, REACH_PROTOCOL, { port: port ?? 0 }, AbortSignal.timeout(10_000), 1024)
      if (this.node !== node || typeof res?.ip !== 'string' || res.ip.length > 64 || res.error === 'rate_limited') return
      const prev = this.reach
      const ok = res.ok === true && port != null && res.port === port
      if (prev.ip && prev.ip !== res.ip) this.log(`public address changed: ${prev.ip} -> ${res.ip}`)
      else if (!prev.ip) this.log(`public address ${res.ip} (seen by ${peerId.toString().slice(0, 16)}...); port ${port ?? 'none'} ${ok ? 'reachable' : 'not reachable'} from the internet`)
      this.reach = { ip: res.ip, port, ok, checkedAt: Date.now(), mapped: prev.mapped }
      const am = node.components?.addressManager
      if (!am) return
      const m = prev.mapped
      if (m && (!ok || m.ip !== res.ip || m.port !== port)) {
        for (const internal of m.internal) am.removePublicAddressMapping(internal, m.port, m.ip, m.port, 'tcp')
        this.reach.mapped = null
        if (!ok) this.log(`port ${m.port} no longer answers on ${m.ip}`)
      }
      if (ok && !this.reach.mapped && isPublicAddr(`/ip4/${res.ip}/tcp/${port}`)) {
        // Map every LAN address we listen on to the public one, and mark it confirmed:
        // getMultiaddrs() then lists it, identify tells peers, and the long pairing code carries it.
        const internal = [...new Set(node.getMultiaddrs().map(String)
          .map((s) => new RegExp(`^/ip4/([\\d.]+)/tcp/${port}(/p2p/[^/]+)?$`).exec(s)?.[1])
          .filter((ip) => ip && ip !== res.ip))]
        for (const ip of internal) am.addPublicAddressMapping(ip, port, res.ip, port, 'tcp')
        am.confirmObservedAddr(multiaddr(`/ip4/${res.ip}/tcp/${port}`), { type: 'ip-mapping', ttl: 2 * REACH_EVERY_MS })
        this.reach.mapped = { ip: res.ip, port, internal }
      }
    } catch {
      // Older server, or the connection dropped: try again at the next maintenance round.
    } finally {
      this.reachBusy = false
    }
  }

  async #exchangeWith (peerId) {
    const node = this.node
    if (!node) return
    const found = await fetchPeers(node, peerId)
    let dials = 0
    for (const p of found) {
      if (dials >= 5) break
      if (node.getPeers().length >= this.cfg.hive.maxPeers) break
      if (this.isConnected(p.id) || p.id === this.peerId) continue
      dials++
      await this.connectTo(p.id, p.addrs.map(String), { discovered: true })
    }
  }

  /**
   * Make sure we are connected to a peer. Order: direct addresses, then relayed
   * ones (after which libp2p's DCUtR tries to punch a direct connection by itself).
   *   discovered  peer came from mDNS/peer exchange: honour the 5 minute backoff
   *   viaRelays   also try every relay we are connected to (used for friends)
   */
  async connectTo (id, addrStrings = [], { discovered = false, viaRelays = false } = {}) {
    const node = this.node
    if (!node || id === this.peerId || this.isRefused(id)) return false
    if (this.isConnected(id)) return true
    if (discovered && Date.now() - (this.dialBackoff.get(id) ?? 0) < DIAL_BACKOFF_MS) return false
    const all = new Set()
    for (const s of addrStrings) all.add(s.endsWith(`/p2p/${id}`) ? s : `${s}/p2p/${id}`)
    try {
      for (const s of await knownAddrs(node, peerIdFromString(id))) all.add(s)
    } catch {}
    if (viaRelays) {
      for (const conn of node.getConnections()) {
        if (conn.limits != null) continue
        try {
          const relay = await node.peerStore.get(conn.remotePeer)
          if (!relay.protocols.includes(RELAY_V2_HOP_CODEC)) continue
          const rid = conn.remotePeer.toString()
          const base = conn.remoteAddr.toString()
          all.add(`${base.endsWith(`/p2p/${rid}`) ? base : `${base}/p2p/${rid}`}/p2p-circuit/p2p/${id}`)
        } catch {}
      }
    }
    const parsed = []
    for (const s of all) {
      try { parsed.push(multiaddr(s)) } catch {}
    }
    const direct = parsed.filter((a) => !a.toString().includes('/p2p-circuit'))
    const relayed = parsed.filter((a) => a.toString().includes('/p2p-circuit'))
    for (const [kind, list] of [['direct', direct], ['relay', relayed]]) {
      if (list.length === 0) continue
      try {
        await node.dial(list, { signal: AbortSignal.timeout(kind === 'direct' ? 6_000 : 15_000) })
        this.dialBackoff.delete(id)
        if (kind === 'relay') this.log(`reached ${id} through a relay${direct.length > 0 ? ' after the direct dial failed' : ''}`)
        return true
      } catch {}
    }
    if (this.dialBackoff.size > 1000) this.dialBackoff.clear()
    this.dialBackoff.set(id, Date.now())
    return false
  }

  // ---- same network, collusion --------------------------------------------

  /**
   * True when a peer is on our own network: found by mDNS, seen at a private
   * address, or at a public address in the same /24 as ours. Jobs still work
   * between such peers; their receipts are flagged local and earn nothing.
   */
  #isLocal (id, remoteAddr) {
    if (this.mdnsPeers.has(id)) return true
    const node = this.node
    const addrs = remoteAddr ? [remoteAddr] : node ? node.getConnections().filter((c) => c.remotePeer.toString() === id).map((c) => c.remoteAddr) : []
    const own = new Set(node ? node.getMultiaddrs().map((a) => ipGroup(a)).filter((g) => g !== 'lan' && g !== 'unknown') : [])
    return addrs.some((a) => { const g = ipGroup(a); return g === 'lan' || own.has(g) })
  }

  /** Run the collusion signals over every receipt we know and act on the result. */
  #reviewCollusion () {
    const cut = (id) => this.reputation.lastBlockAt(id)
    // Receipts from before a peer's last block were already punished: only newer ones can re-offend.
    const result = analyze(this.receipts.all().filter((r) => r.ts > cut(r.asker) && r.ts > cut(r.responder)))
    const zero = new Set()
    for (const [peer, p] of result.peers) {
      if (peer === this.peerId || p.trust >= COLLUSION.blockBelow) continue
      zero.add(peer)
      if (!this.reputation.isBlocked(peer)) {
        const hours = this.reputation.blockEscalating(peer, `collusion signals: ${p.signals.map((x) => x.signal).join(', ')} (trust ${p.trust})`)
        this.emit('peer-blocked', { peerId: peer, hours, trust: p.trust, signals: p.signals.map((x) => x.signal) })
      }
    }
    // Soft signals (two peers mostly serving each other, a closed set): zero value, no block.
    for (const pair of result.zeroPairs) {
      const [a, b] = pair.split('|')
      if (a === this.peerId) zero.add(b)
      if (b === this.peerId) zero.add(a)
    }
    this.zeroPeers = zero
    this.collusion = result.peers
    this.receipts.invalidate()
  }

  #reviewSoon () {
    if (this.reviewTimer) return
    this.reviewTimer = setTimeout(() => { this.reviewTimer = null; try { this.#reviewCollusion() } catch (err) { this.log(`collusion review failed: ${err.message}`) } }, 1000)
    this.reviewTimer.unref()
  }

  collusionView () {
    return {
      zeroValuePeers: [...this.zeroPeers],
      peers: [...this.collusion].filter(([id]) => id !== this.peerId).map(([peerId, p]) => ({ peerId, trust: p.trust, signals: p.signals }))
    }
  }

  // ---- signed documents and updates ---------------------------------------

  async #fetchDocs (peerId) {
    const node = this.node
    if (!node) return
    for (const kind of KINDS) {
      try {
        const res = await request(node, peerId, SIGNED_PROTOCOL, { kind }, AbortSignal.timeout(8000), MAX_SIGNED_BYTES)
        if (res?.doc) await this.docs.offer(res.doc, peerId.toString())
      } catch {}
    }
  }

  #onSignedDoc (doc) {
    this.receipts.invalidate()
    // Pass it on: every connected peer that speaks the protocol gets the new document.
    const node = this.node
    if (node) {
      for (const peerId of node.getPeers()) {
        node.peerStore.get(peerId).then((peer) => {
          if (peer.protocols.includes(SIGNED_PROTOCOL)) return request(node, peerId, SIGNED_PROTOCOL, { offer: doc }, AbortSignal.timeout(8000), 4096)
        }).catch(() => {})
      }
    }
    if (doc.kind === 'blocklist') {
      for (const id of this.#connectedIds()) if (this.docs.isBanned(id)) this.#hangUp(id)
    } else if (doc.kind === 'revocations') {
      this.learn.onRevocations(doc)
    } else {
      this.#announceUpdate()
    }
  }

  #announceUpdate () {
    const u = this.updateInfo()
    if (!u.updateAvailable || this.announcedUpdate === `${u.latest}|${u.signed}`) return
    this.announcedUpdate = `${u.latest}|${u.signed}`
    this.log(`update available: ${u.latest} (${u.signed ? 'signed manifest' : 'unsigned repository tag'})`)
    this.emit('update-available', { current: u.current, latest: u.latest, signed: u.signed, upgradeRequired: u.upgradeRequired, auto: u.auto, notes: u.manifest?.notes ?? '' })
  }

  /** Second source: the repository's tags. Informational only, never trusted like a signed manifest. */
  async #checkRepo () {
    const url = this.cfg.update.repoUrl
    if (!url || Date.now() - this.repo.checkedAt < REPO_CHECK_EVERY_MS) return
    this.repo.checkedAt = Date.now()
    this.repo.error = null
    try {
      const u = new URL(url)
      const local = ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)
      if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) throw new Error('update.repoUrl must be https')
      const gh = /^\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/.exec(u.pathname)
      const tagsUrl = u.hostname === 'github.com' && gh ? `https://api.github.com/repos/${gh[1]}/${gh[2]}/tags?per_page=50` : url
      const res = await fetch(tagsUrl, { headers: { accept: 'application/json', 'user-agent': `opencores-hive/${this.version}` }, signal: AbortSignal.timeout(10_000) })
      if (!res.ok) throw new Error(`tags URL answered ${res.status}`)
      const tags = (await res.json()).filter((t) => typeof t?.name === 'string' && /^v?\d+\.\d+\.\d+$/.test(t.name))
      tags.sort((a, b) => compareVersions(b.name, a.name))
      const top = tags[0]
      Object.assign(this.repo, top ? { tag: top.name, version: top.name.replace(/^v/, ''), commit: typeof top.commit?.sha === 'string' ? top.commit.sha : null } : { tag: null, version: null, commit: null })
    } catch (err) {
      this.repo.error = String(err.message).slice(0, 120)
    }
    try {
      fs.mkdirSync(this.paths.hiveDir, { recursive: true, mode: 0o700 })
      fs.writeFileSync(path.join(this.paths.hiveDir, 'update-check.json'), JSON.stringify(this.repo), { mode: 0o600 })
    } catch {}
    this.#announceUpdate()
  }

  updateInfo () {
    const manifest = this.docs.get('release')
    const signedNewer = manifest != null && compareVersions(manifest.version, this.version) > 0
    const repoNewer = this.repo.version != null && compareVersions(this.repo.version, this.version) > 0
    return {
      current: this.version,
      latest: signedNewer ? manifest.version : repoNewer ? this.repo.version : this.version,
      updateAvailable: signedNewer || repoNewer,
      // Only a signed manifest is proof. A repository tag alone is a hint.
      signed: signedNewer,
      upgradeRequired: manifest != null && compareVersions(this.version, manifest.minVersion) < 0,
      manifest,
      repoTag: this.cfg.update.repoUrl ? { tag: this.repo.tag, commit: this.repo.commit, checkedAt: this.repo.checkedAt || null, error: this.repo.error } : null,
      // The tag's commit must equal the manifest's commit before anything is installed.
      commitMatches: manifest != null && this.repo.commit != null && this.repo.tag === manifest.tag ? this.repo.commit === manifest.commit : null,
      auto: this.cfg.update.auto,
      command: 'opencores update'
    }
  }

  // ---- config --------------------------------------------------------------

  async #pollConfig () {
    const m = configMtime(this.home)
    if (m === this.cfgMtime) return
    this.cfgMtime = m
    await this.#serial(() => this.#applyConfig())
  }

  async #applyConfig () {
    this.cfg = loadConfig(this.home)
    this.cfgMtime = configMtime(this.home)
    if (this.cfg.hive.enabled && !this.node) await this.#startNode()
    if (!this.cfg.hive.enabled && this.node) await this.#stopNode()
  }

  #set (section, patch) {
    return this.#serial(async () => {
      updateConfigSection(section, patch, this.home)
      await this.#applyConfig()
    })
  }

  setEnabled (enabled) { return this.#set('hive', { enabled }) }
  setLend (lend) { return this.#set('hive', { lend }) }
  setTelemetry (patch) { return this.#set('telemetry', patch) }

  setName (name) {
    if (name !== '' && !validName(name)) throw new HiveError('invalid_name')
    return this.#set('hive', { name: String(name).trim() })
  }

  markBusy () {
    this.lastBusy = Date.now()
  }

  userBusy () {
    return Date.now() - this.lastBusy < this.cfg.hive.idleSeconds * 1000
  }

  // ---- lending: answer one peer job ---------------------------------------

  #busyReason () {
    const h = this.cfg.hive
    if (this.userBusy()) return 'busy'
    if (h.idleLoadCheck && os.loadavg()[0] >= os.cpus().length) return 'busy'
    if (this.activeJobs >= 1) return 'busy'
    return null
  }

  #rateLimited (peer) {
    const now = Date.now()
    const recent = (this.rate.get(peer) ?? []).filter((t) => now - t < 60_000)
    if (recent.length >= this.cfg.hive.rateLimitPerMinute) {
      this.rate.set(peer, recent)
      return true
    }
    recent.push(now)
    if (this.rate.size > 2000) this.rate.clear()
    this.rate.set(peer, recent)
    return false
  }

  /**
   * A peer submits a job. The reply is immediate: an ack or a refusal. The answer
   * travels later over /opencores/result/1.0.0, so no stream has to stay open
   * while the model works.
   */
  #onAsk (req, remote, connection) {
    // The rate limit, the ledger and the result all use the authenticated remote
    // peer of the connection, never the `from` field of the request.
    const id = typeof req?.id === 'string' ? req.id.slice(0, 64) : ''
    const h = this.cfg.hive
    const prompt = req?.prompt
    const now = Date.now()
    const maxTokens = clampInt(req?.maxTokens, DEFAULT_MAX_TOKENS, 1, MAX_TOKENS_CAP)
    // Our own limits for this prompt and answer length; the asker's deadline, when earlier, wins.
    const limits = jobLimits({ promptChars: typeof prompt === 'string' ? prompt.length : 0, maxTokens, cfg: h })
    const deadline = Number.isFinite(req?.deadline) ? req.deadline : now + limits.overallMs
    const minVersion = this.docs.get('release')?.minVersion
    let refusal = null
    if (!h.enabled || this.node == null) refusal = 'disabled'
    else if (this.isRefused(remote)) refusal = 'blocked'
    else if (minVersion && compareVersions(typeof req?.version === 'string' ? req.version : '0.0.0', minVersion) < 0) refusal = 'upgrade_required'
    else if (!h.lend) refusal = 'not_lending'
    else if (id === '' || typeof prompt !== 'string' || prompt.trim() === '') refusal = 'bad_request'
    else if (prompt.length > MAX_PROMPT_CHARS) refusal = 'prompt_too_large'
    else if (deadline <= now) refusal = 'expired'
    else if (this.results.has(id)) refusal = 'duplicate'
    else refusal = this.#busyReason() ?? (this.#rateLimited(remote) ? 'rate_limited' : null)
    if (refusal) return { id, error: refusal }

    this.activeJobs++
    const entry = { asker: remote, status: 'running', response: null, expires: deadline + RESULT_GRACE_MS, delivered: false }
    this.results.set(id, entry)
    const group = ipGroup(connection.remoteAddr)
    entry.local = this.#isLocal(remote, connection.remoteAddr)
    const overallMs = Math.min(limits.overallMs, deadline - now)
    const jobLimitsNow = { ...limits, overallMs, firstTokenMs: Math.min(limits.firstTokenMs, overallMs) }
    this.#work(id, entry, prompt, maxTokens, jobLimitsNow, group).catch((err) => this.log(`peer job ${id} crashed: ${err.message}`))
    return { id, accepted: true }
  }

  async #work (id, entry, prompt, maxTokens, limits, group) {
    const started = Date.now()
    entry.tokens = 0
    try {
      // entry.tokens is the progress an asker sees when it polls (status 'pending').
      const result = await this.#complete(prompt, maxTokens, limits, (n) => { entry.tokens = n })
      const ms = Date.now() - started
      const sig = await signAnswer(this.privateKey, id, prompt, result.text)
      const promptHash = sha256Hex(prompt)
      const textHash = sha256Hex(result.text)
      // The work statement: what we did, in hashes, signed. It ends up inside the receipt.
      const workSig = await signWork(this.privateKey, { jobId: id, asker: entry.asker, responder: this.peerId, promptHash, answerHash: textHash, tokens: result.tokens, ms })
      entry.response = { id, text: result.text, ms, model: result.model, tokens: result.tokens, peer: this.peerId, sig, workSig }
      this.ledger.append({ type: 'served', id, to: entry.asker, promptHash, textHash, ms, tokens: result.tokens, model: result.model, group, local: entry.local })
      this.log(`served job ${id} for ${entry.asker} in ${ms} ms`)
    } catch (err) {
      this.log(`peer job ${id} failed: ${err.message}`)
      // 'stalled': no new token within the stall limit; 'timeout': over the job's overall limit.
      const error = err.code === 'stalled' ? 'stalled' : err.code === 'timeout' || err.name === 'TimeoutError' ? 'timeout' : 'model_error'
      entry.response = { id, error }
    } finally {
      this.activeJobs--
      entry.status = 'done'
    }
    await this.#deliver(id, entry)
  }

  /** Push the answer to the asker, over whatever path exists now, retrying until it expires. */
  async #deliver (id, entry) {
    let wait = 500
    while (!entry.delivered && Date.now() < entry.expires && this.results.get(id) === entry) {
      const node = this.node
      if (node) {
        try {
          const ack = await request(node, peerIdFromString(entry.asker), RESULT_PROTOCOL, { type: 'deliver', ...entry.response }, AbortSignal.timeout(10_000), 4096)
          if (ack?.ok || ack?.error === 'unknown_job') { entry.delivered = true; break }
        } catch {}
      }
      await sleep(wait)
      wait = Math.min(wait * 2, 10_000)
    }
  }

  #pruneResults () {
    const now = Date.now()
    for (const [id, e] of this.results) {
      // Fetched answers are dropped after a minute, the rest when they expire.
      if (now > e.expires || (e.delivered && now > (e.deliveredAt ?? (e.deliveredAt = now)) + 60_000)) this.results.delete(id)
    }
    while (this.results.size > MAX_RESULTS_KEPT) this.results.delete(this.results.keys().next().value)
  }

  /** /opencores/result/1.0.0: deliver (to the asker), fetch and receipt (to the responder). */
  async #onResult (msg, remote) {
    if (this.isRefused(remote)) return { ok: false, error: 'blocked' }
    if (msg?.type === 'deliver') {
      const resolve = this.pending.get(`${msg.id}|${remote}`)
      if (!resolve) return { ok: false, error: 'unknown_job' }
      resolve(msg)
      return { ok: true }
    }
    if (msg?.type === 'fetch') {
      const entry = this.results.get(msg.id)
      if (!entry || entry.asker !== remote) return { id: msg.id, error: 'unknown_job' }
      if (entry.status !== 'done') return { id: msg.id, status: 'pending', tokens: entry.tokens ?? 0 }
      entry.delivered = true
      return entry.response
    }
    if (msg?.type === 'receipt') return this.#onReceipt(msg, remote)
    return { ok: false, error: 'bad_request' }
  }

  /** The asker hands us its signed receipt for a job we served. */
  async #onReceipt (msg, remote) {
    const r = msg.receipt
    if (!wellFormed(r) || r.asker !== remote || r.responder !== this.peerId) return { ok: false, error: 'bad_receipt' }
    const served = this.ledger.servedIndex.get(r.jobId)
    if (!served || served.to !== remote || served.promptHash !== r.promptHash || served.textHash !== r.answerHash) return { ok: false, error: 'unknown_job' }
    if (!await verifyReceipt(r)) return { ok: false, error: 'bad_signature' }
    // Vouchers: receipts the asker itself earned from other peers. They raise its weight.
    const vouchers = new Set()
    let oldest = r.ts
    for (const v of (Array.isArray(msg.standing) ? msg.standing : []).slice(0, 5)) {
      if (!wellFormed(v) || v.responder !== remote || v.asker === remote || v.asker === this.peerId || vouchers.has(v.asker) || v.ts > Date.now()) continue
      if (!await verifyReceipt(v)) continue
      this.receipts.addSeen(v)
      vouchers.add(v.asker)
      oldest = Math.min(oldest, v.ts)
    }
    this.receipts.addHeld(r, { group: served.group, local: served.local || r.local, vouchers: vouchers.size, oldestVoucherTs: oldest, servedTokens: served.tokens, servedMs: served.ms })
    this.#reviewSoon()
    return { ok: true }
  }

  /**
   * One chat completion on the local model, streamed so that progress can be seen: every token resets
   * the stall timer (limits.stallMs; limits.firstTokenMs while the prompt is being read) and the whole
   * job is capped at limits.overallMs. Stopping closes the request, which makes llama-server stop
   * generating. A server that answers without streaming is read as one JSON reply. Text in, text out.
   */
  async #complete (prompt, maxTokens, limits, onProgress = () => {}) {
    const controller = new AbortController()
    let why = null
    const stop = (reason) => { why ??= reason; controller.abort() }
    const overall = setTimeout(() => stop('timeout'), Math.max(1, limits.overallMs))
    let idle = setTimeout(() => stop('stalled'), Math.max(1, limits.firstTokenMs))
    let tokens = 0
    const progress = () => {
      onProgress(++tokens)
      clearTimeout(idle)
      idle = setTimeout(() => stop('stalled'), Math.max(1, limits.stallMs))
    }
    let text = ''
    let model = null
    let usage = null
    try {
      const res = await fetch(`${this.cfg.modelBaseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: this.cfg.modelName,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.7,
          max_tokens: maxTokens,
          stream: true,
          stream_options: { include_usage: true },
          chat_template_kwargs: { enable_thinking: false }
        })
      })
      if (!res.ok) throw new Error(`model server answered ${res.status}`)
      if (!(res.headers.get('content-type') || '').includes('text/event-stream')) {
        const json = await res.json()
        text = json?.choices?.[0]?.message?.content
        if (typeof text !== 'string') throw new Error('model server returned no text')
        model = json.model
        usage = json.usage
      } else {
        const decoder = new TextDecoder()
        let buf = ''
        for await (const chunk of res.body) {
          buf += decoder.decode(chunk, { stream: true })
          let i
          while ((i = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, i).trim()
            buf = buf.slice(i + 1)
            if (!line.startsWith('data:')) continue
            const data = line.slice(5).trim()
            if (data === '' || data === '[DONE]') continue
            let event
            try { event = JSON.parse(data) } catch { continue }
            if (typeof event?.model === 'string') model = event.model
            if (event?.usage) usage = event.usage
            const delta = event?.choices?.[0]?.delta
            const piece = typeof delta?.content === 'string' ? delta.content : ''
            if (piece) text += piece
            if (piece || (typeof delta?.reasoning_content === 'string' && delta.reasoning_content)) progress()
          }
          if (text.length > MAX_ANSWER_CHARS * 2) break // more than can be sent back: stop reading
        }
      }
    } catch (err) {
      if (why === 'stalled') throw Object.assign(new Error(`no new token for ${Math.round((tokens ? limits.stallMs : limits.firstTokenMs) / 1000)} s (hive.jobStallSeconds)`), { code: 'stalled' })
      if (why === 'timeout') throw Object.assign(new Error(`over this job's ${Math.round(limits.overallMs / 1000)} s limit (scaled by its length, at most hive.jobMaxSeconds)`), { code: 'timeout' })
      throw err
    } finally {
      clearTimeout(overall)
      clearTimeout(idle)
      if (!controller.signal.aborted) controller.abort() // a stream left early is closed, not leaked
    }
    text = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim().slice(0, MAX_ANSWER_CHARS)
    if (text === '') throw new Error('model server returned empty text')
    model = typeof model === 'string' && model ? model.slice(0, 100) : this.cfg.modelName
    return { text, model, tokens: boundTokens(usage?.completion_tokens, text, maxTokens) }
  }

  // ---- asking --------------------------------------------------------------

  ask ({ prompt, peers, maxTokens, timeoutSec, scrub: wantScrub, to }) {
    if (!this.cfg.hive.enabled || !this.node) throw new HiveError('disabled', 409)
    if (typeof prompt !== 'string' || prompt.trim() === '') throw new HiveError('prompt_required')
    if (prompt.length > MAX_PROMPT_CHARS) throw new HiveError('prompt_too_large', 413)
    // Personal data is replaced before anything leaves this machine.
    const cleaned = this.cfg.hive.scrub && wantScrub !== false ? scrub(prompt) : { text: prompt, redactions: [] }
    const want = clampInt(peers, 3, 1, MAX_FANOUT)
    const tokens = clampInt(maxTokens, DEFAULT_MAX_TOKENS, 1, MAX_TOKENS_CAP)
    // Without an explicit timeoutSec the ask waits as long as a slow peer may take for this prompt and
    // answer length (src/limits.mjs), plus a margin for sending the job and getting the answer back.
    const limits = jobLimits({ promptChars: cleaned.text.length, maxTokens: tokens, cfg: this.cfg.hive })
    const waitSec = clampInt(timeoutSec, Math.min(MAX_ASK_TIMEOUT_SEC, Math.ceil(limits.overallMs / 1000) + ASK_MARGIN_SECONDS), 1, MAX_ASK_TIMEOUT_SEC)
    const deadline = Date.now() + waitSec * 1000
    const job = { id: randomUUID(), status: 'pending', createdAt: Date.now(), deadline, asked: 0, answers: [], refused: [], error: undefined, sentPrompt: cleaned.text, redactions: cleaned.redactions }
    if (this.jobs.size >= MAX_JOBS_KEPT) this.jobs.delete(this.jobs.keys().next().value)
    this.jobs.set(job.id, job)
    const only = Array.isArray(to) && to.length > 0 ? new Set(to.filter((x) => typeof x === 'string')) : null
    this.#runAsk(job, cleaned.text, want, tokens, deadline, only, limits).catch((err) => {
      job.status = 'failed'
      job.error = 'internal_error'
      this.log(`ask ${job.id} crashed: ${err.message}`)
    })
    return { id: job.id, redactions: cleaned.redactions, deadline }
  }

  getJob (id) {
    const job = this.jobs.get(id)
    if (!job) return null
    const out = { id: job.id, status: job.status, asked: job.asked, answers: job.answers, refused: job.refused, createdAt: job.createdAt, deadline: job.deadline, sentPrompt: job.sentPrompt, redactions: job.redactions }
    if (job.error) out.error = job.error
    return out
  }

  /** The app reports whether a peer's answer passed its own local check. */
  verdict (id, { peer, accepted, reason }) {
    const job = this.jobs.get(id)
    if (!job) throw new HiveError('not_found', 404)
    if (typeof accepted !== 'boolean') throw new HiveError('accepted_must_be_boolean')
    const answer = job.answers.find((a) => a.peer === peer)
    if (!answer) throw new HiveError('no_such_answer', 404)
    if (answer.verdict) throw new HiveError('verdict_already_given', 409)
    answer.verdict = { accepted, reason: typeof reason === 'string' ? reason.slice(0, 200) : '', ts: Date.now() }
    answer.unverified = !accepted
    this.reputation.record(peer, accepted ? 'accepted' : 'rejected')
    this.ledger.append({ type: 'verdict', id, peer, accepted, reason: answer.verdict.reason, textHash: sha256Hex(answer.text) })
    return { ok: true, peer, accepted, score: this.reputation.score(peer) }
  }

  /** Connected peers that can answer, best first. */
  async #candidates (only = null) {
    const node = this.node
    if (!node) return []
    const now = Date.now()
    const scored = []
    for (const peerId of node.getPeers()) {
      const id = peerId.toString()
      if (this.isRefused(id) || (only && !only.has(id))) continue
      let protocols = []
      try {
        protocols = (await node.peerStore.get(peerId)).protocols
      } catch {}
      // Known not to speak the ask protocol (for example a bootstrap node): skip.
      if (protocols.length > 0 && !protocols.includes(ASK_PROTOCOL)) continue
      const info = this.peers.get(id)
      // Reputation first, then a direct or punched path, then low latency, then history.
      let score = this.reputation.score(id) * 100
      score += Math.min(this.ledger.servedByPeer.get(id) ?? 0, 20)
      if (this.pathOf(id) === 'relay') score -= 30
      score -= Math.min(info?.rttMs ?? 200, 2000) / 20
      if (protocols.length === 0) score -= 1000 // not identified yet
      if (info && now - info.refusedAt < REFUSAL_MEMORY_MS) score -= 10_000
      scored.push({ peerId, score, tie: Math.random() })
    }
    scored.sort((a, b) => b.score - a.score || a.tie - b.tie)
    return scored.map((s) => s.peerId)
  }

  async #runAsk (job, prompt, want, maxTokens, deadline, only, limits) {
    const candidates = await this.#candidates(only)
    let next = 0
    let valid = 0
    // `want` peers are asked at the same time. A refusal comes back at once (the
    // ack), so the worker moves to the next candidate without waiting for anyone.
    const worker = async () => {
      while (valid < want && next < candidates.length && Date.now() < deadline) {
        const peerId = candidates[next++]
        job.asked++
        const answer = await this.#askOne(job.id, prompt, peerId, maxTokens, deadline, (error) => job.refused.push({ peer: peerId.toString(), error }), undefined, limits)
        if (answer) {
          job.answers.push(answer)
          if (answer.valid) { valid++; return }
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(want, candidates.length) }, worker))

    if (job.answers.some((a) => a.valid)) {
      job.status = 'done'
    } else {
      job.status = 'failed'
      if (candidates.length === 0) job.error = 'no_peers'
      else if (job.answers.length > 0) job.error = 'no_valid_answers'
      else if (Date.now() >= deadline) job.error = 'timeout'
      // Every peer that was asked ran out of time (no progress, or over its limit): say so.
      else if (job.refused.length > 0 && job.refused.every((r) => r.error === 'timeout' || r.error === 'stalled')) job.error = 'timeout'
      else job.error = 'no_answers'
    }
    await this.ledger.append({
      type: 'asked',
      id: job.id,
      promptHash: sha256Hex(prompt),
      answers: job.answers.map((a) => ({ peer: a.peer, valid: a.valid, ms: a.ms, textHash: sha256Hex(a.text) }))
    })
    this.#maybeSpotCheck(job).catch(() => {})
  }

  /**
   * Wait for the answer of a job we submitted: pushed by the responder, or fetched by polling.
   * The responder stops a job itself when it makes no progress (and says so at once), so the asker's
   * own check is a backstop for a responder that vanished or hung: a poll reports the tokens written so
   * far, and no new token (or no reply at all) for the stall limit plus a grace period gives up with
   * 'stalled'. Responders older than this report no tokens; for them, answering a poll counts as progress.
   */
  async #awaitResult (id, peerId, deadline, limits = jobLimits({ cfg: this.cfg.hive })) {
    const key = `${id}|${peerId.toString()}`
    let done = false
    const pushed = new Promise((resolve) => this.pending.set(key, resolve))
    const polled = (async () => {
      let wait = 1500
      let lastTokens = 0
      let lastProgress = Date.now()
      const graceMs = Math.min(ASK_MARGIN_SECONDS * 1000, limits.stallMs) // 20 s with the default limits
      while (!done && Date.now() < deadline) {
        await sleep(Math.min(wait, Math.max(1, deadline - Date.now())))
        if (done) return null
        const node = this.node
        if (node) {
          try {
            const r = await fetchResult(node, peerId, id, AbortSignal.timeout(8000))
            if (r && r.status !== 'pending') return r
            if (r?.status === 'pending') {
              const n = Number(r.tokens)
              if (!Number.isFinite(r.tokens) || n > lastTokens) lastProgress = Date.now()
              if (Number.isFinite(n)) lastTokens = Math.max(lastTokens, n)
            }
          } catch {}
        }
        const allowed = (lastTokens > 0 ? limits.stallMs : limits.firstTokenMs) + graceMs
        if (Date.now() - lastProgress > allowed) return { id, error: 'stalled' }
        wait = Math.min(wait * 1.5, 5000)
      }
      return { id, error: 'timeout' }
    })()
    try {
      return await Promise.race([pushed, polled])
    } finally {
      done = true
      this.pending.delete(key)
    }
  }

  /**
   * Ask one peer. Returns the answer object ({peer, text, ms, valid, ...}) or null
   * when the peer refused or failed (reported through `refuse`).
   */
  async #askOne (id, prompt, peerId, maxTokens, deadline, refuse, earns = () => true, limits = jobLimits({ promptChars: prompt.length, maxTokens, cfg: this.cfg.hive })) {
    const peer = peerId.toString()
    const info = this.#touch(peer)
    const started = Date.now()
    const fail = (error, event) => {
      info.refusedAt = Date.now()
      if (event) this.reputation.record(peer, event)
      refuse(error)
      return null
    }
    let ack
    // A connection can vanish between choosing the peer and opening the stream
    // (a relayed link being replaced, a hole punch in progress): try three times.
    for (let attempt = 0; ack === undefined; attempt++) {
      try {
        const signal = AbortSignal.timeout(Math.max(1, Math.min(15_000, deadline - Date.now())))
        // The node name is deliberately not sent: a job carries the peer id only.
        ack = await askPeer(this.node, peerId, { id, prompt, maxTokens, deadline, from: this.peerId, version: this.version }, signal)
      } catch (err) {
        if (attempt >= 2 || Date.now() + 2000 >= deadline || !this.node) {
          this.log(`could not submit a job to ${peer}: ${String(err.message).split('\n')[0]}`)
          return fail(Date.now() >= deadline ? 'timeout' : 'unreachable')
        }
        await sleep(300 * (attempt + 1))
        await this.connectTo(peer, [], { viaRelays: true }).catch(() => {})
      }
    }
    if (typeof ack?.error === 'string') return fail(ack.error.slice(0, 40))
    if (ack?.accepted !== true || ack.id !== id) return fail('bad_response', 'bad_response')

    const res = await this.#awaitResult(id, peerId, deadline, limits)
    if (typeof res?.error === 'string') {
      if (res.error === 'stalled' || res.error === 'timeout') this.log(`peer ${peer} did not finish job ${id} in time (${res.error}); the answer goes on without it`)
      return fail(res.error.slice(0, 40))
    }
    if (res?.id !== id || typeof res.text !== 'string' || res.text.trim() === '' || res.text.length > MAX_ANSWER_CHARS) return fail('bad_response', 'bad_response')
    const ms = Date.now() - started
    // The signature must verify against the peer we dialed, whatever the reply claims.
    const valid = res.peer === peer && await verifyAnswer(peer, id, prompt, res.text, res.sig)
    const promptHash = sha256Hex(prompt)
    const answerHash = sha256Hex(res.text)
    const tokens = boundTokens(res.tokens, res.text, maxTokens)
    this.reputation.record(peer, valid ? 'valid' : 'invalid')
    this.reputation.noteAnswer(peer, promptHash, answerHash)
    if (valid && earns(res.text)) {
      // A receipt is issued only for a work statement that the answer can account for:
      // no more tokens than the text holds, no more time than the whole exchange took.
      const work = { jobId: id, asker: this.peerId, responder: peer, promptHash, answerHash, tokens: res.tokens, ms: res.ms }
      const plausible = Number.isFinite(res.tokens) && res.tokens > 0 && res.tokens <= tokens && Number.isFinite(res.ms) && res.ms > 0 && res.ms <= ms + 50
      if (plausible && typeof res.workSig === 'string' && await verifyWork(work, res.workSig)) {
        this.#issueReceipt({ ...work, peerId, responderSig: res.workSig, local: this.#isLocal(peer) }).catch(() => {})
      } else {
        this.reputation.record(peer, 'overclaim')
      }
    }
    return {
      peer,
      text: res.text,
      ms,
      valid,
      model: typeof res.model === 'string' ? res.model.slice(0, 100) : undefined,
      tokens,
      path: this.pathOf(peer),
      // An answer is another machine's opinion until the local node checks it.
      unverified: true,
      verdict: null,
      usableForTraining: false
    }
  }

  /** Sign a receipt for work we received and hand it to the responder (three tries). */
  async #issueReceipt ({ peerId, ...fields }) {
    const peer = fields.responder
    const receipt = await makeReceipt(this.privateKey, { ...fields, ts: Date.now() })
    await this.receipts.addIssued(receipt)
    const standing = this.receipts.vouchersFor(peer)
    for (let i = 0; i < 3; i++) {
      const node = this.node
      if (!node) return
      try {
        const res = await request(node, peerId, RESULT_PROTOCOL, { type: 'receipt', receipt, standing }, AbortSignal.timeout(10_000), 4096)
        if (res?.ok || res?.error) return
      } catch {}
      await sleep(2000 * (i + 1))
    }
  }

  /**
   * Spot check: a job whose answer can be checked by string comparison, sent to
   * one of the peers that just answered. It looks like any other job on the wire.
   */
  async #maybeSpotCheck (job) {
    const rate = this.cfg.hive.spotCheckRate
    const answered = job.answers.filter((a) => a.valid).map((a) => a.peer)
    if (answered.length === 0 || Math.random() >= rate) return
    // The peer checked least so far.
    answered.sort((a, b) => (this.peers.get(a)?.spotChecks ?? 0) - (this.peers.get(b)?.spotChecks ?? 0) || Math.random() - 0.5)
    await this.spotCheck(answered[0])
  }

  async spotCheck (peer) {
    if (!this.node || !this.isConnected(peer)) return null
    const info = this.#touch(peer)
    info.spotChecks++
    const code = `OC-${randomBytes(4).toString('hex')}-${randomBytes(4).toString('hex')}`
    const prompt = `Repeat this code exactly and write nothing else: ${code}`
    const id = randomUUID()
    let error = null
    const limits = jobLimits({ promptChars: prompt.length, maxTokens: 32, cfg: this.cfg.hive })
    const deadline = Date.now() + limits.overallMs + ASK_MARGIN_SECONDS * 1000
    const answer = await this.#askOne(id, prompt, peerIdFromString(peer), 32, deadline, (e) => { error = e }, (text) => text.includes(code), limits)
    // Busy, rate limited or offline is not a failed check. A wrong answer is.
    if (!answer && !['bad_response'].includes(error)) return { peer, checked: false, error }
    const passed = Boolean(answer?.valid && answer.text.includes(code))
    this.reputation.record(peer, passed ? 'spot_pass' : 'spot_fail')
    this.ledger.append({ type: 'spot_check', id, peer, passed })
    return { peer, checked: true, passed }
  }

  // ---- reporting -----------------------------------------------------------

  status () {
    const connected = this.#connectedIds()
    const h = this.cfg.hive
    const credits = this.receipts.summary()
    const update = this.updateInfo()
    return {
      enabled: h.enabled,
      lend: h.lend,
      peerId: this.peerId,
      // Connected peers that can answer questions (bootstrap/relay nodes are not counted).
      peers: connected.filter((id) => this.peers.get(id)?.hive === true).length,
      listenAddrs: this.node ? this.node.getMultiaddrs().map(String) : [],
      jobsAsked: this.ledger.jobsAsked,
      jobsServed: this.ledger.jobsServed,
      credits: credits.credits,
      version: this.version,
      connections: connected.length,
      busy: this.#busyReason() != null,
      name: h.name,
      path: this.#ownPath(),
      reachable: this.reachable(),
      // From the origin server: the public IP we connect from, and whether our port answered there.
      publicIp: this.reach.ip,
      publicPortReachable: this.reach.checkedAt ? this.reach.ok : null,
      servingRelay: this.servingRelay,
      creditsEarned: credits.earned,
      creditsSpent: credits.spent,
      updateAvailable: update.updateAvailable,
      upgradeRequired: update.upgradeRequired,
      plan: this.cfg.plan,
      ledgerBackend: this.ledgerAdapter.name
    }
  }

  planInfo () {
    return { plan: this.cfg.plan, effective: 'free', features: features(this.cfg.plan) }
  }

  async listPeers () {
    const connected = new Set(this.#connectedIds())
    const now = Date.now()
    const out = []
    for (const [id, info] of this.peers) {
      const isConnected = connected.has(id)
      let addrs = info.addrs
      if (isConnected && addrs.length === 0 && this.node) {
        addrs = await knownAddrs(this.node, this.node.getPeers().find((p) => p.toString() === id))
      }
      const p = isConnected ? this.pathOf(id) : null
      out.push({
        peerId: id,
        addrs,
        lastSeen: isConnected ? now : info.lastSeen,
        served: this.ledger.servedByPeer.get(id) ?? 0,
        connected: isConnected,
        hive: info.hive === true,
        relayed: p === 'relay', // connected only through a relay
        path: p, // "direct" | "punched" | "relay" | null when not connected
        rttMs: info.rttMs,
        mdns: this.mdnsPeers.has(id), // found on the local network (its jobs count as local)
        score: this.reputation.score(id)
      })
    }
    out.sort((a, b) => Number(b.connected) - Number(a.connected) || b.lastSeen - a.lastSeen)
    return out
  }
}
