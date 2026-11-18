// Local reputation of peers and the local blocklist. Nothing here is shared.
//
// Each peer has a score in [0, 1] starting at 0.5. Events move it; when it
// falls to BLOCK_BELOW the peer is blocked for BLOCK_HOURS and then given a
// second chance at SECOND_CHANCE.
import fs from 'node:fs'
import path from 'node:path'

export const START_SCORE = 0.5
export const BLOCK_BELOW = 0.2
export const BLOCK_HOURS = 24
export const SECOND_CHANCE = 0.35

// How much each observation moves the score.
export const DELTAS = Object.freeze({
  valid: +0.02, // an answer with a valid signature
  invalid: -0.2, // a signature that does not verify (two of these and the peer is blocked)
  bad_response: -0.1, // malformed, empty or oversized answer
  canned: -0.15, // the same text for different prompts
  spot_pass: +0.05, // passed a checkable test job
  spot_fail: -0.2, // failed one
  accepted: +0.05, // the app's local check accepted the answer
  rejected: -0.1, // the app's local check rejected it
  overclaim: -0.1 // claimed more tokens or time than the answer can account for
})

export class Reputation {
  constructor (file, log = () => {}) {
    this.file = file
    this.log = log
    this.peers = new Map()
    this.timer = null
    this.onBlock = () => {}
    this.settleMs = 24 * 3600_000
  }

  load () {
    try {
      const data = JSON.parse(fs.readFileSync(this.file, 'utf8'))
      for (const [id, p] of Object.entries(data.peers ?? {})) this.peers.set(id, p)
    } catch {}
  }

  #get (id) {
    let p = this.peers.get(id)
    if (!p) {
      p = { score: START_SCORE, counts: {}, hashes: [], blockedUntil: 0, manual: false, reason: '', updated: Date.now(), offences: 0, voids: [] }
      this.peers.set(id, p)
    }
    return p
  }

  #save () {
    if (this.timer) return
    this.timer = setTimeout(() => { this.timer = null; this.flush() }, 300)
    this.timer.unref()
  }

  flush () {
    if (this.timer) { clearTimeout(this.timer); this.timer = null }
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 })
      const tmp = `${this.file}.${process.pid}.tmp`
      fs.writeFileSync(tmp, JSON.stringify({ v: 1, peers: Object.fromEntries(this.peers) }), { mode: 0o600 })
      fs.renameSync(tmp, this.file)
    } catch (err) {
      this.log(`reputation write failed: ${err.message}`)
    }
  }

  score (id) {
    return this.peers.get(id)?.score ?? START_SCORE
  }

  /** Record one observation about a peer. Blocks the peer when the score gets too low. */
  record (id, event) {
    const p = this.#get(id)
    p.counts[event] = (p.counts[event] ?? 0) + 1
    p.score = Math.min(1, Math.max(0, Math.round((p.score + (DELTAS[event] ?? 0)) * 1000) / 1000))
    p.updated = Date.now()
    if (p.score <= BLOCK_BELOW && !this.isBlocked(id)) {
      this.blockEscalating(id, `score fell to ${p.score} after ${event}`)
    }
    this.#save()
  }

  /** Detect canned answers: the same text for two different prompts. */
  noteAnswer (id, promptHash, answerHash) {
    const p = this.#get(id)
    const canned = p.hashes.some((h) => h.a === answerHash && h.p !== promptHash)
    p.hashes.push({ p: promptHash, a: answerHash })
    if (p.hashes.length > 10) p.hashes.shift()
    if (canned) this.record(id, 'canned')
    return canned
  }

  isBlocked (id) {
    const p = this.peers.get(id)
    if (!p || p.blockedUntil === 0) return false
    if (p.blockedUntil === -1 || p.blockedUntil > Date.now()) return true
    // Expired: second chance.
    p.blockedUntil = 0
    p.manual = false
    p.reason = ''
    p.score = Math.max(p.score, SECOND_CHANCE)
    this.#save()
    return false
  }

  /** Automatic block: 24 h the first time, doubling on every repeat offence. */
  blockEscalating (id, reason) {
    const p = this.#get(id)
    const hours = BLOCK_HOURS * 2 ** (p.offences ?? 0)
    p.offences = (p.offences ?? 0) + 1
    this.block(id, { hours, reason, manual: false })
    return hours
  }

  lastBlockAt (id) {
    return this.peers.get(id)?.lastBlockAt ?? 0
  }

  /** Time windows whose receipts are void, per peer: the settling period before each block. */
  voids () {
    const out = new Map()
    for (const [id, p] of this.peers) if (p.voids?.length > 0) out.set(id, p.voids)
    return out
  }

  /** hours = null blocks until unblocked by hand. */
  block (id, { hours = null, reason = 'blocked by user', manual = true } = {}) {
    const p = this.#get(id)
    // Credits that had not settled when the block was issued are void for good.
    p.lastBlockAt = Date.now()
    p.voids = [...(p.voids ?? []), { from: Date.now() - this.settleMs, to: Date.now() }].slice(-20)
    p.blockedUntil = hours == null ? -1 : Date.now() + hours * 3600_000
    p.manual = manual
    p.reason = String(reason).slice(0, 200)
    this.log(`blocked ${id} (${p.reason})`)
    this.#save()
    this.onBlock(id)
  }

  unblock (id) {
    const p = this.peers.get(id)
    if (!p || p.blockedUntil === 0) return false
    p.blockedUntil = 0
    p.manual = false
    p.reason = ''
    p.score = Math.max(p.score, SECOND_CHANCE)
    this.#save()
    return true
  }

  list () {
    return [...this.peers].map(([peerId, p]) => {
      const blocked = this.isBlocked(peerId)
      return {
        peerId,
        score: p.score,
        counts: p.counts,
        blocked,
        blockedUntil: blocked ? (p.blockedUntil === -1 ? null : p.blockedUntil) : undefined,
        manual: blocked ? p.manual : undefined,
        reason: blocked ? p.reason : undefined,
        offences: p.offences ?? 0,
        updated: p.updated
      }
    }).sort((a, b) => a.score - b.score)
  }
}
