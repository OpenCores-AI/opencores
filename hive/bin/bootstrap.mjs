#!/usr/bin/env node
// Minimal always-on bootstrap/relay node for the OpenCores hive.
//
// It never answers questions and never runs a model. It does two things:
//   1. peer exchange: tells each peer which other peers are connected to it;
//   2. circuit relay v2: lets peers behind NAT be reached through it.
//
// Usage:
//   node bin/bootstrap.mjs [--port 8793] [--ws-port 0] [--announce /ip4/203.0.113.7/tcp/8793]
// Env: PORT, WS_PORT, ANNOUNCE (comma separated multiaddrs), OPENCORES_HOME
// (the key is kept in $OPENCORES_HOME/hive/bootstrap.key so the peer id is stable).
import { paths } from '../src/config.mjs'
import { loadOrCreateIdentity } from '../src/identity.mjs'
import { createNode, registerPeerExchange } from '../src/protocol.mjs'
import path from 'node:path'

function arg (name, fallback) {
  const i = process.argv.indexOf(`--${name}`)
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}

const port = Number(arg('port', process.env.PORT ?? 8793))
const wsPort = Number(arg('ws-port', process.env.WS_PORT ?? 0))
const announce = String(arg('announce', process.env.ANNOUNCE ?? '')).split(',').map((s) => s.trim()).filter(Boolean)
const log = (msg) => console.log(`${new Date().toISOString()} ${msg}`)

const privateKey = await loadOrCreateIdentity(path.join(paths().hiveDir, 'bootstrap.key'))
const node = await createNode({
  privateKey,
  listenPort: port,
  wsPort,
  announce,
  maxConnections: 1000,
  relayServer: { maxReservations: 128, durationMs: 15 * 60_000, dataBytes: 8 * 1024 * 1024 }
})
await registerPeerExchange(node)

log(`bootstrap node ${node.peerId.toString()} listening on:`)
for (const ma of node.getMultiaddrs()) console.log(ma.toString())
log('add one of the addresses above (a public one) to hive.bootstrap in config.json')

node.addEventListener('peer:connect', (evt) => log(`peer connected ${evt.detail.toString()} (${node.getPeers().length} total)`))
node.addEventListener('peer:disconnect', (evt) => log(`peer disconnected ${evt.detail.toString()} (${node.getPeers().length} total)`))
process.on('unhandledRejection', (err) => log(`unhandled rejection: ${err?.message ?? err}`))

async function shutdown () {
  log('stopping')
  setTimeout(() => process.exit(1), 5000).unref()
  try { await node.stop() } catch {}
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
