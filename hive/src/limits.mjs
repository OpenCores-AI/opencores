// Time limits for one peer job, used by both sides: the helper that runs it on its model and
// the asker that waits for it. Measured in the launch rehearsal (2026-11-16, LAUNCH-REHEARSAL.md):
// CPU-only e2-standard-2 nodes generated 3.8 to 4.0 tokens/s and read prompts at about 6 tokens/s.
//
//   stall     no new token for `jobStallSeconds` (60 s) once generation has started. A model that
//             writes at 0.5 tokens/s still shows progress every 2 s, so 60 s without a token means the
//             model server is stuck, swapping, or busy with its owner's own request.
//   first     before the first token there is no progress to see (the prompt is being read): the stall
//             limit plus the time the prompt takes to read at the slowest planned speed.
//   overall   30 s + prompt reading + `maxTokens` at `jobMinTokensPerSecond` (2 tokens/s, half the
//             rehearsal's speed), at least 120 s (the old fixed limit) and at most `jobMaxSeconds`
//             (540 s). 540 s plus the asker's 20 s margin stays under the 10 minutes a relay grants one
//             relayed connection (PEER_RELAY_LIMITS here; RELAY_DURATION_SEC=600 on the deployed origin,
//             opencores-bootstrap/deploy/origin-setup.sh), so
//             a job started on a fresh relayed connection finishes on it. The job itself never needs one
//             connection for its whole life: submitting, delivering and fetching are short streams that
//             dial again if a relayed link was replaced.
//
// The asker sends its deadline with the job; the helper uses whichever limit is earlier. When the
// helper stops a job it delivers {error: 'stalled' | 'timeout'} at once, so the asker learns it
// within seconds and answers with its own model.
export const JOB_LIMIT_DEFAULTS = Object.freeze({
  jobStallSeconds: 60,
  jobMaxSeconds: 540,
  jobMinTokensPerSecond: 2
})
export const MIN_JOB_SECONDS = 120
export const MAX_JOB_SECONDS = 600 // the relays' per-connection limit; config cannot go above it
export const ASK_MARGIN_SECONDS = 20 // submit, deliver or fetch, on top of the helper's limit
const BASE_SECONDS = 30
const CHARS_PER_TOKEN = 3 // generous: English is about 4, code and Spanish closer to 3
const PROMPT_SPEEDUP = 1.5 // prompt reading vs generation speed (rehearsal: about 6 vs 4 tokens/s)

/**
 * { overallMs, firstTokenMs, stallMs } for a prompt of `promptChars` characters and an answer of up to
 * `maxTokens` tokens. `cfg` is the daemon's `hive` config (any missing field takes its default).
 */
export function jobLimits ({ promptChars = 0, maxTokens = 512, cfg = {} } = {}) {
  const tps = positive(cfg.jobMinTokensPerSecond, JOB_LIMIT_DEFAULTS.jobMinTokensPerSecond)
  const maxSec = Math.min(MAX_JOB_SECONDS, positive(cfg.jobMaxSeconds, JOB_LIMIT_DEFAULTS.jobMaxSeconds))
  const stallSec = Math.min(maxSec, positive(cfg.jobStallSeconds, JOB_LIMIT_DEFAULTS.jobStallSeconds))
  const promptSec = Math.ceil(Math.max(0, promptChars) / CHARS_PER_TOKEN) / (tps * PROMPT_SPEEDUP)
  const wanted = BASE_SECONDS + promptSec + Math.max(1, maxTokens) / tps
  const overallSec = Math.min(maxSec, Math.max(Math.min(MIN_JOB_SECONDS, maxSec), wanted))
  return {
    overallMs: Math.round(overallSec * 1000),
    firstTokenMs: Math.round(Math.min(overallSec, stallSec + promptSec) * 1000),
    stallMs: Math.round(stallSec * 1000)
  }
}

function positive (v, fallback) {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : fallback
}
