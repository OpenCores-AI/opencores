// opencores learn maintainer keygen|pubkey|sign|verify (hive/bin/maintainer.mjs).
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { generateKeyPair, privateKeyFromProtobuf } from '@libp2p/crypto/keys'
import { peerIdFromPrivateKey } from '@libp2p/peer-id'
import { signObject, verifyObjectByKey } from '../src/identity.mjs'
import { CHUNK_SIZE, SHARE_FORMAT, checkEnvelope, offerBody } from '../src/learnshare.mjs'

const TOOL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'maintainer.mjs')
const run = (args, env = {}) => spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', env: { ...process.env, OPENCORES_MAINTAINER_PUBKEY: '', ...env } })
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'oc-maintainer-'))
const hex = (s) => createHash('sha256').update(s).digest('hex')

async function bundle (dir) {
  const trainerKey = await generateKeyPair('Ed25519')
  const bytes = Buffer.from(JSON.stringify({ mock: true, delta: 0.01 }))
  fs.writeFileSync(path.join(dir, 'adapter.mock.json'), bytes)
  const manifest = {
    format: SHARE_FORMAT,
    share_version: 1,
    adapter: { sha256: hex(bytes), bytes: bytes.length, format: 'mock', chunk_size: CHUNK_SIZE, chunks: [hex(bytes)] },
    base: { base_sha256: hex('base'), pack_sha256: hex('pack'), suite_sha256: hex('suite') },
    trainer: peerIdFromPrivateKey(trainerKey).toString(),
    audience: ['devices'],
    lora: { rank: 4 }
  }
  const { sig } = await signObject(trainerKey, offerBody(manifest))
  const env = { v: 1, kind: 'adapter-offer', manifest, sigs: [{ by: 'node', sig }], attestations: [] }
  assert.equal(checkEnvelope(env), null)
  fs.writeFileSync(path.join(dir, 'envelope.json'), JSON.stringify(env))
  return env
}

test('keygen writes a mode-600 key, prints only the public key and fingerprint, and never overwrites', () => {
  const dir = tmp()
  const file = path.join(dir, 'keys', 'maintainer.key')
  const r = run(['keygen', '--out', file])
  assert.equal(r.status, 0, r.stderr)
  assert.equal(fs.statSync(file).mode & 0o777, 0o600)
  const pub = /public key:\s+(\S+)/.exec(r.stdout)[1]
  assert.equal(Buffer.from(pub, 'base64').length, 32)
  assert.match(r.stdout, /fingerprint: SHA256:[0-9a-f]{4}(:[0-9a-f]{4}){7}/)
  // Nothing of the private key appears in the output, in any common encoding.
  const raw = privateKeyFromProtobuf(fs.readFileSync(file)).raw
  const secret = Buffer.from(raw).subarray(0, 32)
  for (const enc of ['base64', 'hex', 'base64url']) assert.equal((r.stdout + r.stderr).includes(secret.toString(enc)), false)
  assert.equal((r.stdout + r.stderr).includes(fs.readFileSync(file).toString('base64')), false)

  const before = fs.readFileSync(file)
  const again = run(['keygen', '--out', file])
  assert.equal(again.status, 1)
  assert.match(again.stderr, /refusing to overwrite/)
  assert.deepEqual(fs.readFileSync(file), before)

  const p = run(['pubkey', '--key', file])
  assert.equal(p.status, 0)
  assert.equal(/public key:\s+(\S+)/.exec(p.stdout)[1], pub)
  assert.equal(run(['keygen']).status, 2, 'no --out: usage')
})

