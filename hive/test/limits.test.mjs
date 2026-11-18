// Peer job time limits (src/limits.mjs). Found in the launch rehearsal: a fixed 120 s limit cut jobs on
// CPU-only machines writing about 4 tokens per second.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { loadConfig } from '../src/config.mjs'
import { JOB_LIMIT_DEFAULTS, MAX_JOB_SECONDS, MIN_JOB_SECONDS, jobLimits } from '../src/limits.mjs'
import { PEER_RELAY_LIMITS } from '../src/protocol.mjs'

test('defaults: 60 s without progress, overall scaled by the answer length between 120 s and 540 s', () => {
  assert.deepEqual({ ...JOB_LIMIT_DEFAULTS }, { jobStallSeconds: 60, jobMaxSeconds: 540, jobMinTokensPerSecond: 2 })
  // A short prompt and a 512-token answer: 30 s + 100 prompt tokens at 3/s + 512 tokens at 2/s.
  const mid = jobLimits({ promptChars: 300, maxTokens: 512 })
  assert.equal(mid.overallMs, Math.round((30 + 100 / 3 + 256) * 1000))
  assert.equal(mid.firstTokenMs, Math.round((60 + 100 / 3) * 1000))
  assert.equal(mid.stallMs, 60_000)
  // The longer the requested answer, the longer the limit, up to the cap.
  assert.ok(jobLimits({ promptChars: 300, maxTokens: 256 }).overallMs < mid.overallMs)
  assert.equal(jobLimits({ promptChars: 300, maxTokens: 1024 }).overallMs, 540_000)
  // A small job (a spot check) keeps the old 120 s as its floor.
  assert.equal(jobLimits({ promptChars: 60, maxTokens: 32 }).overallMs, MIN_JOB_SECONDS * 1000)
  // The rehearsal's 4 tokens/s node writes 1024 tokens from a 4000-character prompt in about
  // 1000 / 6 + 1024 / 4 = 423 s: inside the default cap.
  assert.ok(1000 / 6 + 1024 / 4 < jobLimits({ promptChars: 4000, maxTokens: 1024 }).overallMs / 1000)
})

test('a job plus the asker margin fits in one relayed connection', () => {
  assert.equal(MAX_JOB_SECONDS * 1000, PEER_RELAY_LIMITS.durationMs)
  assert.ok(JOB_LIMIT_DEFAULTS.jobMaxSeconds + 20 <= MAX_JOB_SECONDS)
})

test('the limits are configurable and bounded', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-limits-'))
  const load = (hive) => {
    fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ hive }))
    return loadConfig(home).hive
  }
  try {
    const own = load({ jobStallSeconds: 120, jobMaxSeconds: 600, jobMinTokensPerSecond: 0.5 })
    assert.deepEqual([own.jobStallSeconds, own.jobMaxSeconds, own.jobMinTokensPerSecond], [120, 600, 0.5])
    const l = jobLimits({ promptChars: 300, maxTokens: 512, cfg: own })
    assert.deepEqual([l.stallMs, l.overallMs], [120_000, 600_000])
    // Out of range or wrong type: the default. Never above the relays' 600 s.
    const bad = load({ jobStallSeconds: 0, jobMaxSeconds: 9999, jobMinTokensPerSecond: 'fast' })
    assert.deepEqual([bad.jobStallSeconds, bad.jobMaxSeconds, bad.jobMinTokensPerSecond], [60, 540, 2])
    assert.ok(jobLimits({ maxTokens: 1024, cfg: { jobMaxSeconds: 5000 } }).overallMs <= MAX_JOB_SECONDS * 1000)
    // Small values (tests, impatient owners) are honoured, the floor never exceeds the cap.
    assert.equal(jobLimits({ maxTokens: 1024, cfg: { jobMaxSeconds: 2 } }).overallMs, 2000)
  } finally {
    fs.rmSync(home, { recursive: true, force: true })
  }
})
