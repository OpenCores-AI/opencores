#!/usr/bin/env node
// Maintainer key tools (docs/MAINTAINER-KEY.md). Run them on the maintainer's own offline
// machine, never on a server or in a shared environment.
//
//   opencores learn maintainer keygen --out <file>        new Ed25519 key; private key to <file> (mode 600),
//                                                         refuses to overwrite; prints only the public key
//   opencores learn maintainer pubkey --key <file>        public key and fingerprint of an existing key
//   opencores learn maintainer sign --key <file> <envelope.json | bundle folder> [--out <file>]
//                                                         adds the maintainer signature to an adapter offer
//   opencores learn maintainer verify [--pub <base64>] <envelope.json | bundle folder>
//                                                         checks the maintainer signature (default key:
//                                                         MAINTAINER_PUBLIC_KEY in hive/src/constants.mjs)
//   opencores learn maintainer revoke --key <file> [--from <revocations.json>] [--adapter <sha256>,...]
//                                     [--trainer <peer id>,...] --out <revocations.json>
//                                                         signed list of withdrawn adapters / trainers. It is the
//                                                         whole list: earlier entries are kept from --from.
//
// The key file is the libp2p protobuf form also used by opencores-bootstrap/bin (sign-release.mjs,
// sign-blocklist.mjs), so one key signs releases, blocklists, revocations and adapters.
// The private key is never printed, logged or sent anywhere by this tool.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { generateKeyPair, privateKeyFromProtobuf, privateKeyToProtobuf } from '@libp2p/crypto/keys'
import { maintainerPublicKey } from '../src/constants.mjs'
import { signObject, verifyObjectByKey } from '../src/identity.mjs'
import { verifyDoc } from '../src/signed.mjs'
import { CHUNK_SIZE, checkEnvelope, offerBody } from '../src/learnshare.mjs'

const ADAPTER_FILES = ['adapter.gguf', 'adapter.mock.json']

function usage (code = 2) {
  console.error(`usage:
  opencores learn maintainer keygen --out <file>
  opencores learn maintainer pubkey --key <file>
  opencores learn maintainer sign --key <file> <envelope.json | bundle folder> [--out <file>]
  opencores learn maintainer verify [--pub <base64 public key>] <envelope.json | bundle folder>
  opencores learn maintainer revoke --key <file> [--from <revocations.json>] [--adapter <sha256>,...] [--trainer <peer id>,...] --out <file>`)
  process.exit(code)
}

function parse (argv) {
  const opts = {}
  const rest = []
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const v = argv[i + 1]
      if (v == null || v.startsWith('--')) usage()
      opts[argv[i].slice(2)] = v
      i++
    } else rest.push(argv[i])
  }
  return { opts, rest }
}

/** Base64 of the raw 32-byte public key: the value MAINTAINER_PUBLIC_KEY expects. */
const pubBase64 = (key) => Buffer.from(key.publicKey.raw).toString('base64')
/** SHA-256 of the raw public key, first 16 bytes in hex groups: easy to read aloud and compare. */
export function fingerprint (pub) {
  const hex = createHash('sha256').update(Buffer.from(pub, 'base64')).digest('hex').slice(0, 32)
  return `SHA256:${hex.match(/.{4}/g).join(':')}`
}

function loadKey (file) {
  if (!file) usage()
  const st = fs.statSync(file)
  if ((st.mode & 0o077) !== 0) console.error(`warning: ${file} is readable by others (mode ${(st.mode & 0o777).toString(8)}); run chmod 600 ${file}`)
  const key = privateKeyFromProtobuf(fs.readFileSync(file))
  if (key.type !== 'Ed25519') throw new Error('not an Ed25519 key')
  return key
}

/** The envelope file of an offer: a path to envelope.json, or a bundle folder that holds one. */
function envelopePath (target) {
  if (!target) usage()
  return fs.statSync(target).isDirectory() ? path.join(target, 'envelope.json') : target
}

/** When the adapter file sits next to the envelope, it must be exactly the one the manifest describes. */
function checkAdapterFile (envFile, manifest) {
  const dir = path.dirname(envFile)
  const name = ADAPTER_FILES.find((n) => fs.existsSync(path.join(dir, n)))
  if (!name) return 'adapter file not present next to the envelope (only the manifest was checked)'
  const buf = fs.readFileSync(path.join(dir, name))
  if (buf.length !== manifest.adapter.bytes) throw new Error(`${name}: ${buf.length} bytes, the manifest says ${manifest.adapter.bytes}`)
  if (createHash('sha256').update(buf).digest('hex') !== manifest.adapter.sha256) throw new Error(`${name}: SHA-256 differs from the manifest`)
  for (let i = 0; i < manifest.adapter.chunks.length; i++) {
    const h = createHash('sha256').update(buf.subarray(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE)).digest('hex')
    if (h !== manifest.adapter.chunks[i]) throw new Error(`${name}: chunk ${i} differs from the manifest`)
  }
  return `${name} matches the manifest (${buf.length} bytes, ${manifest.adapter.chunks.length} chunks)`
}

function describe (m) {
  return [
    `  adapter  ${m.adapter.sha256} (${m.adapter.format}, ${m.adapter.bytes} bytes, LoRA rank ${m.lora.rank})`,
    `  base     ${m.base.base_sha256}`,
    `  pack     ${m.base.pack_sha256}`,
    `  trainer  ${m.trainer}`
  ].join('\n')
}

