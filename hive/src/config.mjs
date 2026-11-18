// Paths and config.json handling for the hive daemon.
// The config file is shared with the OpenCores app, so every write re-reads the
// file first and only touches the `hive` fields it was asked to change.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DEFAULT_BOOTSTRAP, DEFAULT_REGISTRY_URL } from './constants.mjs'
import { JOB_LIMIT_DEFAULTS, MAX_JOB_SECONDS } from './limits.mjs'

export { DEFAULT_BOOTSTRAP }

export const DEFAULTS = Object.freeze({
  modelBaseUrl: 'http://127.0.0.1:8791/v1',
  modelName: 'core',
  hive: Object.freeze({
    enabled: true,
    lend: true,
    bootstrap: [],
    listenPort: 8793,
    controlPort: 8792,
    // Extras, all optional. Not part of the app contract.
    mdns: true, // local network discovery
    relay: true, // reserve a slot on relays among connected peers so peers behind NAT can be reached
    directListen: true, // false = open no TCP port; reachable only through a relay
    announce: [], // extra multiaddrs to announce (for example a forwarded public port)
    wsPort: 0, // 0 = do not listen on WebSockets (dialing ws addresses always works)
    idleSeconds: 60, // how long after POST /busy the machine counts as in use
    idleLoadCheck: true, // refuse peer jobs while 1-minute load average >= CPU count
    rateLimitPerMinute: 6, // peer jobs accepted per remote peer per minute
    maxPeers: 32, // stop dialing discovered peers above this many connections
    name: '', // user-chosen tag, 3-24 chars, shown to friends and in the explorer
    serveRelay: true, // when publicly reachable, act as a limited relay for others
    reachability: 'auto', // 'auto' (AutoNAT decides) | 'public' | 'private'
    upnp: true, // ask the home router for a port mapping (UPnP / NAT-PMP)
    spotCheckRate: 0.1, // share of asks that also carry a checkable test job
    scrub: true, // replace obvious personal data in outgoing prompts
    learnUploadKBps: 4096, // shared learning: upload pace for adapter chunks, all peers together
    // Peer job time limits (src/limits.mjs): no new token for this long stops a job; the overall cap scales
    // with the prompt and the answer length at this slowest planned speed, up to jobMaxSeconds.
    ...JOB_LIMIT_DEFAULTS
  }),
  telemetry: Object.freeze({ enabled: true, registryUrl: DEFAULT_REGISTRY_URL, shareReceipts: true }),
  update: Object.freeze({ repoUrl: '', auto: false }),
  ledger: Object.freeze({ backend: 'local' }),
  plan: 'free'
})

export function homeDir () {
  return process.env.OPENCORES_HOME || path.join(os.homedir(), '.opencores')
}

export function paths (home = homeDir()) {
  return {
    home,
    config: path.join(home, 'config.json'),
    hiveDir: path.join(home, 'hive'),
    identity: path.join(home, 'hive', 'identity.key'),
    ledger: path.join(home, 'hive', 'ledger.jsonl'),
    receipts: path.join(home, 'hive', 'receipts.jsonl'),
    reputation: path.join(home, 'hive', 'reputation.json'),
    social: path.join(home, 'hive', 'social.json'),
    signedDocs: path.join(home, 'hive', 'signed-docs.json'),
    perf: path.join(home, 'hive', 'perf.json'),
    pid: path.join(home, 'hive.pid'),
    logDir: path.join(home, 'logs')
  }
}

