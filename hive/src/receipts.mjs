// Signed receipts and the credit rules.
//
// A receipt is the asker's signed statement "this peer answered my job":
//   { jobId, asker, responder, promptHash, answerHash, tokens, ms, ts, local, responderSig, sig }
// It carries BOTH signatures, so anyone can check it without trusting either side:
//   responderSig  the responder's signature over its work statement
//                 { jobId, asker, responder, promptHash, answerHash, tokens, ms }
//   sig           the asker's signature over the whole receipt (responderSig included)
// Both are base64 Ed25519 over sha256(canonical JSON), keys taken from the peer ids.
// `local` is true when the asker saw the responder on its own network.
// Only hashes: no prompt text, no answer text.
//
// receipts.jsonl holds one JSON object per line:
//   { role: 'issued', receipt }                      a receipt this node signed (it asked)
//   { role: 'held', receipt, meta }                  a receipt this node received (it served)
//   { role: 'seen', receipt }                        a receipt between other peers, shown to us as a voucher
// meta is what this node knew when it served: { group, local, vouchers, oldestVoucherTs, servedTokens, servedMs }
//
// Credits = score of held receipts (rules below) - number of receipts issued.
// scoreHeld() is a pure function so an auditor can run the same rules on an export.
import fs from 'node:fs'
import path from 'node:path'
import { signObject, verifyObjectByPeer } from './identity.mjs'

export const RULES = Object.freeze({
  settleMs: 24 * 3600_000, // a receipt counts only after this long; until then it is "pending"
  pairCapPerDay: 20, // credits accepted from one counterpart per UTC day
  groupCapPerDay: 5, // credits per day from counterparts that share a /24 with each other
  minTokens: 4, // a receipt for less generated text earns nothing
  maxTokensPerSec: 400, // faster than this is not a model running on a home machine
  baseWeight: 0.25, // weight of a receipt from a counterpart nobody vouches for
  perVoucher: 0.15, // extra weight per distinct peer that has paid that counterpart for work
  maxVouchers: 5,
  matureMs: 24 * 3600_000, // until the oldest voucher is this old, weight is capped at youngCap
  youngCap: 0.5
})

const RECEIPT_FIELDS = ['jobId', 'asker', 'responder', 'promptHash', 'answerHash', 'tokens', 'ms', 'ts', 'local', 'responderSig']
const WORK_FIELDS = ['jobId', 'asker', 'responder', 'promptHash', 'answerHash', 'tokens', 'ms']

export function wellFormed (r) {
  return r !== null && typeof r === 'object' &&
    ['jobId', 'asker', 'responder', 'promptHash', 'answerHash', 'responderSig', 'sig'].every((k) => typeof r[k] === 'string' && r[k].length > 0 && r[k].length <= 200) &&
    ['tokens', 'ms', 'ts'].every((k) => Number.isFinite(r[k]) && r[k] >= 0) && typeof r.local === 'boolean'
}

/** The responder's signed statement of the work it did for a job. Returns the signature. */
export async function signWork (privateKey, fields) {
  const w = {}
  for (const k of WORK_FIELDS) w[k] = fields[k]
  return (await signObject(privateKey, w)).sig
}

export async function verifyWork (fields, sig) {
  const w = { sig }
  for (const k of WORK_FIELDS) w[k] = fields[k]
  return verifyObjectByPeer(fields.responder, w)
}

export async function makeReceipt (privateKey, fields) {
  const r = {}
  for (const k of RECEIPT_FIELDS) r[k] = fields[k]
  return signObject(privateKey, r)
}

export async function verifyReceipt (r) {
  if (!wellFormed(r)) return false
  const clean = { sig: r.sig }
  for (const k of RECEIPT_FIELDS) clean[k] = r[k]
  return await verifyObjectByPeer(r.asker, clean) && await verifyWork(r, r.responderSig)
}

/** The /24 of an IPv4 multiaddr, "lan" for private/loopback, "unknown" when not visible (relayed). */
export function ipGroup (remoteAddr) {
  const s = String(remoteAddr)
  if (s.includes('/p2p-circuit')) return 'unknown'
  const m = /^\/ip4\/(\d+)\.(\d+)\.(\d+)\.\d+\//.exec(s)
  if (!m) return 'unknown'
  const [a, b] = [Number(m[1]), Number(m[2])]
  if (a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254)) return 'lan'
  return `${m[1]}.${m[2]}.${m[3]}`
}

