// HTTP control API. Bound to 127.0.0.1 only; this is the only way the app talks
// to the daemon.
import http from 'node:http'
import { HiveError } from './errors.mjs'

const MAX_BODY_BYTES = 64 * 1024
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]'])

function hostnameOf (hostHeader) {
  if (typeof hostHeader !== 'string') return ''
  const h = hostHeader.trim().toLowerCase()
  if (h.startsWith('[')) return h.slice(0, h.indexOf(']') + 1)
  return h.split(':')[0]
}

/** Loopback Host header required (blocks DNS rebinding from a web page). */
export function hostAllowed (hostHeader) {
  return LOOPBACK.has(hostnameOf(hostHeader))
}

/** A browser Origin, when present, must also be loopback (blocks cross-site POSTs). */
export function originAllowed (origin) {
  if (origin == null) return true
  try {
    return LOOPBACK.has(new URL(origin).hostname.toLowerCase())
  } catch {
    return false
  }
}

function readBody (req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (c) => {
      size += c.length
      if (size > MAX_BODY_BYTES) {
        reject(new HiveError('body_too_large', 413))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on('error', reject)
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim()
      if (text === '') return resolve({})
      try {
        const body = JSON.parse(text)
        if (body === null || typeof body !== 'object' || Array.isArray(body)) throw new Error('not an object')
        resolve(body)
      } catch {
        reject(new HiveError('invalid_json'))
      }
    })
  })
}

