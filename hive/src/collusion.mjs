// Collusion signals over a set of receipts. Pure functions, no imports, no I/O:
// the daemon runs them on the receipts it holds, issued and saw, and the
// maintainer's audit tool (opencores-bootstrap/bin/audit-receipts.mjs) runs the
// SAME FILE on receipts collected from many nodes. Keep the two copies identical
// (opencores-bootstrap/bin/lib/collusion.mjs; a test compares them).
//
// Input: receipts { jobId, asker, responder, promptHash, answerHash, tokens, ms, ts }.
// Only hashes, sizes and times are looked at. There is no prompt or answer text.

// Every threshold in one place. Defaults are conservative: a signal needs a
// clear pattern over several receipts, and the two "soft" signals (which honest
// friends can trigger) can never cause a block by themselves.
export const COLLUSION = Object.freeze({
  windowMs: 30 * 24 * 3600_000, // only receipts this recent are analysed

  // reciprocity: A and B mostly serve each other.
  minPairReceipts: 10, // receipts between the two before the pair is looked at
  reciprocityBalance: 0.25, // each direction is at least this share of the pair's receipts
  reciprocityShare: 0.8, // and the pair is at least this share of a peer's whole activity

  // closed_cluster: a small set of peers whose receipts stay inside the set.
  strongEdge: 3, // receipts between two peers for them to count as linked
  maxClusterSize: 6, // sets larger than this are not "small"
  minClusterReceipts: 20, // receipts inside the set before it is looked at
  clusterInternalShare: 0.9, // share of the members' receipts that stay inside

  // regular_timing / burst: per asker->responder pair.
  minTimingSamples: 8,
  regularCv: 0.05, // std/mean of the gaps below this = machine-regular
  burstCount: 8, // this many receipts for one pair ...
  burstWindowMs: 60_000, // ... inside this window (the default rate limit allows 6)

  // duplicate_prompts / canned_answers / identical_fingerprint.
  dupPromptMin: 5, // the same prompt hash this many times for one pair
  cannedMin: 3, // one answer hash for this many different prompts
  fingerprintMin: 8, // receipts of a pair before fingerprints are compared
  fingerprintShare: 0.8, // share with the same (tokens, time bucket)
  fingerprintMsBucket: 50,

  // too_fast: more tokens than the time allows.
  maxTokensPerSec: 400,
  tooFastMin: 3,

  // How much each signal takes from a trust of 1.0.
  weights: Object.freeze({
    reciprocity: 0.15,
    closed_cluster: 0.2,
    identical_fingerprint: 0.2,
    regular_timing: 0.3,
    burst: 0.3,
    duplicate_prompts: 0.3,
    canned_answers: 0.3,
    too_fast: 0.4
  }),
  soft: Object.freeze(['reciprocity', 'closed_cluster']), // zero the receipts involved, never block alone
  softCap: 0.35, // the most the soft signals together can take
  blockBelow: 0.5, // trust under this: receipts stop counting and the peer is blocked
  blockHours: 24 // first block; doubles on each repeat offence
})