const day = (ts) => new Date(ts).toISOString().slice(0, 10)

/**
 * Apply the credit rules to the receipts a node holds.
 *   ctx.now        evaluation time
 *   ctx.zero       Set of peer ids whose receipts count for nothing (collusion signals)
 *   ctx.banned     (peerId) => true for peers on a blocklist right now
 *   ctx.voids      Map(peerId -> [{ from, to }]) time windows voided by a past block
 * Returns { credits, pending, counted, rejected: {reason: n}, perPeer: Map(asker -> credits) }.
 * `credits` only includes receipts older than rules.settleMs; younger ones are `pending`.
 */
export function scoreHeld (held, me, rules = RULES, ctx = {}) {
  const now = ctx.now ?? Date.now()
  const rejected = {}
  const reject = (why) => { rejected[why] = (rejected[why] ?? 0) + 1 }
  const perPeer = new Map()
  const pairDay = new Map()
  const groupDay = new Map()
  // A /24 is "shared" when two or more distinct counterparts used it.
  const groupAskers = new Map()
  for (const h of held) {
    const g = h.meta?.group ?? 'unknown'
    if (!groupAskers.has(g)) groupAskers.set(g, new Set())
    groupAskers.get(g).add(h.receipt.asker)
  }
  const seen = new Set()
  let credits = 0
  let pending = 0
  let counted = 0
  for (const h of [...held].sort((a, b) => a.receipt.ts - b.receipt.ts)) {
    const r = h.receipt
    const meta = h.meta ?? {}
    if (r.responder !== me) { reject('not_ours'); continue }
    if (r.asker === me) { reject('self'); continue }
    if (seen.has(r.jobId + r.asker)) { reject('duplicate'); continue }
    seen.add(r.jobId + r.asker)
    // Same household, same LAN, same public address or /24: the work is welcome, it mints nothing.
    if (r.local === true || meta.local === true || meta.group === 'lan') { reject('local'); continue }
    if (ctx.banned?.(r.asker)) { reject('banned'); continue }
    if (ctx.zero?.has(r.asker)) { reject('collusion'); continue }
    if ((ctx.voids?.get(r.asker) ?? []).some((v) => r.ts >= v.from && r.ts <= v.to)) { reject('voided'); continue }
    // Work is what we measured when serving, never more than the receipt says.
    const tokens = Math.min(r.tokens, meta.servedTokens ?? r.tokens)
    const ms = Math.max(r.ms, meta.servedMs ?? r.ms)
    if (tokens < rules.minTokens) { reject('too_small'); continue }
    if (ms <= 0 || tokens / (ms / 1000) > rules.maxTokensPerSec) { reject('too_fast'); continue }
    let w = Math.min(1, rules.baseWeight + rules.perVoucher * Math.min(rules.maxVouchers, meta.vouchers ?? 0))
    const mature = (meta.vouchers ?? 0) > 0 && r.ts - (meta.oldestVoucherTs ?? r.ts) >= rules.matureMs
    if (!mature) w = Math.min(w, rules.youngCap)
    const pk = `${r.asker}|${day(r.ts)}`
    w = Math.min(w, Math.max(0, rules.pairCapPerDay - (pairDay.get(pk) ?? 0)))
    const g = meta.group ?? 'unknown'
    if (g !== 'unknown' && groupAskers.get(g).size > 1) {
      const gk = `${g}|${day(r.ts)}`
      w = Math.min(w, Math.max(0, rules.groupCapPerDay - (groupDay.get(gk) ?? 0)))
      groupDay.set(gk, (groupDay.get(gk) ?? 0) + w)
    }
    if (w <= 0) { reject('capped'); continue }
    pairDay.set(pk, (pairDay.get(pk) ?? 0) + w)
    counted++
    if (now - r.ts < rules.settleMs) { pending += w; continue }
    perPeer.set(r.asker, (perPeer.get(r.asker) ?? 0) + w)
    credits += w
  }
  return { credits, pending, counted, rejected, perPeer }
}

export class ReceiptStore {
  constructor (file, me) {
    this.file = file
    this.me = me
    this.issued = [] // receipts
    this.held = [] // { receipt, meta }
    this.heldKeys = new Set()
    this.seen = [] // receipts between other peers (vouchers shown to us)
    this.seenKeys = new Set()
    this.context = () => ({}) // set by the hive: { zero, banned, voids }
    this.rules = RULES
    this.queue = Promise.resolve()
    this.cache = null
  }

