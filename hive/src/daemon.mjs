#!/usr/bin/env node
// OpenCores hive daemon. Start with: node hive/src/daemon.mjs
// Logs go to stdout/stderr; the caller decides where they end up.
import fs from 'node:fs'
import { paths } from './config.mjs'
import { createControlServer, listenControl } from './control.mjs'
import { Hive } from './hive.mjs'

const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const log = (msg) => console.log(`${new Date().toISOString()} ${msg}`)

const p = paths()
fs.mkdirSync(p.home, { recursive: true })

const hive = new Hive({ home: p.home, version: pkg.version, log })
const server = createControlServer(hive)

// Bind the control port first: if it is taken, another daemon is already
// running for this machine and we must not start a second node.
let controlPort
try {
  controlPort = await listenControl(server, hive.cfg.hive.controlPort)
} catch (err) {
  console.error(`${new Date().toISOString()} cannot listen on 127.0.0.1:${hive.cfg.hive.controlPort} (${err.code ?? err.message}). Is the hive daemon already running?`)
  process.exit(1)
}

let stopping = false
async function shutdown (code = 0) {
  if (stopping) return
  stopping = true
  log('stopping')
  const force = setTimeout(() => process.exit(code || 1), 8000)
  force.unref()
  server.close()
  server.closeAllConnections?.()
  try { await hive.stop() } catch {}
  try {
    if (fs.readFileSync(p.pid, 'utf8').trim() === String(process.pid)) fs.unlinkSync(p.pid)
  } catch {}
  process.exit(code)
}
process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))
// libp2p can surface network errors as unhandled rejections; they must not kill the daemon.
process.on('unhandledRejection', (err) => log(`unhandled rejection: ${err?.message ?? err}`))

try {
  await hive.start()
} catch (err) {
  console.error(`${new Date().toISOString()} failed to start: ${err.stack ?? err.message}`)
  await shutdown(1)
}

fs.writeFileSync(p.pid, `${process.pid}\n`)
log(`control API on http://127.0.0.1:${controlPort} (enabled=${hive.cfg.hive.enabled}, lend=${hive.cfg.hive.lend}, pid ${process.pid})`)
