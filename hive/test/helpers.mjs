// Test helpers: a mock OpenAI-compatible model server, daemon processes with
// their own temporary OPENCORES_HOME, and a raw libp2p node to play a peer.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { generateKeyPair } from '@libp2p/crypto/keys'
import { multiaddr } from '@multiformats/multiaddr'
import { askPeer, createNode, fetchResult } from '../src/protocol.mjs'

export const HIVE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cleanups = []

export function onCleanup (fn) {
  cleanups.push(fn)
}

export async function cleanupAll () {
  for (const fn of cleanups.splice(0).reverse()) {
    try { await fn() } catch {}
  }
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export async function waitFor (fn, { timeout = 20_000, every = 100, what = 'condition' } = {}) {
  const end = Date.now() + timeout
  let last
  while (Date.now() < end) {
    try {
      last = await fn()
      if (last) return last
    } catch (err) {
      last = err
    }
    await sleep(every)
  }
  throw new Error(`timed out waiting for ${what} (last: ${last instanceof Error ? last.message : JSON.stringify(last)})`)
}

export function freePort () {
  return new Promise((resolve, reject) => {
    const s = net.createServer()
    s.once('error', reject)
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => resolve(port))
    })
  })
}

/**
 * Mock llama-server. The base URL for a daemon called "b" is
 * http://127.0.0.1:<port>/b/v1, so the answer says which machine produced it.
 * A prompt containing "SLOW" is answered after 1.5 s, "SLOW8" after 8 s; any
 * other after MODEL_DELAY_MS, so tokens per second stay plausible.
 */
export const MODEL_DELAY_MS = 60

export async function startMockModel () {
  const requests = []
  const server = http.createServer((req, res) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', async () => {
      const models = /^\/([^/]+)\/v1\/models$/.exec(req.url)
      if (req.method === 'GET' && models) {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ object: 'list', data: [{ id: 'core', meta: { size: 2_500_000_000 } }] }))
        return
      }
      const m = /^\/([^/]+)\/v1\/chat\/completions$/.exec(req.url)
      if (req.method !== 'POST' || !m) {
        res.writeHead(404).end()
        return
      }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      requests.push({ name: m[1], body })
      const prompt = body.messages.at(-1).content
      const content = `answer from ${m[1]}: ${prompt.slice(0, 200)}`
      if (body.stream) {
        // Streamed like llama-server. "STALL": one token, then nothing until the client gives up.
        // "TRICKLE": a token every 200 ms, forever. The request is recorded as closed when the client hangs up.
        const entry = requests.at(-1)
        res.on('close', () => { entry.closedAt = Date.now() })
        res.writeHead(200, { 'content-type': 'text/event-stream' })
        const chunk = (obj) => res.write(`data: ${JSON.stringify({ id: 'chatcmpl-mock', object: 'chat.completion.chunk', model: body.model, ...obj })}\n\n`)
        const words = content.split(/(?<= )/)
        const delay = prompt.includes('SLOW8') ? 8000 : prompt.includes('SLOW') ? 1500 : Math.max(MODEL_DELAY_MS, Math.ceil(content.length / 4) * 5)
        if (prompt.includes('STALL') || prompt.includes('TRICKLE')) {
          chunk({ choices: [{ index: 0, delta: { content: words[0] } }] })
          if (prompt.includes('TRICKLE')) {
            const timer = setInterval(() => chunk({ choices: [{ index: 0, delta: { content: 'more ' } }] }), 200)
            res.on('close', () => clearInterval(timer))
          }
          return
        }
        for (const w of words) {
          await sleep(delay / words.length)
          if (res.destroyed) return
          chunk({ choices: [{ index: 0, delta: { content: w } }] })
        }
        chunk({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })
        chunk({ choices: [], usage: { prompt_tokens: Math.ceil(prompt.length / 4), completion_tokens: Math.ceil(content.length / 4) } })
        res.end('data: [DONE]\n\n')
        return
      }
      // At least 5 ms per generated token, like a (fast) real model.
      await sleep(prompt.includes('SLOW8') ? 8000 : prompt.includes('SLOW') ? 1500 : Math.max(MODEL_DELAY_MS, Math.ceil(content.length / 4) * 5))
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        id: 'chatcmpl-mock',
        object: 'chat.completion',
        model: body.model,
        usage: { prompt_tokens: Math.ceil(prompt.length / 4), completion_tokens: Math.ceil(content.length / 4) },
        choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content } }]
      }))
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  onCleanup(() => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve) }))
  return { port: server.address().port, requests }
}

