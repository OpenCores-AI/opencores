// Maintainer-signed documents: the network-wide blocklist and the release
// manifest. A daemon keeps the newest validly signed one of each kind, serves it
// to any peer that asks (/opencores/signed/1.0.0), and so passes it on without
// the bootstrap server. Unsigned, badly signed or older documents are ignored.
//
//   blocklist: { kind:'blocklist', v:1, ts, peers:[peer ids], sig }
//   release:   { kind:'release', version, minVersion, notes, repo, tag, commit, ts, sig }
//   revocations: { kind:'revocations', v:1, ts, adapters:[sha256 of adapter files], trainers:[peer ids], sig }
//              shared learning: adapters nobody may use any more (learnshare.mjs, learn/share.py)
// sig = base64 Ed25519 over sha256(canonical JSON without sig), by the maintainer key.
import fs from 'node:fs'
import path from 'node:path'
import { maintainerPublicKey } from './constants.mjs'
import { verifyObjectByKey } from './identity.mjs'

export const KINDS = Object.freeze(['blocklist', 'release', 'revocations'])
export const MAX_SIGNED_BYTES = 512 * 1024

/** Compare dotted versions ("1.10.0" > "1.9.3"). Non-numeric parts count as 0. */
export function compareVersions (a, b) {
  const pa = String(a).replace(/^v/, '').split(/[.+-]/).map((x) => parseInt(x, 10) || 0)
  const pb = String(b).replace(/^v/, '').split(/[.+-]/).map((x) => parseInt(x, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length, 3); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d > 0 ? 1 : -1
  }
  return 0
}

function shapeOk (doc) {
  if (doc === null || typeof doc !== 'object' || !KINDS.includes(doc.kind) || !Number.isFinite(doc.ts) || typeof doc.sig !== 'string') return false
  if (doc.ts > Date.now() + 24 * 3600_000) return false // dated in the future
  if (doc.kind === 'blocklist') return Array.isArray(doc.peers) && doc.peers.length <= 10_000 && doc.peers.every((p) => typeof p === 'string' && p.length <= 100)
  if (doc.kind === 'revocations') {
    return Array.isArray(doc.adapters) && doc.adapters.length <= 10_000 && doc.adapters.every((a) => typeof a === 'string' && /^[0-9a-f]{64}$/.test(a)) &&
      Array.isArray(doc.trainers) && doc.trainers.length <= 10_000 && doc.trainers.every((p) => typeof p === 'string' && p.length <= 100)
  }
  return ['version', 'minVersion', 'tag', 'commit'].every((k) => typeof doc[k] === 'string' && doc[k].length <= 200) &&
    /^\d+\.\d+\.\d+/.test(doc.version) && typeof (doc.notes ?? '') === 'string' && (doc.notes ?? '').length <= 4000 && typeof (doc.repo ?? '') === 'string'
}

export async function verifyDoc (doc, key = maintainerPublicKey()) {
  return shapeOk(doc) && await verifyObjectByKey(key, doc)
}

export class SignedDocs {
  constructor (file, log = () => {}) {
    this.file = file
    this.log = log
    this.docs = {} // kind -> doc
    this.banned = new Set()
    this.onChange = () => {}
  }

  /** Load what was stored, re-verifying it against the current maintainer key. */
  async load () {
    let stored = {}
    try { stored = JSON.parse(fs.readFileSync(this.file, 'utf8')) } catch {}
    for (const kind of KINDS) {
      if (stored[kind] && stored[kind].kind === kind && await verifyDoc(stored[kind])) this.#set(stored[kind])
    }
  }

  #set (doc) {
    this.docs[doc.kind] = doc
    if (doc.kind === 'blocklist') this.banned = new Set(doc.peers)
  }

  get (kind) {
    return this.docs[kind] ?? null
  }

  isBanned (peerId) {
    return this.banned.has(peerId)
  }

  /** Take a document from anywhere. Returns true only if it is valid and newer than what we hold. */
  async offer (doc, from = 'unknown') {
    if (!shapeOk(doc)) return false
    const current = this.docs[doc.kind]
    if (current && doc.ts <= current.ts) return false
    if (!await verifyDoc(doc)) {
      this.log(`ignored a ${doc.kind} document from ${from}: signature does not verify against the maintainer key`)
      return false
    }
    this.#set(doc)
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 })
      const tmp = `${this.file}.${process.pid}.tmp`
      fs.writeFileSync(tmp, JSON.stringify(this.docs), { mode: 0o600 })
      fs.renameSync(tmp, this.file)
    } catch (err) {
      this.log(`could not store signed documents: ${err.message}`)
    }
    this.log(`accepted ${doc.kind} document dated ${new Date(doc.ts).toISOString()} from ${from}`)
    this.onChange(doc)
    return true
  }
}
