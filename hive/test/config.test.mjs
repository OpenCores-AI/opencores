// Built-in origin and registry: an empty placeholder written by the app or the installer must not
// switch them off (found in the launch rehearsal: every fresh install had "bootstrap": [] and
// "registryUrl": "", so no new node ever reached the origin or the explorer).
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { loadConfig } from '../src/config.mjs'
import { DEFAULT_BOOTSTRAP, DEFAULT_REGISTRY_URL } from '../src/constants.mjs'

function withConfig (obj) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-config-'))
  fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify(obj))
  return loadConfig(home)
}

test('empty placeholders mean the built-in origin and registry', () => {
  // Exactly what install.sh (scripts/config.mjs) and lib/server/config.ts write.
  const c = withConfig({ hive: { enabled: true, askWhenStuck: true, controlPort: 8792, bootstrap: [] }, telemetry: { enabled: true, registryUrl: '', explorerUrl: '' } })
  assert.deepEqual(c.hive.bootstrap, [...DEFAULT_BOOTSTRAP])
  assert.equal(c.telemetry.registryUrl, DEFAULT_REGISTRY_URL)
  const none = withConfig({})
  assert.deepEqual(none.hive.bootstrap, [...DEFAULT_BOOTSTRAP])
  assert.equal(none.telemetry.registryUrl, DEFAULT_REGISTRY_URL)
})

test('own values replace the built-in ones; explicit opt-outs switch them off', () => {
  const own = withConfig({ hive: { bootstrap: ['/ip4/203.0.113.7/tcp/4001/p2p/12D3KooWExample'] }, telemetry: { registryUrl: 'https://registry.example/' } })
  assert.deepEqual(own.hive.bootstrap, ['/ip4/203.0.113.7/tcp/4001/p2p/12D3KooWExample'])
  assert.equal(own.telemetry.registryUrl, 'https://registry.example')
  const off = withConfig({ hive: { bootstrap: [], defaultBootstrap: false }, telemetry: { registryUrl: '', defaultRegistry: false } })
  assert.deepEqual([off.hive.bootstrap, off.telemetry.registryUrl], [[], ''])
})

test('long-code hints: public address, then the origin relay, never a relay private address ahead of them', async () => {
  const { orderHints } = await import('../src/learnshare.mjs')
  const me = '12D3KooWQV3Wczfh4cABR3dq81B4GP7muVR9TMyJiWnyJn6YCjJ4'
  const origin = '12D3KooWNEd3Y7sGzR8oxtAb7Bn5qicoEZH2kHAPrHc4nfVL4VM4'
  const peerRelay = '12D3KooWEuZjHvZsG7dxhDXF2ptgv9AFw7Rqg5webK68Sgz55jec'
  const c = (relayAddr, relay) => `${relayAddr}/p2p/${relay}/p2p-circuit/p2p/${me}`
  // What a node behind NAT listed in the rehearsal, in its own order.
  const seen = [
    `/ip4/127.0.0.1/tcp/8793/p2p/${me}`, `/ip4/10.91.1.2/tcp/8793/p2p/${me}`,
    c('/ip4/203.0.113.50/tcp/8793', peerRelay), c('/ip4/127.0.0.1/tcp/8793', peerRelay), c('/ip4/10.91.0.2/tcp/8793', peerRelay),
    c('/ip4/35.209.242.47/tcp/4001', origin), c('/ip4/35.209.242.47/tcp/4002/ws', origin)
  ]
  assert.deepEqual(orderHints(seen, [origin]), [
    c('/ip4/35.209.242.47/tcp/4001', origin), c('/ip4/35.209.242.47/tcp/4002/ws', origin),
    c('/ip4/203.0.113.50/tcp/8793', peerRelay), `/ip4/10.91.1.2/tcp/8793/p2p/${me}`
  ])
  // A reachable node: its public address first.
  const pub = `/ip4/203.0.113.50/tcp/8793/p2p/${me}`
  assert.equal(orderHints([...seen, pub], [origin])[0], pub)
  // Only local addresses (tests, LAN): loopback still last.
  assert.deepEqual(orderHints([`/ip4/127.0.0.1/tcp/1/p2p/${me}`, `/ip4/192.168.1.5/tcp/1/p2p/${me}`]), [`/ip4/192.168.1.5/tcp/1/p2p/${me}`, `/ip4/127.0.0.1/tcp/1/p2p/${me}`])
})