  load () {
    let text = ''
    try { text = fs.readFileSync(this.file, 'utf8') } catch (err) { if (err.code !== 'ENOENT') throw err }
    for (const line of text.split('\n')) {
      if (!line.trim()) continue
      try {
        const e = JSON.parse(line)
        if (!wellFormed(e.receipt)) continue
        if (e.role === 'issued') this.issued.push(e.receipt)
        else if (e.role === 'held') this.#addHeld(e)
        else if (e.role === 'seen') this.#addSeen(e.receipt)
      } catch {}
    }
  }

  #addHeld (e) {
    const key = `${e.receipt.jobId}|${e.receipt.asker}`
    if (this.heldKeys.has(key)) return false
    this.heldKeys.add(key)
    this.held.push({ receipt: e.receipt, meta: e.meta ?? {} })
    return true
  }

  #addSeen (receipt) {
    const key = `${receipt.jobId}|${receipt.asker}`
    if (this.seenKeys.has(key) || this.seen.length >= 5000) return false
    this.seenKeys.add(key)
    this.seen.push(receipt)
    return true
  }

  /** A verified receipt between two other peers, kept for collusion analysis only. */
  addSeen (receipt) {
    if (this.#addSeen(receipt)) this.#append({ role: 'seen', receipt })
  }

  /** Every receipt this node knows about: issued, held and seen. */
  all () {
    return [...this.issued, ...this.held.map((h) => h.receipt), ...this.seen]
  }

  /** Forget the cached summary (the context changed: a block, a ban, a collusion signal). */
  invalidate () {
    this.cache = null
  }

  #append (entry) {
    this.cache = null
    this.queue = this.queue.then(async () => {
      await fs.promises.mkdir(path.dirname(this.file), { recursive: true, mode: 0o700 })
      await fs.promises.appendFile(this.file, JSON.stringify(entry) + '\n', { mode: 0o600 })
    }).catch((err) => console.error(`${new Date().toISOString()} receipt write failed: ${err.message}`))
    return this.queue
  }

  addIssued (receipt) {
    this.issued.push(receipt)
    return this.#append({ role: 'issued', receipt })
  }

  /** Returns false for a receipt already held. */
  addHeld (receipt, meta) {
    if (!this.#addHeld({ receipt, meta })) return false
    this.#append({ role: 'held', receipt, meta })
    return true
  }

  /** Up to `max` held receipts from distinct askers, oldest first: proof that others paid us. */
  vouchersFor (excludePeer, max = RULES.maxVouchers) {
    const out = []
    const seen = new Set([excludePeer, this.me])
    for (const h of this.held) {
      if (seen.has(h.receipt.asker)) continue
      seen.add(h.receipt.asker)
      out.push(h.receipt)
      if (out.length >= max) break
    }
    return out
  }

  summary () {
    // Recomputed at most every 30 s (pending credits settle with time) or when something changed.
    if (!this.cache || Date.now() - this.cacheAt > 30_000) {
      const s = scoreHeld(this.held, this.me, this.rules, { now: Date.now(), ...this.context() })
      const earned = Math.round(s.credits * 100) / 100
      // Jobs on the local network cost nothing, as they earn nothing.
      const spent = this.issued.filter((r) => r.local !== true).length
      this.cacheAt = Date.now()
      this.cache = {
        credits: Math.max(0, Math.round((s.credits - spent) * 100) / 100),
        pending: Math.round(s.pending * 100) / 100,
        earned,
        spent,
        receiptsHeld: this.held.length,
        receiptsCounted: s.counted,
        receiptsIssued: this.issued.length,
        rejected: s.rejected
      }
    }
    return this.cache
  }

  /** Up to `max` receipts newer than `since`, oldest first: what is shared with the registry. */
  sample (since, max = 50) {
    return [...this.issued, ...this.held.map((h) => h.receipt)].filter((r) => r.ts > since).sort((a, b) => a.ts - b.ts).slice(0, max)
  }

  /** Everything since `since` (ms), for export and audit. */
  export (since = 0) {
    return [
      ...this.issued.filter((r) => r.ts >= since).map((receipt) => ({ role: 'issued', receipt })),
      ...this.held.filter((h) => h.receipt.ts >= since).map((h) => ({ role: 'held', receipt: h.receipt, meta: h.meta }))
    ].sort((a, b) => a.receipt.ts - b.receipt.ts)
  }

  flush () {
    return this.queue
  }
}