function isObject (v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

/**
 * Read config.json as it is on disk.
 * Returns {} when the file does not exist. Throws when it exists but is not a
 * JSON object, so callers never overwrite a file they could not understand.
 */
export function readRawConfig (home = homeDir()) {
  let text
  try {
    text = fs.readFileSync(paths(home).config, 'utf8')
  } catch (err) {
    if (err.code === 'ENOENT') return {}
    throw err
  }
  if (text.trim() === '') return {}
  const parsed = JSON.parse(text)
  if (!isObject(parsed)) throw new Error('config.json is not a JSON object')
  return parsed
}

function bool (v, fallback) {
  return typeof v === 'boolean' ? v : fallback
}

function int (v, fallback, min, max) {
  const n = Number(v)
  if (!Number.isInteger(n) || n < min || n > max) return fallback
  return n
}

function num (v, fallback, min, max) {
  const n = Number(v)
  return typeof v === 'number' && Number.isFinite(n) && n >= min && n <= max ? n : fallback
}

/** Config with defaults applied. Never throws: a broken file gives the defaults. */
export function loadConfig (home = homeDir()) {
  let raw = {}
  let error = null
  try {
    raw = readRawConfig(home)
  } catch (err) {
    error = err
  }
  const h = isObject(raw.hive) ? raw.hive : {}
  const d = DEFAULTS.hive
  const t = isObject(raw.telemetry) ? raw.telemetry : {}
  const u = isObject(raw.update) ? raw.update : {}
  const l = isObject(raw.ledger) ? raw.ledger : {}
  const rate = Number(h.spotCheckRate)
  return {
    error,
    telemetry: {
      enabled: bool(t.enabled, DEFAULTS.telemetry.enabled),
      // An empty registryUrl means the built-in registry: the app and the installer write "" as a
      // placeholder. `telemetry.defaultRegistry: false` (tests, private networks) means none at all.
      registryUrl: (typeof t.registryUrl === 'string' && t.registryUrl.trim() ? t.registryUrl.trim() : t.defaultRegistry === false ? '' : DEFAULTS.telemetry.registryUrl).replace(/\/+$/, ''),
      // Extras for tests: heartbeat period and whether the capacity benchmark runs.
      intervalSec: int(t.intervalSec, 300, 1, 86400),
      benchmark: bool(t.benchmark, true),
      // Send a rolling sample of receipts (hashes and signatures only) with the heartbeat.
      shareReceipts: bool(t.shareReceipts, true)
    },
    update: { repoUrl: typeof u.repoUrl === 'string' ? u.repoUrl.replace(/\/+$/, '') : '', auto: bool(u.auto, false) },
    ledger: { backend: typeof l.backend === 'string' ? l.backend : 'local' },
    plan: raw.plan === 'pro' ? 'pro' : 'free',
    // Optional hints about the model file; whichever the app happens to write.
    modelPath: [raw.modelPath, raw.modelFile, raw.model?.path].find((x) => typeof x === 'string' && x) ?? '',
    modelBaseUrl: (typeof raw.modelBaseUrl === 'string' && raw.modelBaseUrl ? raw.modelBaseUrl : DEFAULTS.modelBaseUrl).replace(/\/+$/, ''),
    modelName: typeof raw.modelName === 'string' && raw.modelName ? raw.modelName : DEFAULTS.modelName,
    hive: {
      enabled: bool(h.enabled, d.enabled),
      lend: bool(h.lend, d.lend),
      // A non-empty `hive.bootstrap` replaces the built-in list. An empty one means the built-in list:
      // the app and the installer write [] as a placeholder, and before launch [] was the built-in list,
      // so it never meant "no server". `hive.defaultBootstrap: false` means none (tests, LAN-only use).
      bootstrap: bootstrapList(h),
      listenPort: int(h.listenPort, d.listenPort, 0, 65535),
      controlPort: int(h.controlPort, d.controlPort, 0, 65535),
      mdns: bool(h.mdns, d.mdns),
      relay: bool(h.relay, d.relay),
      directListen: bool(h.directListen, d.directListen),
      announce: Array.isArray(h.announce) ? h.announce.filter((s) => typeof s === 'string' && s.startsWith('/')).slice(0, 8) : [],
      wsPort: int(h.wsPort, d.wsPort, 0, 65535),
      idleSeconds: int(h.idleSeconds, d.idleSeconds, 0, 86400),
      idleLoadCheck: bool(h.idleLoadCheck, d.idleLoadCheck),
      rateLimitPerMinute: int(h.rateLimitPerMinute, d.rateLimitPerMinute, 1, 10000),
      maxPeers: int(h.maxPeers, d.maxPeers, 1, 1000),
      name: validName(h.name) ? h.name.trim() : '',
      serveRelay: bool(h.serveRelay, d.serveRelay),
      reachability: ['auto', 'public', 'private'].includes(h.reachability) ? h.reachability : 'auto',
      upnp: bool(h.upnp, d.upnp),
      spotCheckRate: Number.isFinite(rate) && rate >= 0 && rate <= 1 ? rate : d.spotCheckRate,
      scrub: bool(h.scrub, d.scrub),
      learnUploadKBps: int(h.learnUploadKBps, d.learnUploadKBps, 1, 1_000_000),
      jobStallSeconds: int(h.jobStallSeconds, d.jobStallSeconds, 1, MAX_JOB_SECONDS),
      jobMaxSeconds: int(h.jobMaxSeconds, d.jobMaxSeconds, 1, MAX_JOB_SECONDS),
      jobMinTokensPerSecond: num(h.jobMinTokensPerSecond, d.jobMinTokensPerSecond, 0.1, 1000)
    }
  }
}

function bootstrapList (h) {
  const own = Array.isArray(h.bootstrap) ? h.bootstrap.filter((s) => typeof s === 'string' && s.startsWith('/')) : []
  if (own.length > 0) return own
  return h.defaultBootstrap === false ? [] : [...DEFAULT_BOOTSTRAP]
}

/** A node name: 3 to 24 characters; letters, digits, space, dot, dash, underscore. */
export function validName (name) {
  return typeof name === 'string' && /^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,22}[\p{L}\p{N}]$/u.test(name.trim())
}

/**
 * Merge `patch` into the `hive` object of config.json and write it atomically
 * (temp file in the same directory, then rename). Every other field is kept.
 */
export function updateHiveConfig (patch, home = homeDir()) {
  return updateConfigSection('hive', patch, home)
}

/** Same, for any top-level object section (hive, telemetry, update). */
export function updateConfigSection (section, patch, home = homeDir()) {
  const p = paths(home)
  const raw = readRawConfig(home) // throws on an unreadable file: do not clobber it
  raw[section] = { ...(isObject(raw[section]) ? raw[section] : {}), ...patch }
  fs.mkdirSync(home, { recursive: true })
  let mode = 0o600
  try {
    mode = fs.statSync(p.config).mode & 0o777
  } catch {}
  const tmp = path.join(home, `.config.json.${process.pid}.${Date.now()}.tmp`)
  try {
    fs.writeFileSync(tmp, JSON.stringify(raw, null, 2) + '\n', { mode })
    fs.renameSync(tmp, p.config)
  } catch (err) {
    try { fs.unlinkSync(tmp) } catch {}
    throw err
  }
  return raw
}

export function configMtime (home = homeDir()) {
  try {
    return fs.statSync(paths(home).config).mtimeMs
  } catch {
    return 0
  }
}