async function main () {
  const [cmd, ...args] = process.argv.slice(2)
  const { opts, rest } = parse(args)
  switch (cmd) {
    case 'keygen': {
      const file = opts.out
      if (!file || rest.length) usage()
      if (fs.existsSync(file)) {
        console.error(`refusing to overwrite ${file}: it already exists. Use \`pubkey --key ${file}\` to see its public key.`)
        process.exit(1)
      }
      const key = await generateKeyPair('Ed25519')
      fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true, mode: 0o700 })
      fs.writeFileSync(file, privateKeyToProtobuf(key), { mode: 0o600, flag: 'wx' })
      const pub = pubBase64(key)
      console.log(`private key written to ${file} (mode 600). It is not shown here. Back it up offline now.`)
      console.log(`public key:  ${pub}`)
      console.log(`fingerprint: ${fingerprint(pub)}`)
      console.log('Put the public key in MAINTAINER_PUBLIC_KEY (opencores-app/hive/src/constants.mjs and')
      console.log('opencores-bootstrap/src/constants.mjs). See docs/MAINTAINER-KEY.md.')
      return 0
    }
    case 'pubkey': {
      const pub = pubBase64(loadKey(opts.key))
      console.log(`public key:  ${pub}`)
      console.log(`fingerprint: ${fingerprint(pub)}`)
      return 0
    }
    case 'sign': {
      const key = loadKey(opts.key)
      const file = envelopePath(rest[0])
      const env = JSON.parse(fs.readFileSync(file, 'utf8'))
      const bad = checkEnvelope(env)
      if (bad) throw new Error(`not a valid adapter offer (${bad})`)
      const note = checkAdapterFile(file, env.manifest)
      const configured = maintainerPublicKey()
      if (configured && configured !== pubBase64(key)) console.error('warning: this key is not the MAINTAINER_PUBLIC_KEY configured in this copy of the app')
      const { sig } = await signObject(key, offerBody(env.manifest))
      const signed = { ...env, sigs: [...env.sigs.filter((s) => s.by !== 'maintainer'), { by: 'maintainer', sig }] }
      if (checkEnvelope(signed)) throw new Error('the signed envelope does not pass the checks (too many signatures?)')
      const out = opts.out || file
      const tmp = `${out}.${process.pid}.tmp`
      fs.writeFileSync(tmp, JSON.stringify(signed), { mode: 0o644 })
      fs.renameSync(tmp, out)
      console.log(`signed as the project (key ${fingerprint(pubBase64(key))}):\n${describe(env.manifest)}\n  ${note}\nwritten to ${out}`)
      return 0
    }
    case 'verify': {
      const pub = opts.pub || maintainerPublicKey()
      if (!pub) throw new Error('no public key: pass --pub or set MAINTAINER_PUBLIC_KEY')
      const file = envelopePath(rest[0])
      const env = JSON.parse(fs.readFileSync(file, 'utf8'))
      const bad = checkEnvelope(env)
      if (bad) { console.log(`INVALID: not a valid adapter offer (${bad})`); return 1 }
      const m = env.sigs.find((s) => s.by === 'maintainer')
      const ok = Boolean(m && await verifyObjectByKey(pub, { ...offerBody(env.manifest), sig: m.sig }))
      let note
      try { note = checkAdapterFile(file, env.manifest) } catch (err) { console.log(`INVALID: ${err.message}`); return 1 }
      console.log(`${ok ? 'OK: signed by the maintainer key' : 'INVALID: no valid maintainer signature for'} ${fingerprint(pub)}\n${describe(env.manifest)}\n  ${note}`)
      return ok ? 0 : 1
    }
    case 'revoke': {
      const key = loadKey(opts.key)
      if (!opts.out) usage()
      const prev = opts.from ? JSON.parse(fs.readFileSync(opts.from, 'utf8')) : { adapters: [], trainers: [] }
      if (opts.from && !(await verifyDoc(prev, pubBase64(key)))) throw new Error(`${opts.from} is not a revocation list signed by this key`)
      const list = (v) => (v ? String(v).split(',').map((x) => x.trim()).filter(Boolean) : [])
      const adapters = [...new Set([...prev.adapters, ...list(opts.adapter)])].sort()
      const trainers = [...new Set([...prev.trainers, ...list(opts.trainer)])].sort()
      if (!adapters.every((a) => /^[0-9a-f]{64}$/.test(a))) throw new Error('--adapter takes SHA-256 hashes (64 hex characters) of adapter files')
      if (!trainers.every((t) => /^[1-9A-HJ-NP-Za-km-z]{40,80}$/.test(t))) throw new Error('--trainer takes peer ids')
      const doc = await signObject(key, { kind: 'revocations', v: 1, ts: Math.max(Date.now(), (prev.ts ?? 0) + 1), adapters, trainers })
      if (!(await verifyDoc(doc, pubBase64(key)))) throw new Error('the signed list does not pass the daemon checks')
      fs.writeFileSync(opts.out, JSON.stringify(doc, null, 2) + '\n', { mode: 0o644 })
      console.log(`revocation list signed (${adapters.length} adapters, ${trainers.length} trainers), written to ${opts.out}`)
      console.log('Publish it: copy it to the origin as /var/lib/opencores-bootstrap/revocations.json (see docs/MAINTAINER-KEY.md).')
      return 0
    }
    default:
      usage()
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  main().then((code) => process.exit(code ?? 0), (err) => { console.error(`error: ${err.message}`); process.exit(1) })
}