/** Start one daemon process with its own temp home. Resolves once /status answers. */
export async function startDaemon (name, { modelPort, hive = {}, extraConfig = {}, env = {} }) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), `opencores-hive-test-${name}-`))
  const controlPort = await freePort()
  const config = {
    modelBaseUrl: `http://127.0.0.1:${modelPort}/${name}/v1`,
    modelName: 'core',
    ...extraConfig,
    // Tests never touch the router (upnp), never spot check or benchmark unless asked.
    // ...and never dial the real origin server or report to the real registry (the built-in defaults).
    telemetry: { benchmark: false, defaultRegistry: false, ...(extraConfig.telemetry ?? {}) },
    hive: { defaultBootstrap: false, listenPort: 0, controlPort, mdns: false, upnp: false, idleLoadCheck: false, rateLimitPerMinute: 1000, spotCheckRate: 0, ...hive }
  }
  fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify(config, null, 2))
  const d = { name, home, controlPort, base: `http://127.0.0.1:${controlPort}`, output: '', child: null }

  d.start = async () => {
    const child = spawn(process.execPath, [path.join(HIVE_DIR, 'src', 'daemon.mjs')], {
      env: { ...process.env, ...env, OPENCORES_HOME: home },
      stdio: ['ignore', 'pipe', 'pipe']
    })
    child.stdout.on('data', (c) => { d.output += c })
    child.stderr.on('data', (c) => { d.output += c })
    d.child = child
    d.exited = new Promise((resolve) => child.once('exit', (code) => resolve(code)))
    await waitFor(async () => {
      if (child.exitCode != null) throw new Error(`daemon ${name} exited early:\n${d.output}`)
      return (await fetch(`${d.base}/status`)).ok
    }, { what: `daemon ${name} to start` })
  }
  d.stop = async () => {
    if (!d.child || d.child.exitCode != null) return d.child?.exitCode
    d.child.kill('SIGTERM')
    const timer = setTimeout(() => d.child.kill('SIGKILL'), 10_000)
    const code = await d.exited
    clearTimeout(timer)
    return code
  }
  d.get = async (p) => (await fetch(d.base + p)).json()
  d.post = async (p, body) => {
    const res = await fetch(d.base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) })
    return { status: res.status, body: await res.json() }
  }
  d.readConfig = () => JSON.parse(fs.readFileSync(path.join(home, 'config.json'), 'utf8'))
  d.readReceipts = () => {
    try {
      return fs.readFileSync(path.join(home, 'hive', 'receipts.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
    } catch {
      return []
    }
  }
  d.readLedger = () => {
    try {
      return fs.readFileSync(path.join(home, 'hive', 'ledger.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
    } catch {
      return []
    }
  }
  /** A dialable 127.0.0.1 multiaddr (with /p2p/<id>) for this daemon. */
  d.addr = async () => {
    const s = await d.get('/status')
    const a = s.listenAddrs.find((x) => x.startsWith('/ip4/127.0.0.1/tcp/') && !x.includes('/ws'))
    if (!a) throw new Error(`daemon ${name} has no loopback address: ${JSON.stringify(s.listenAddrs)}`)
    return a
  }
  /** Ask through the control API and wait until the job leaves "pending". */
  d.askAndWait = async (body) => {
    const { status, body: created } = await d.post('/ask', body)
    if (status !== 200) throw new Error(`/ask answered ${status}: ${JSON.stringify(created)}`)
    return waitFor(async () => {
      const job = await d.get(`/jobs/${created.id}`)
      return job.status !== 'pending' ? job : null
    }, { what: `job ${created.id} on ${name}` })
  }

  onCleanup(async () => {
    await d.stop()
    fs.rmSync(home, { recursive: true, force: true })
  })
  await d.start()
  return d
}

/** Read the daemon's /events stream; returns { events, close }. */
export async function openEvents (d) {
  const controller = new AbortController()
  const res = await fetch(`${d.base}/events`, { signal: controller.signal })
  const events = []
  ;(async () => {
    const decoder = new TextDecoder()
    let buf = ''
    try {
      for await (const chunk of res.body) {
        buf += decoder.decode(chunk, { stream: true })
        let i
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i)
          buf = buf.slice(i + 2)
          const type = /^event: (.+)$/m.exec(block)?.[1]
          const data = /^data: (.+)$/m.exec(block)?.[1]
          if (type) events.push({ type, data: data ? JSON.parse(data) : null })
        }
      }
    } catch {}
  })()
  const close = () => controller.abort()
  onCleanup(close)
  return { events, close }
}

/** Every file under a directory, as one string (to assert something was never written). */
export function readTree (dir) {
  let out = ''
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    out += e.isDirectory() ? readTree(p) : fs.readFileSync(p, 'latin1')
  }
  return out
}

/** Submit a job from a raw peer and poll for the answer, like a daemon does. */
export async function askAndFetch (p, req, timeout = 20_000) {
  const ack = await askPeer(p.node, p.remote, req, AbortSignal.timeout(timeout))
  if (ack.error) return ack
  const end = Date.now() + timeout
  while (Date.now() < end) {
    const res = await fetchResult(p.node, p.remote, req.id, AbortSignal.timeout(5000))
    if (res.status !== 'pending') return res
    await sleep(50)
  }
  throw new Error('no answer')
}

/** A bare libp2p node living inside the test process, connected to `addr`. */
export async function startRawPeer (addr) {
  const privateKey = await generateKeyPair('Ed25519')
  const node = await createNode({ privateKey })
  onCleanup(() => node.stop())
  let remote = null
  if (addr) remote = (await node.dial(multiaddr(addr))).remotePeer
  return { node, privateKey, remote, id: node.peerId.toString() }
}

/** Raw HTTP request, so headers such as Host can be forged. */
export function rawRequest (port, { method = 'GET', path: p = '/', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: p, headers }, (res) => {
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') }))
    })
    req.on('error', reject)
    req.end(body)
  })
}