export function createControlServer (hive) {
  const server = http.createServer(async (req, res) => {
    const send = (status, body) => {
      const data = JSON.stringify(body)
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(data), 'cache-control': 'no-store' })
      res.end(data)
    }
    try {
      if (!hostAllowed(req.headers.host)) return send(403, { error: 'forbidden_host' })
      if (!originAllowed(req.headers.origin)) return send(403, { error: 'forbidden_origin' })
      if (req.headers.origin) {
        res.setHeader('access-control-allow-origin', req.headers.origin)
        res.setHeader('vary', 'origin')
      }
      const url = new URL(req.url, 'http://127.0.0.1')
      const route = `${req.method} ${url.pathname.replace(/\/+$/, '') || '/'}`

      if (req.method === 'OPTIONS') {
        res.writeHead(204, { 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' })
        return res.end()
      }
      if (route === 'GET /status') return send(200, hive.status())
      if (route === 'GET /peers') return send(200, await hive.listPeers())
      if (req.method === 'GET' && url.pathname.startsWith('/jobs/')) {
        const job = hive.getJob(decodeURIComponent(url.pathname.slice('/jobs/'.length)))
        return job ? send(200, job) : send(404, { error: 'not_found' })
      }
      if (route === 'POST /busy') {
        req.resume()
        hive.markBusy()
        return send(200, { ok: true })
      }
      if (route === 'POST /enabled') {
        const body = await readBody(req)
        if (typeof body.enabled !== 'boolean') throw new HiveError('enabled_must_be_boolean')
        await hive.setEnabled(body.enabled)
        return send(200, hive.status())
      }
      if (route === 'POST /lend') {
        const body = await readBody(req)
        if (typeof body.lend !== 'boolean') throw new HiveError('lend_must_be_boolean')
        await hive.setLend(body.lend)
        return send(200, hive.status())
      }
      if (route === 'POST /ask') {
        const body = await readBody(req)
        return send(200, hive.ask(body))
      }
      const verdict = /^\/jobs\/([^/]+)\/verdict$/.exec(url.pathname)
      if (req.method === 'POST' && verdict) return send(200, hive.verdict(decodeURIComponent(verdict[1]), await readBody(req)))

      // Credits, reputation, blocklist
      if (route === 'GET /receipts') {
        const since = Number(url.searchParams.get('since') ?? 0)
        return send(200, { peerId: hive.peerId, summary: hive.receipts.summary(), receipts: hive.receipts.export(Number.isFinite(since) ? since : 0) })
      }
      if (route === 'GET /reputation') {
        const net = hive.docs.get('blocklist')
        return send(200, { peers: hive.reputation.list(), collusion: hive.collusionView(), networkBlocklist: net ? { ts: net.ts, peers: net.peers } : null })
      }
      if (route === 'POST /block' || route === 'POST /unblock') {
        const body = await readBody(req)
        if (typeof body.peerId !== 'string' || body.peerId.length < 40 || body.peerId.length > 100) throw new HiveError('peerId_required')
        if (route === 'POST /block') {
          const hours = Number.isFinite(body.hours) && body.hours > 0 ? body.hours : null
          hive.reputation.block(body.peerId, { hours, reason: typeof body.reason === 'string' ? body.reason : 'blocked by user', manual: true })
        } else {
          hive.reputation.unblock(body.peerId)
        }
        return send(200, { ok: true, blocked: hive.reputation.isBlocked(body.peerId) })
      }
      if (route === 'POST /spotcheck') {
        const body = await readBody(req)
        return send(200, (await hive.spotCheck(String(body.peer))) ?? { checked: false, error: 'offline' })
      }

      // Profile, telemetry, updates, plan
      if (route === 'POST /profile') {
        const body = await readBody(req)
        if (typeof body.name !== 'string') throw new HiveError('name_required')
        await hive.setName(body.name)
        return send(200, hive.status())
      }
      if (route === 'GET /telemetry') return send(200, hive.telemetry.view())
      if (route === 'POST /telemetry') {
        const body = await readBody(req)
        const patch = {}
        if ('enabled' in body) patch.enabled = body.enabled
        if ('shareReceipts' in body) patch.shareReceipts = body.shareReceipts
        if (Object.keys(patch).length === 0 || Object.values(patch).some((x) => typeof x !== 'boolean')) throw new HiveError('enabled_must_be_boolean')
        await hive.setTelemetry(patch)
        return send(200, hive.telemetry.view())
      }
      if (route === 'GET /update') return send(200, hive.updateInfo())
      if (route === 'GET /plan') return send(200, hive.planInfo())

      // Shared learning: devices, trusted friends, offers and transfers (learnshare.mjs)
      if (route === 'GET /learn/status') return send(200, hive.learn.status())
      if (route === 'POST /learn/sync') { req.resume(); await hive.learn.tick(true); return send(200, hive.learn.status()) }
      if (route === 'POST /learn/pair/start') { req.resume(); return send(200, hive.learn.startPairing()) }
      if (route === 'POST /learn/pair/cancel') { req.resume(); return send(200, hive.learn.cancelPairing()) }
      if (route === 'POST /learn/pair/join') {
        const body = await readBody(req)
        if (typeof body.code !== 'string' || body.code.length > 1000) throw new HiveError('invalid_code')
        return send(200, await hive.learn.joinPairing(body.code))
      }
      const device = /^\/learn\/devices\/([^/]+)\/remove$/.exec(url.pathname)
      if (req.method === 'POST' && device) { req.resume(); return send(200, await hive.learn.removeDevice(decodeURIComponent(device[1]))) }
      const trust = /^\/friends\/([^/]+)\/learning$/.exec(url.pathname)
      if (req.method === 'POST' && trust) return send(200, hive.social.setLearningTrust(decodeURIComponent(trust[1]), (await readBody(req)).trusted))

      // Friends, messages, buzz
      if (route === 'GET /friends') return send(200, hive.social.list())
      if (route === 'POST /friends/invite') { req.resume(); return send(200, hive.social.invite()) }
      if (route === 'POST /friends/add') return send(200, await hive.social.add(await readBody(req)))
      const friend = /^\/friends\/([^/]+)\/(accept|decline|remove|block)$/.exec(url.pathname)
      if (req.method === 'POST' && friend) {
        req.resume()
        return send(200, await hive.social[friend[2]](decodeURIComponent(friend[1])))
      }
      if (route === 'GET /messages') {
        const since = Number(url.searchParams.get('since') ?? 0)
        return send(200, hive.social.listMessages({ peer: url.searchParams.get('peer') || undefined, since: Number.isFinite(since) ? since : 0 }))
      }
      if (route === 'POST /messages') {
        const body = await readBody(req)
        return send(200, await hive.social.sendMessage(String(body.peer), body.text))
      }
      if (route === 'POST /buzz') {
        const body = await readBody(req)
        return send(200, await hive.social.buzz(String(body.peer)))
      }
      if (route === 'GET /events') {
        // Server-sent events for the app: one "event:" per hive event.
        res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' })
        res.write(': connected\n\n')
        const onEvent = (e) => res.write(`event: ${e.type}\ndata: ${JSON.stringify({ ts: e.ts, ...e.data })}\n\n`)
        const keepAlive = setInterval(() => res.write(': ping\n\n'), 25_000)
        hive.events.on('event', onEvent)
        req.on('close', () => { clearInterval(keepAlive); hive.events.off('event', onEvent) })
        return
      }
      return send(404, { error: 'not_found' })
    } catch (err) {
      if (err instanceof HiveError) return send(err.status, { error: err.code, ...(err.extra ?? {}) })
      hive.log(`control API error: ${err.message}`)
      if (!res.headersSent) send(500, { error: 'internal_error' })
    }
  })
  server.requestTimeout = 30_000
  return server
}

export function listenControl (server, port) {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject)
      resolve(server.address().port)
    })
  })
}