const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`)

/**
 * Returns {
 *   peers: Map(peerId -> { trust, signals: [{ signal, weight, soft, with: [peerIds], evidence }] }),
 *   zeroPairs: Set("A|B")   pairs whose mutual receipts should be worth nothing,
 *   stats: { receipts, peers }
 * }
 * Only peers with at least one signal appear in `peers`.
 */
export function analyze (input, cfg = COLLUSION, now = Date.now()) {
  const seen = new Set()
  const receipts = []
  for (const r of input) {
    if (r == null || typeof r.asker !== 'string' || typeof r.responder !== 'string' || r.asker === r.responder) continue
    if (!Number.isFinite(r.ts) || now - r.ts > cfg.windowMs) continue
    const k = `${r.jobId}|${r.asker}|${r.responder}`
    if (seen.has(k)) continue
    seen.add(k)
    receipts.push(r)
  }
  receipts.sort((a, b) => a.ts - b.ts)

  const total = new Map() // peer -> receipts it is part of
  const directed = new Map() // "asker>responder" -> receipts
  const pairs = new Map() // undirected key -> count
  for (const r of receipts) {
    total.set(r.asker, (total.get(r.asker) ?? 0) + 1)
    total.set(r.responder, (total.get(r.responder) ?? 0) + 1)
    const d = `${r.asker}>${r.responder}`
    if (!directed.has(d)) directed.set(d, [])
    directed.get(d).push(r)
    const p = pairKey(r.asker, r.responder)
    pairs.set(p, (pairs.get(p) ?? 0) + 1)
  }

  const found = new Map() // peer -> Map(signal -> { with:Set, evidence:[] })
  const zeroPairs = new Set()
  const flag = (peer, signal, other, evidence) => {
    if (!found.has(peer)) found.set(peer, new Map())
    const m = found.get(peer)
    if (!m.has(signal)) m.set(signal, { with: new Set(), evidence: [] })
    const e = m.get(signal)
    if (other) e.with.add(other)
    if (e.evidence.length < 5) e.evidence.push(evidence)
  }

  // reciprocity
  for (const [p, n] of pairs) {
    if (n < cfg.minPairReceipts) continue
    const [a, b] = p.split('|')
    const ab = directed.get(`${a}>${b}`)?.length ?? 0
    const ba = directed.get(`${b}>${a}`)?.length ?? 0
    if (Math.min(ab, ba) / n < cfg.reciprocityBalance) continue
    for (const [x, y] of [[a, b], [b, a]]) {
      const share = n / total.get(x)
      if (share >= cfg.reciprocityShare) {
        flag(x, 'reciprocity', y, { with: y, receipts: n, each: [ab, ba], shareOfActivity: Math.round(share * 100) / 100 })
        zeroPairs.add(p)
      }
    }
  }

  // closed_cluster: connected components over strong links
  const adj = new Map()
  for (const [p, n] of pairs) {
    if (n < cfg.strongEdge) continue
    const [a, b] = p.split('|')
    if (!adj.has(a)) adj.set(a, new Set())
    if (!adj.has(b)) adj.set(b, new Set())
    adj.get(a).add(b)
    adj.get(b).add(a)
  }
  const visited = new Set()
  for (const start of adj.keys()) {
    if (visited.has(start)) continue
    const comp = new Set([start])
    const stack = [start]
    while (stack.length > 0) {
      for (const nb of adj.get(stack.pop())) {
        if (!comp.has(nb)) { comp.add(nb); stack.push(nb) }
      }
    }
    for (const x of comp) visited.add(x)
    if (comp.size < 3 || comp.size > cfg.maxClusterSize) continue
    let internal = 0
    let involving = 0
    for (const r of receipts) {
      const ina = comp.has(r.asker)
      const inb = comp.has(r.responder)
      if (ina || inb) involving++
      if (ina && inb) internal++
    }
    if (internal < cfg.minClusterReceipts || internal / involving < cfg.clusterInternalShare) continue
    const members = [...comp].sort()
    for (const x of members) flag(x, 'closed_cluster', null, { members, internal, involving, share: Math.round(internal / involving * 100) / 100 })
    for (const x of members) for (const y of members) if (x < y) { zeroPairs.add(pairKey(x, y)); found.get(x).get('closed_cluster').with.add(y); found.get(y).get('closed_cluster').with.add(x) }
  }

  // per asker->responder pair: timing, duplicates, fingerprints
  for (const [d, list] of directed) {
    const [asker, responder] = d.split('>')
    const both = (signal, evidence) => { flag(asker, signal, responder, evidence); flag(responder, signal, asker, evidence) }
    if (list.length >= cfg.minTimingSamples) {
      const gaps = []
      for (let i = 1; i < list.length; i++) gaps.push(list[i].ts - list[i - 1].ts)
      const mean = gaps.reduce((x, y) => x + y, 0) / gaps.length
      const sd = Math.sqrt(gaps.reduce((x, y) => x + (y - mean) ** 2, 0) / gaps.length)
      if (mean > 0 && sd / mean < cfg.regularCv) both('regular_timing', { asker, responder, receipts: list.length, meanGapMs: Math.round(mean), cv: Math.round(sd / mean * 1000) / 1000 })
    }
    for (let i = 0, j = 0; i < list.length; i++) {
      while (list[i].ts - list[j].ts > cfg.burstWindowMs) j++
      if (i - j + 1 >= cfg.burstCount) { both('burst', { asker, responder, receipts: i - j + 1, withinMs: list[i].ts - list[j].ts }); break }
    }
    const byPrompt = new Map()
    for (const r of list) byPrompt.set(r.promptHash, (byPrompt.get(r.promptHash) ?? 0) + 1)
    const top = Math.max(...byPrompt.values())
    if (top >= cfg.dupPromptMin) both('duplicate_prompts', { asker, responder, samePromptHash: top, of: list.length })
    if (list.length >= cfg.fingerprintMin) {
      const prints = new Map()
      for (const r of list) {
        const f = `${r.tokens}:${Math.round(r.ms / cfg.fingerprintMsBucket)}`
        prints.set(f, (prints.get(f) ?? 0) + 1)
      }
      const most = Math.max(...prints.values())
      if (most / list.length >= cfg.fingerprintShare) both('identical_fingerprint', { asker, responder, sameSizeAndTime: most, of: list.length })
    }
  }

  // per responder: canned answers and impossible speed
  const byResponder = new Map()
  for (const r of receipts) {
    if (!byResponder.has(r.responder)) byResponder.set(r.responder, [])
    byResponder.get(r.responder).push(r)
  }
  for (const [responder, list] of byResponder) {
    const prompts = new Map() // answerHash -> Set(promptHash)
    for (const r of list) {
      if (!prompts.has(r.answerHash)) prompts.set(r.answerHash, new Set())
      prompts.get(r.answerHash).add(r.promptHash)
    }
    const worst = Math.max(...[...prompts.values()].map((s) => s.size))
    if (worst >= cfg.cannedMin) flag(responder, 'canned_answers', null, { responder, oneAnswerForPrompts: worst })
    const fast = list.filter((r) => r.ms <= 0 || r.tokens / (r.ms / 1000) > cfg.maxTokensPerSec)
    if (fast.length >= cfg.tooFastMin) {
      flag(responder, 'too_fast', null, { responder, receipts: fast.length, of: list.length, example: { tokens: fast[0].tokens, ms: fast[0].ms } })
      // The asker signed a time it measured itself: it vouched for the impossible.
      for (const a of new Set(fast.map((r) => r.asker))) {
        if (fast.filter((r) => r.asker === a).length >= cfg.tooFastMin) flag(a, 'too_fast', responder, { asker: a, responder, receipts: fast.filter((r) => r.asker === a).length })
      }
    }
  }

  const peers = new Map()
  for (const [peer, m] of found) {
    let hard = 0
    let soft = 0
    const signals = []
    for (const [signal, e] of m) {
      const weight = cfg.weights[signal] ?? 0
      const isSoft = cfg.soft.includes(signal)
      if (isSoft) soft += weight
      else hard += weight
      signals.push({ signal, weight, soft: isSoft, with: [...e.with].sort(), evidence: e.evidence })
    }
    const trust = Math.max(0, Math.round((1 - hard - Math.min(soft, cfg.softCap)) * 100) / 100)
    peers.set(peer, { trust, signals })
  }
  return { peers, zeroPairs, stats: { receipts: receipts.length, peers: total.size } }
}

/** Peers whose trust is under the block threshold, worst first. */
export function offenders (result, cfg = COLLUSION) {
  return [...result.peers].filter(([, p]) => p.trust < cfg.blockBelow).sort((a, b) => a[1].trust - b[1].trust).map(([peerId, p]) => ({ peerId, ...p }))
}
