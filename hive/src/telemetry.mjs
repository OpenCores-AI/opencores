// Node profile, capacity benchmark and the telemetry heartbeat.
//
// The heartbeat is the contract with the network explorer. It carries only what
// is listed in buildPayload(): no prompts, no chat data, no file names, no user
// names, no host name. It is sent only when telemetry.enabled is true AND a
// registry URL is configured.
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { signObject } from './identity.mjs'
import { execFileSync } from 'node:child_process'

/** True when the model was started in low-memory mode or macOS reports memory pressure. */
function memoryIsShort () {
  try {
    const home = process.env.OPENCORES_HOME || path.join(os.homedir(), '.opencores')
    if (fs.existsSync(path.join(home, 'low-memory'))) return true
    if (process.platform === 'darwin') {
      const level = Number(execFileSync('sysctl', ['-n', 'kern.memorystatus_vm_pressure_level'], { timeout: 2000 }).toString().trim())
      return level >= 2
    }
  } catch {}
  return false
}


export const HEARTBEAT_EVERY_MS = 5 * 60_000
const BENCH_MAX_AGE_MS = 24 * 3600_000
const BENCH_PROMPT = 'Count from 1 to 40, numbers separated by single spaces, nothing else.'

function run (cmd, args, timeout = 3000) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout, windowsHide: true }, (err, stdout) => resolve(err ? '' : String(stdout)))
  })
}

/** Hardware snapshot. Only generic facts about the machine. */
export async function hardware () {
  const cpus = os.cpus()
  const cpu = (cpus[0]?.model ?? 'unknown').replace(/\s+/g, ' ').trim().slice(0, 80)
  let gpu = null
  if (process.platform === 'darwin' && process.arch === 'arm64') {
    gpu = cpu // Apple Silicon: the chip is the accelerator
  } else {
    const out = await run('nvidia-smi', ['--query-gpu=name,memory.total', '--format=csv,noheader'])
    const first = out.split('\n').map((l) => l.trim()).filter(Boolean)[0]
    if (first) gpu = first.replace(/\s+/g, ' ').slice(0, 80)
  }
  return {
    os: `${os.platform()} ${os.release()}`.slice(0, 60),
    arch: os.arch(),
    cpu,
    cores: cpus.length,
    ramGb: Math.round(os.totalmem() / 2 ** 30 * 10) / 10,
    gpu
  }
}

function validUrl (url) {
  try {
    const u = new URL(url)
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)
    return u.protocol === 'https:' || (u.protocol === 'http:' && local)
  } catch {
    return false
  }
}

export class Telemetry {
  constructor (hive) {
    this.hive = hive
    this.started = Date.now()
    this.hw = null
    this.model = { name: hive.cfg.modelName, sizeGb: null }
    this.perf = { tokPerSec: null, ts: 0 }
    this.last = { payload: null, sentAt: 0, status: null, error: null }
    this.receiptsSent = { upTo: 0, count: 0, at: 0, status: null }
    this.timers = []
  }

  async start () {
    this.hw = await hardware()
    try {
      const p = JSON.parse(fs.readFileSync(this.hive.paths.perf, 'utf8'))
      if (Number.isFinite(p.tokPerSec) && Number.isFinite(p.ts)) this.perf = { tokPerSec: p.tokPerSec, ts: p.ts }
    } catch {}
    const every = Math.max(1, this.hive.cfg.telemetry.intervalSec ?? HEARTBEAT_EVERY_MS / 1000) * 1000
    const first = setTimeout(() => { this.tick().catch(() => {}) }, Math.min(every, 15_000))
    const loop = setInterval(() => { this.tick().catch(() => {}) }, every)
    first.unref()
    loop.unref()
    this.timers.push(first, loop)
  }

  stop () {
    for (const t of this.timers) { clearTimeout(t); clearInterval(t) }
    this.timers = []
  }

  async tick () {
    await this.refreshModel()
    await this.benchmark()
    await this.beat()
  }

  /** Model name and file size. The file name or path is never reported. */
  async refreshModel () {
    const cfg = this.hive.cfg
    let sizeGb = null
    try {
      const res = await fetch(`${cfg.modelBaseUrl}/models`, { signal: AbortSignal.timeout(3000) })
      const size = (await res.json())?.data?.[0]?.meta?.size
      if (Number.isFinite(size) && size > 0) sizeGb = size / 1e9
    } catch {}
    if (sizeGb == null && cfg.modelPath) {
      try { sizeGb = fs.statSync(cfg.modelPath).size / 1e9 } catch {}
    }
    this.model = { name: String(cfg.modelName).slice(0, 60), sizeGb: sizeGb == null ? null : Math.round(sizeGb * 100) / 100 }
  }

