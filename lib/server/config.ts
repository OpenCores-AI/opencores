import crypto from "node:crypto";
import fs from "node:fs";
import { configPath } from "./paths";

export type Config = {
  modelBaseUrl: string;
  modelName: string;
  modelPath: string;
  contextSize: number;
  apiKey: string;
  lock: { enabled: boolean; salt: string; hash: string };
  code: { timeoutSec: number; maxSteps: number };
  hive: {
    enabled: boolean;
    /** Let the agent send a question to the hive on its own when it is stuck. */
    askWhenStuck: boolean;
    controlPort: number;
    bootstrap: string[];
    [key: string]: unknown; // the hive daemon may keep its own fields here
  };
  maps: {
    /** A Protomaps planet .pmtiles URL. Empty means: the newest daily build on build.protomaps.com. */
    planetUrl: string;
    /** Refuse to download an area larger than this. */
    maxAreaGb: number;
  };
  /** Interface language, one of the codes in lib/i18n. Chosen at install. */
  lang: string;
  /** Read by the hive daemon, which sends the heartbeat. The app only shows and switches it. */
  telemetry: { enabled: boolean; registryUrl: string; explorerUrl: string; [key: string]: unknown };
  update: { auto: boolean; repoUrl: string; [key: string]: unknown };
  /** ISO country code for the emergency numbers card. Empty = guessed from the time zone. */
  emergencyCountry: string;
  /** The automatic lookup of local emergency information (see lib/server/local-info.ts). */
  localLookup: { auto: boolean; doneAt: number; place: string; notice: boolean };
  /** Low power mode, for long outages. Switched by scripts/lowpower.mjs. */
  lowPower?: boolean;
  /** Knowledge packs (folder names under packs/) the installer asked for; installed at the next start. */
  pendingPacks: string[];
  /** The versions of TERMS.md, USAGE_POLICY.md and DISCLAIMER.md the user accepted, and when (ISO date). Empty until accepted. */
  legal: { terms: string; usagePolicy: string; disclaimer: string; acceptedAt: string };
  /** Learning on this computer (learn/). The engine keeps its own settings; the app only records that it asked once. */
  learn: { asked: boolean };
  /** Answer-time checks (learn/answer.py, learn/library.py). Defaults follow the measurement in learn/RSI-RESULTS.md. */
  checks: { code: boolean; math: boolean; library: boolean };
  /**
   * Maths reasoning (learn/reasoning_budget.py, docs/MATHS-REASONING.md): on a message detected as a maths problem,
   * think with a fixed budget (extended 8,192 tokens, long 16,384, fast 4,096), a plan-first instruction, and "land" the answer
   * when the budget runs out. off: no special handling. The owner's default is extended.
   */
  mathsReasoning: MathsReasoning;
};

export type MathsReasoning = "extended" | "long" | "fast" | "off";
export const MATHS_MODES: MathsReasoning[] = ["extended", "long", "fast", "off"];

// Keep in sync with scripts/config.mjs (used by the CLI and the installer).
function defaults(): Config {
  return {
    modelBaseUrl: "http://127.0.0.1:8791/v1",
    modelName: "core",
    modelPath: "",
    contextSize: 16384,
    apiKey: newApiKey(),
    lock: { enabled: false, salt: "", hash: "" },
    code: { timeoutSec: 120, maxSteps: 12 },
    hive: { enabled: true, askWhenStuck: true, controlPort: 8792, bootstrap: [] },
    maps: { planetUrl: "", maxAreaGb: 10 },
    lang: "en",
    telemetry: { enabled: true, registryUrl: "", explorerUrl: "" },
    update: { auto: false, repoUrl: "" },
    emergencyCountry: "",
    pendingPacks: [],
    localLookup: { auto: true, doneAt: 0, place: "", notice: false },
    legal: { terms: "", usagePolicy: "", disclaimer: "", acceptedAt: "" },
    learn: { asked: false },
    checks: { code: true, math: false, library: false },
    mathsReasoning: "extended",
  };
}

export function newApiKey(): string {
  return "oc-" + crypto.randomBytes(24).toString("hex");
}

const clamp = (n: unknown, min: number, max: number, fallback: number) => {
  const v = Number(n);
  return Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;
};

export function loadConfig(): Config {
  const file = configPath();
  let raw: Partial<Config> = {};
  let exists = true;
  try {
    raw = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    exists = false;
  }
  const d = defaults();
  const cfg: Config = {
    ...d,
    ...raw,
    lock: { ...d.lock, ...(raw.lock || {}) },
    code: { ...d.code, ...(raw.code || {}) },
    hive: { ...d.hive, ...(raw.hive || {}) },
    maps: { ...d.maps, ...(raw.maps || {}) },
    telemetry: { ...d.telemetry, ...(raw.telemetry || {}) },
    update: { ...d.update, ...(raw.update || {}) },
    localLookup: { ...d.localLookup, ...(raw.localLookup || {}) },
    legal: { ...d.legal, ...(raw.legal && typeof raw.legal === "object" ? raw.legal : {}) },
    learn: { asked: raw.learn?.asked === true },
    checks: { ...d.checks, ...(raw.checks && typeof raw.checks === "object" ? raw.checks : {}) },
  };
  for (const k of ["terms", "usagePolicy", "disclaimer", "acceptedAt"] as const) cfg.legal[k] = String(cfg.legal[k] ?? "");
  if (typeof cfg.lang !== "string" || !cfg.lang) cfg.lang = "en";
  if (!MATHS_MODES.includes(cfg.mathsReasoning)) cfg.mathsReasoning = "extended";
  if (!Array.isArray(cfg.pendingPacks)) cfg.pendingPacks = [];
  cfg.maps.maxAreaGb = clamp(cfg.maps.maxAreaGb, 1, 500, 10);
  cfg.code.timeoutSec = clamp(cfg.code.timeoutSec, 10, 1800, 120);
  cfg.code.maxSteps = clamp(cfg.code.maxSteps, 1, 40, 12);
  cfg.hive.controlPort = clamp(cfg.hive.controlPort, 1, 65535, 8792);
  if (!Array.isArray(cfg.hive.bootstrap)) cfg.hive.bootstrap = [];
  // Persist on first run, or when the key was missing, so the key stays stable.
  if (!exists || !raw.apiKey) saveConfig(cfg);
  return cfg;
}

export function saveConfig(cfg: Config): void {
  const file = configPath();
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2) + "\n", { mode: 0o600 });
  fs.renameSync(tmp, file);
}

export function updateConfig(fn: (cfg: Config) => void): Config {
  const cfg = loadConfig();
  fn(cfg);
  saveConfig(cfg);
  return cfg;
}
