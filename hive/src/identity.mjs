// Persistent Ed25519 identity and the answer signature scheme.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { generateKeyPair, privateKeyFromProtobuf, privateKeyToProtobuf, publicKeyFromRaw } from '@libp2p/crypto/keys'
import { peerIdFromString } from '@libp2p/peer-id'

/** Load the identity key, creating it (mode 600, directory 700) on first run. */
export async function loadOrCreateIdentity (file) {
  try {
    const key = privateKeyFromProtobuf(fs.readFileSync(file))
    if (key.type !== 'Ed25519') throw new Error(`identity key at ${file} is not Ed25519`)
    try { fs.chmodSync(file, 0o600) } catch {}
    return key
  } catch (err) {
    if (err.code !== 'ENOENT') throw err
  }
  const key = await generateKeyPair('Ed25519')
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
  // 'wx' so a concurrent first start cannot silently replace another key.
  fs.writeFileSync(file, privateKeyToProtobuf(key), { mode: 0o600, flag: 'wx' })
  return key
}

export function sha256Hex (text) {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

/** The bytes a responder signs: sha256("id|prompt|text"). */
export function answerDigest (id, prompt, text) {
  return createHash('sha256').update(`${id}|${prompt}|${text}`, 'utf8').digest()
}

export async function signAnswer (privateKey, id, prompt, text) {
  const sig = await privateKey.sign(answerDigest(id, prompt, text))
  return Buffer.from(sig).toString('base64')
}

/**
 * True only when `sig` is a valid signature of sha256(id|prompt|text) by the key
 * embedded in `peerIdStr`. Ed25519 peer ids carry their public key, so no key
 * exchange is needed. Anything malformed is simply "not valid".
 */
export async function verifyAnswer (peerIdStr, id, prompt, text, sig) {
  try {
    if (typeof sig !== 'string' || typeof text !== 'string') return false
    const publicKey = peerIdFromString(peerIdStr).publicKey
    if (publicKey == null || publicKey.type !== 'Ed25519') return false
    return await publicKey.verify(answerDigest(id, prompt, text), Buffer.from(sig, 'base64'))
  } catch {
    return false
  }
}

/** Sign an arbitrary ledger record (canonical = JSON of the record without `sig`). */
export async function signRecord (privateKey, record) {
  const digest = createHash('sha256').update(JSON.stringify(record), 'utf8').digest()
  const sig = await privateKey.sign(digest)
  return { ...record, sig: Buffer.from(sig).toString('base64') }
}

export async function verifyRecord (peerIdStr, record) {
  try {
    const { sig, ...rest } = record
    const publicKey = peerIdFromString(peerIdStr).publicKey
    const digest = createHash('sha256').update(JSON.stringify(rest), 'utf8').digest()
    return await publicKey.verify(digest, Buffer.from(sig, 'base64'))
  } catch {
    return false
  }
}

/** Deterministic JSON: object keys sorted, undefined dropped. What every `sig` below covers. */
export function canonical (v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  if (v !== null && typeof v === 'object') {
    return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`
  }
  return JSON.stringify(v ?? null)
}

function objectDigest (obj) {
  const { sig, ...rest } = obj
  return createHash('sha256').update(canonical(rest), 'utf8').digest()
}

/** Returns a copy of `obj` with `sig` = base64 Ed25519 signature of sha256(canonical(obj without sig)). */
export async function signObject (privateKey, obj) {
  const sig = await privateKey.sign(objectDigest(obj))
  return { ...obj, sig: Buffer.from(sig).toString('base64') }
}

/** Verify an object signed with signObject by the key inside a peer id. */
export async function verifyObjectByPeer (peerIdStr, obj) {
  try {
    if (obj === null || typeof obj !== 'object' || typeof obj.sig !== 'string') return false
    const publicKey = peerIdFromString(peerIdStr).publicKey
    if (publicKey == null || publicKey.type !== 'Ed25519') return false
    return await publicKey.verify(objectDigest(obj), Buffer.from(obj.sig, 'base64'))
  } catch {
    return false
  }
}

/** Verify an object signed with signObject by a raw Ed25519 public key given in base64. */
export async function verifyObjectByKey (publicKeyBase64, obj) {
  try {
    if (!publicKeyBase64 || obj === null || typeof obj !== 'object' || typeof obj.sig !== 'string') return false
    const raw = Buffer.from(publicKeyBase64, 'base64')
    if (raw.length !== 32) return false
    return await publicKeyFromRaw(raw).verify(objectDigest(obj), Buffer.from(obj.sig, 'base64'))
  } catch {
    return false
  }
}
