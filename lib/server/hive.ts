import { loadConfig } from "./config";

// Client for the hive daemon's local control API. The daemon itself lives in hive/.

export type HiveAnswer = {
  peer: string;
  text: string;
  ms: number;
  valid: boolean;
  /** Code from this answer ran successfully on this computer. */
  verified?: boolean;
  /** Code from this answer was run on this computer and failed. */
  rejected?: boolean;
};
export type HiveStatus = {
  enabled: boolean;
  lend: boolean;
  peerId: string;
  peers: number;
  listenAddrs: string[];
  jobsAsked: number;
  jobsServed: number;
  credits: number;
  version: string;
};
export type Redaction = { type: string; placeholder?: string; count: number };
type Job = {
  id: string;
  status: "pending" | "done" | "failed";
  asked: number;
  answers: HiveAnswer[];
  error?: string;
  sentPrompt?: string;
  refused?: { peer: string; error: string }[];
};

/** Peer errors that mean "too slow": no new token within the stall limit, or over the job's limit. */
const TOO_SLOW = new Set(["stalled", "timeout"]);
/** The longest the daemon waits for one question (its MAX_ASK_TIMEOUT_SEC, the relays' 10 minutes). */
const MAX_ASK_SEC = 600;

export const HIVE_DOWN = "Hive is not running";

export async function hiveFetch(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<Response> {
  const base = `http://127.0.0.1:${loadConfig().hive.controlPort}`;
  const timeout = AbortSignal.timeout(5000);
  return fetch(base + path, {
    method: init.method || "GET",
    headers: init.body !== undefined ? { "content-type": "application/json" } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
  });
}

/** The daemon's status, or null when it is not reachable. */
export async function hiveStatus(): Promise<HiveStatus | null> {
  try {
    const res = await hiveFetch("/status");
    return res.ok ? ((await res.json()) as HiveStatus) : null;
  } catch {
    return null;
  }
}

/** True when the user has the hive on and the daemon answers and reports itself enabled. */
export async function hiveUsable(): Promise<boolean> {
  const cfg = loadConfig();
  if (!cfg.hive.enabled || cfg.lowPower) return false; // low power mode never asks the hive
  return (await hiveStatus())?.enabled === true;
}

/**
 * Sends one question to peers and waits for the job to finish. onUpdate is called whenever
 * more answers have arrived. Never throws: problems come back in `error`. `sent` is the text
 * that actually left this computer (the daemon may have redacted parts of the prompt) and
 * `redactions` says what it replaced. `timedOut` counts the peers that did not finish in time
 * (no progress, or over their limit; hive/src/limits.mjs). Without `timeoutSec` the daemon picks
 * the wait from the question and answer length, so a slow machine is not cut at a fixed limit.
 */
export async function askHive(
  prompt: string,
  opts: { signal?: AbortSignal; onUpdate?: (answers: HiveAnswer[]) => void; onSent?: (info: { id: string; redactions: Redaction[] }) => void; timeoutSec?: number } = {}
): Promise<{ id?: string; answers: HiveAnswer[]; error?: string; redactions: Redaction[]; sent: string; timedOut?: number }> {
  let answers: HiveAnswer[] = [];
  let redactions: Redaction[] = [];
  let sent = prompt;
  let id: string | undefined;
  let timedOut = 0;
  const out = (error?: string) => ({ id, answers, redactions, sent, ...(timedOut ? { timedOut } : {}), ...(error ? { error } : {}) });
  try {
    const ask: Record<string, unknown> = { prompt, peers: 3, maxTokens: 1024 };
    if (opts.timeoutSec) ask.timeoutSec = opts.timeoutSec;
    const res = await hiveFetch("/ask", { method: "POST", body: ask, signal: opts.signal });
    if (!res.ok) return out(`The hive refused the question (HTTP ${res.status})`);
    const started = (await res.json()) as { id: string; redactions?: Redaction[]; deadline?: number };
    id = started.id;
    if (Array.isArray(started.redactions))
      redactions = started.redactions.filter((r) => r && typeof r.type === "string").map((r) => ({ type: r.type, placeholder: r.placeholder, count: Number(r.count) || 1 }));
    opts.onSent?.({ id, redactions });
    // The daemon's own deadline (older daemons: the longest it may wait), plus time to collect the result.
    const daemonDeadline = Number(started.deadline);
    const deadline =
      (Number.isFinite(daemonDeadline) && daemonDeadline > Date.now()
        ? Math.min(daemonDeadline, Date.now() + MAX_ASK_SEC * 1000)
        : Date.now() + (opts.timeoutSec ?? MAX_ASK_SEC) * 1000) + 10_000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 500));
      if (opts.signal?.aborted) return out("Stopped");
      const poll = await hiveFetch(`/jobs/${encodeURIComponent(id)}`, { signal: opts.signal });
      if (!poll.ok) return out(`The hive lost the question (HTTP ${poll.status})`);
      const job = (await poll.json()) as Job;
      if (typeof job.sentPrompt === "string" && job.sentPrompt) sent = job.sentPrompt;
      if (Array.isArray(job.refused)) timedOut = job.refused.filter((r) => r && TOO_SLOW.has(String(r.error))).length;
      const next = (job.answers || []).map((a) => ({ peer: String(a.peer), text: String(a.text ?? ""), ms: Number(a.ms) || 0, valid: a.valid === true }));
      if (next.length !== answers.length) {
        answers = next;
        opts.onUpdate?.(answers);
      }
      if (job.status === "done") return out();
      if (job.status === "failed") return out(job.error || "The hive could not answer");
    }
    return out("The hive did not answer in time");
  } catch {
    return out(opts.signal?.aborted ? "Stopped" : HIVE_DOWN);
  }
}

/** Tells the daemon whether a peer's answer held up when its code was run here. Best effort. */
export function hiveVerdict(jobId: string, peer: string, accepted: boolean, reason: string) {
  hiveFetch(`/jobs/${encodeURIComponent(jobId)}/verdict`, { method: "POST", body: { peer, accepted, reason } })
    .then((r) => r.body?.cancel())
    .catch(() => {});
}

/** Tells the daemon the user is using the model now, so lending to peers yields. Best effort. */
export function hiveBusy() {
  if (!loadConfig().hive.enabled) return;
  hiveFetch("/busy", { method: "POST", body: {} })
    .then((r) => r.body?.cancel())
    .catch(() => {});
}