  /** Tokens per second on a fixed short prompt. At start and then at most once a day. */
  async benchmark (force = false) {
    const cfg = this.hive.cfg
    if (cfg.telemetry.benchmark === false && !force) return
    if (!force && Date.now() - this.perf.ts < BENCH_MAX_AGE_MS && this.perf.tokPerSec != null) return
    if (this.hive.activeJobs > 0 || this.hive.userBusy()) return // never compete with real work
    if (!force && memoryIsShort()) return // a benchmark must never push a small computer into swapping
    try {
      const started = Date.now()
      const res = await fetch(`${cfg.modelBaseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal: AbortSignal.timeout(60_000),
        body: JSON.stringify({ model: cfg.modelName, messages: [{ role: 'user', content: BENCH_PROMPT }], temperature: 0, max_tokens: 64, stream: false, chat_template_kwargs: { enable_thinking: false } })
      })
      if (!res.ok) return
      const json = await res.json()
      const seconds = (Date.now() - started) / 1000
      const text = json?.choices?.[0]?.message?.content ?? ''
      const tokens = Number.isFinite(json?.usage?.completion_tokens) ? json.usage.completion_tokens : Math.ceil(text.length / 4)
      const rate = Number.isFinite(json?.timings?.predicted_per_second) ? json.timings.predicted_per_second : tokens / Math.max(seconds, 0.001)
      if (!(tokens > 0) || !Number.isFinite(rate)) return
      this.perf = { tokPerSec: Math.round(rate * 10) / 10, ts: Date.now() }
      fs.mkdirSync(path.dirname(this.hive.paths.perf), { recursive: true, mode: 0o700 })
      fs.writeFileSync(this.hive.paths.perf, JSON.stringify(this.perf), { mode: 0o600 })
      this.hive.log(`benchmark: ${this.perf.tokPerSec} tokens/s`)
    } catch {}
  }

  /** Exactly what a heartbeat contains, unsigned. */
  buildPayload () {
    const h = this.hive
    const s = h.status()
    return {
      v: 1,
      peerId: h.peerId,
      ts: Date.now(),
      version: h.version,
      name: h.cfg.hive.name || null,
      hive: { enabled: s.enabled, lend: s.lend, peers: s.peers, path: s.path },
      hw: this.hw,
      model: this.model,
      perf: { tokPerSec: this.perf.tokPerSec },
      load: { load1: Math.round(os.loadavg()[0] * 100) / 100, busy: s.busy },
      stats: { jobsServed: s.jobsServed, jobsAsked: s.jobsAsked, credits: s.credits, uptimeSec: Math.floor((Date.now() - this.started) / 1000) }
    }
  }

  async beat () {
    const t = this.hive.cfg.telemetry
    if (!t.enabled || !t.registryUrl) return false
    if (!validUrl(t.registryUrl)) {
      this.last.error = 'registry URL must be https (http only for localhost)'
      return false
    }
    const payload = await signObject(this.hive.privateKey, this.buildPayload())
    this.last = { payload, sentAt: Date.now(), status: null, error: null }
    try {
      const res = await fetch(`${t.registryUrl}/v1/heartbeat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'user-agent': `opencores-hive/${this.hive.version}` },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10_000)
      })
      this.last.status = res.status
      await res.arrayBuffer().catch(() => {})
    } catch (err) {
      // A code when there is one (ECONNREFUSED, ENOTFOUND, UND_ERR_CONNECT_TIMEOUT), else a readable
      // reason: "TypeError" alone told the user nothing (launch rehearsal, registry unreachable).
      this.last.error = String(err.cause?.code ?? (err.name === 'TimeoutError' || err.name === 'AbortError' ? 'timeout' : (err.cause?.message || err.message || err.name || 'error')))
    }
    if (t.shareReceipts) await this.shareReceipts().catch(() => {})
    return true
  }

  /**
   * A rolling sample of receipts for the network audit: up to 50 not sent before.
   * Receipts hold hashes and signatures only. Body: { peerId, ts, receipts, sig }.
   */
  async shareReceipts () {
    const t = this.hive.cfg.telemetry
    const receipts = this.hive.receipts.sample(this.receiptsSent.upTo, 50)
    if (receipts.length === 0) return
    const body = await signObject(this.hive.privateKey, { peerId: this.hive.peerId, ts: Date.now(), receipts })
    const res = await fetch(`${t.registryUrl}/v1/receipts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': `opencores-hive/${this.hive.version}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000)
    })
    await res.arrayBuffer().catch(() => {})
    this.receiptsSent = { upTo: res.ok ? receipts.at(-1).ts : this.receiptsSent.upTo, count: receipts.length, at: Date.now(), status: res.status }
  }

  view () {
    const t = this.hive.cfg.telemetry
    return {
      enabled: t.enabled,
      registryUrl: t.registryUrl,
      active: t.enabled && Boolean(t.registryUrl),
      intervalSec: Math.max(1, t.intervalSec ?? HEARTBEAT_EVERY_MS / 1000),
      lastSentAt: this.last.sentAt || null,
      lastStatus: this.last.status,
      lastError: this.last.error,
      shareReceipts: t.shareReceipts,
      lastReceipts: this.receiptsSent.at ? { count: this.receiptsSent.count, at: this.receiptsSent.at, status: this.receiptsSent.status } : null,
      payload: this.last.payload, // exactly the last body sent, or null if none was sent
      preview: this.hw ? this.buildPayload() : null // what the next one would contain (unsigned)
    }
  }
}