test('sign adds a maintainer signature the daemon accepts; verify checks it and the adapter file', async () => {
  const dir = tmp()
  const keyFile = path.join(dir, 'm.key')
  const pub = /public key:\s+(\S+)/.exec(run(['keygen', '--out', keyFile]).stdout)[1]
  const env = await bundle(dir)

  assert.equal(run(['verify', '--pub', pub, dir]).status, 1, 'unsigned by the maintainer yet')
  const s = run(['sign', '--key', keyFile, dir])
  assert.equal(s.status, 0, s.stderr)
  assert.match(s.stdout, /adapter.mock.json matches the manifest/)
  const signed = JSON.parse(fs.readFileSync(path.join(dir, 'envelope.json'), 'utf8'))
  assert.equal(checkEnvelope(signed), null)
  assert.deepEqual(signed.manifest, env.manifest)
  assert.equal(signed.sigs.find((x) => x.by === 'node').sig, env.sigs[0].sig, 'the node signature is kept')
  // Exactly what learnshare.mjs #consider checks.
  const m = signed.sigs.find((x) => x.by === 'maintainer')
  assert.equal(await verifyObjectByKey(pub, { ...offerBody(signed.manifest), sig: m.sig }), true)

  const v = run(['verify', '--pub', pub, path.join(dir, 'envelope.json')])
  assert.equal(v.status, 0, v.stdout)
  assert.match(v.stdout, /^OK: signed by the maintainer key/)
  // The configured key is the default for verify.
  assert.equal(run(['verify', dir], { OPENCORES_MAINTAINER_PUBKEY: pub }).status, 0)

  // Signing twice keeps one maintainer signature.
  run(['sign', '--key', keyFile, dir])
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'envelope.json'), 'utf8')).sigs.filter((x) => x.by === 'maintainer').length, 1)

  // Another key does not verify; a changed adapter file or manifest is refused.
  const other = /public key:\s+(\S+)/.exec(run(['keygen', '--out', path.join(dir, 'o.key')]).stdout)[1]
  assert.equal(run(['verify', '--pub', other, dir]).status, 1)
  fs.appendFileSync(path.join(dir, 'adapter.mock.json'), ' ')
  assert.match(run(['verify', '--pub', pub, dir]).stdout, /INVALID: adapter.mock.json/)
  assert.notEqual(run(['sign', '--key', keyFile, dir]).status, 0, 'will not sign a bundle whose file does not match')
  fs.writeFileSync(path.join(dir, 'adapter.mock.json'), fs.readFileSync(path.join(dir, 'adapter.mock.json')).subarray(0, env.manifest.adapter.bytes))
  const edited = { ...signed, manifest: { ...signed.manifest, audience: ['devices', 'friends'] } }
  fs.writeFileSync(path.join(dir, 'e2.json'), JSON.stringify(edited))
  assert.match(run(['verify', '--pub', pub, path.join(dir, 'e2.json')]).stdout, /INVALID: no valid maintainer signature/)
})

test('revoke signs a cumulative revocation list the daemon accepts', async () => {
  const { verifyDoc } = await import('../src/signed.mjs')
  const dir = tmp()
  const keyFile = path.join(dir, 'm.key')
  const pub = /public key:\s+(\S+)/.exec(run(['keygen', '--out', keyFile]).stdout)[1]
  const first = path.join(dir, 'r1.json')
  const a1 = hex('adapter one')
  assert.equal(run(['revoke', '--key', keyFile, '--adapter', a1, '--out', first]).status, 0)
  const d1 = JSON.parse(fs.readFileSync(first, 'utf8'))
  assert.equal(await verifyDoc(d1, pub), true)
  const trainer = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString()
  const second = path.join(dir, 'r2.json')
  const r = run(['revoke', '--key', keyFile, '--from', first, '--trainer', trainer, '--out', second])
  assert.equal(r.status, 0, r.stderr)
  const d2 = JSON.parse(fs.readFileSync(second, 'utf8'))
  assert.deepEqual([d2.kind, d2.adapters, d2.trainers], ['revocations', [a1], [trainer]], 'earlier entries are kept')
  assert.ok(d2.ts > d1.ts)
  assert.equal(await verifyDoc(d2, pub), true)
  assert.notEqual(run(['revoke', '--key', keyFile, '--adapter', 'not-a-hash', '--out', path.join(dir, 'x.json')]).status, 0)
  // A list signed by another key cannot be extended by mistake.
  const other = path.join(dir, 'o.key')
  run(['keygen', '--out', other])
  assert.notEqual(run(['revoke', '--key', other, '--from', second, '--out', path.join(dir, 'y.json')]).status, 0)
})
