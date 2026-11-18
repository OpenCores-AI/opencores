import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { loadConfig } from "./config";
import { homeDir } from "./paths";

// The bridge to the learning engine (learn/, a Python program). The app never imports it: it runs
// `python3 -m learn --json <command>` in the app folder and reads one JSON object from stdout.
// learn/APP-INTEGRATION.md lists the commands and their output.

const python = () => process.env.OPENCORES_PYTHON || "python3";
const appDir = () => /*turbopackIgnore: true*/ process.cwd();
export const learnDir = () => path.join(homeDir(), "learn");

function env(): NodeJS.ProcessEnv {
  return { ...process.env, OPENCORES_HOME: homeDir() };
}

export type LearnResult<T> = { code: number; data: T | null; noPython?: boolean };

/** Runs one engine command and returns its JSON. code -1 with noPython when python3 cannot be started. */
export function learn<T = Record<string, unknown>>(args: string[], timeoutMs = 60_000): Promise<LearnResult<T>> {
  return new Promise((resolve) => {
    execFile(python(), ["-m", "learn", "--json", ...args], { cwd: appDir(), env: env(), timeout: timeoutMs, maxBuffer: 8 << 20 }, (err, stdout) => {
      const missing = !!err && (err as NodeJS.ErrnoException).code === "ENOENT";
      let data: T | null = null;
      const last = String(stdout || "").trim().split("\n").pop() || "";
      try {
        data = last ? (JSON.parse(last) as T) : null;
      } catch {}
      const code = err ? (typeof (err as { code?: unknown }).code === "number" ? Number((err as { code: number }).code) : -1) : 0;
      resolve({ code, data, noPython: missing || undefined });
    });
  });
}

/** Starts an engine command in the background (a learning run, the tools setup). It outlives the request. */
export function learnDetached(args: string[]): boolean {
  try {
    fs.mkdirSync(learnDir(), { recursive: true, mode: 0o700 });
    const out = fs.openSync(path.join(learnDir(), "app-runs.log"), "a");
    const child = spawn(python(), ["-m", "learn", "--json", ...args], { cwd: appDir(), env: env(), detached: true, stdio: ["ignore", out, out] });
    child.on("error", () => {});
    child.unref();
    fs.closeSync(out);
    return true;
  } catch {
    return false;
  }
}

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return null;
  }
}

/** Set while the engine has stopped the model server for training or testing (handover.json). Read directly, no Python. */
export function handover(): { since: number; reason: string } | null {
  const h = readJson<{ pid?: number; since?: number; reason?: string }>(path.join(learnDir(), "handover.json"));
  return h ? { since: Number(h.since) || 0, reason: String(h.reason || "") } : null;
}

/** Shared learning switches (learn/share/settings.json, written by the engine): any of them on. */
function sharingSwitchedOn(): boolean {
  const s = readJson<{ share?: boolean; receive?: Record<string, boolean> }>(path.join(learnDir(), "share", "settings.json"));
  return !!s && (s.share === true || Object.values(s.receive || {}).some((v) => v === true));
}

/** A version received from another computer is waiting for this computer's own tests. */
function receivedWaiting(): boolean {
  const dir = path.join(learnDir(), "share");
  try {
    if (fs.readdirSync(path.join(dir, "received")).length > 0) return true;
  } catch {}
  try {
    return fs.readdirSync(path.join(dir, "inbox")).some((id) => readJson<{ state?: string }>(path.join(dir, "inbox", id, "state.json"))?.state === "complete");
  } catch {
    return false;
  }
}

/** Contribution (learn/contribute.py, CONTRIBUTION.md): on only after the user said yes, or a deletion request still to send. */
function contributionPending(): boolean {
  const dir = path.join(homeDir(), "contribute");
  return readJson<{ on?: boolean }>(path.join(dir, "settings.json"))?.on === true || readJson<{ deletion_pending?: boolean }>(path.join(dir, "state.json"))?.deletion_pending === true;
}

/** The engine's own on/off switch, read from its settings file. */
export const learningEnabled = () => readJson<{ enabled?: boolean }>(path.join(learnDir(), "settings.json"))?.enabled === true;

function lockHeld(): boolean {
  const pid = Number(fs.existsSync(path.join(learnDir(), "lock")) ? fs.readFileSync(path.join(learnDir(), "lock"), "utf8").trim() : 0);
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

// The schedule lives in the Next server process, like the task scheduler (globalThis survives module copies).
const g = globalThis as unknown as { __ocLearnTimer?: NodeJS.Timeout };
const EVERY = Number(process.env.OPENCORES_LEARN_EVERY_MS || 10 * 60_000);

/**
 * At start: give the model back if a killed engine left it stopped, and install the learning pack that
 * matches the configured model. Then, every 10 minutes, start a learning run when learning is on and
 * low power mode is off. The engine checks everything else itself (power, idle, limits) and holds a lock.
 */
export function scheduleLearning(): void {
  learn(["recover"], 30_000).catch(() => {});
  learn(["pack", "auto"], 60_000).catch(() => {});
  if (sharingSwitchedOn()) learn(["share", "sync"], 120_000).catch(() => {});
  if (g.__ocLearnTimer) clearInterval(g.__ocLearnTimer);
  g.__ocLearnTimer = setInterval(async () => {
    // Shared learning: identity and outbox for the hive daemon, revocations (a revoked version is rolled
    // back here), and versions received from other computers, which are tested before a new round starts.
    if (sharingSwitchedOn()) await learn(["share", "sync"], 120_000).catch(() => {});
    // Contribution: queue newly verified exercises and send a batch when enough wait (backoff in the engine).
    if (contributionPending()) await learn(["contribute", "tick"], 120_000).catch(() => {});
    if (loadConfig().lowPower || lockHeld()) return;
    if (receivedWaiting()) learnDetached(["receive", "run"]);
    else if (learningEnabled()) learnDetached(["run"]);
  }, EVERY);
  g.__ocLearnTimer.unref?.();
}

/**
 * Runs one engine command with a JSON object on stdin and returns its JSON (used by the answer-time checks in
 * agent.ts: `answer code|math|library`). Never rejects: a failure gives {code != 0, data: null}. The child is
 * killed when the signal aborts or after timeoutMs.
 */
export function learnWithInput<T = Record<string, unknown>>(args: string[], input: unknown, timeoutMs = 300_000, signal?: AbortSignal): Promise<LearnResult<T>> {
  return new Promise((resolve) => {
    let out = "";
    let settled = false;
    const child = spawn(python(), ["-m", "learn", "--json", ...args], { cwd: appDir(), env: env(), stdio: ["pipe", "pipe", "ignore"] });
    const finish = (code: number, noPython?: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", kill);
      let data: T | null = null;
      try {
        const last = out.trim().split("\n").pop() || "";
        data = last ? (JSON.parse(last) as T) : null;
      } catch {}
      resolve({ code, data, noPython });
    };
    const kill = () => {
      child.kill("SIGKILL");
      finish(-1);
    };
    const timer = setTimeout(kill, timeoutMs);
    signal?.addEventListener("abort", kill);
    child.stdout.on("data", (b: Buffer) => {
      if (out.length < 4 << 20) out += b.toString("utf8");
    });
    child.on("error", (err) => finish(-1, (err as NodeJS.ErrnoException).code === "ENOENT" || undefined));
    child.on("close", (code) => finish(code ?? -1));
    child.stdin.on("error", () => {});
    child.stdin.end(JSON.stringify(input));
  });
}
