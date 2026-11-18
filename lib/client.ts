// Types and helpers shared by client components.
import type { Key, Vars } from "@/lib/i18n";

export type Step = {
  type: "search" | "fetch" | "python";
  label: string;
  input: string;
  output?: string;
  error?: boolean;
  startedAt?: number;
  ms?: number;
};
export type HiveAnswer = { peer: string; text: string; ms: number; valid: boolean; verified?: boolean; rejected?: boolean };
export type HiveNote = {
  reason: "user" | "stuck" | "check";
  sent: string;
  answers: HiveAnswer[];
  error?: string;
  pending?: boolean;
  redactions?: { type: string; count: number }[];
  /** Peers that did not finish in time; the answer went on without them. */
  timedOut?: number;
};
export type Source = { chunkId: string; title: string; heading: string; collection: string; images?: { src: string; alt: string; credit?: string }[] };
export type Effort = "quick" | "think" | "deep";
export type Meta = {
  effort?: Effort;
  effortReason?: string;
  plan?: string;
  thinkingMs?: number;
  hive?: HiveNote[];
  notes?: string[];
  skills?: { id: string; name: string; auto: boolean }[];
  sources?: Source[];
  run?: number;
  /** A fixed safety notice shown under the answer, stored with it. */
  notice?: string;
  /** The maths reasoning budget, when it was used for this answer (lib/server/agent.ts). */
  maths?: MathsNote;
};
export type MathsNote = {
  mode: "extended" | "long" | "fast";
  budget: number;
  startedAt?: number;
  tokens?: number;
  landed?: boolean;
  ms?: number;
  dropped?: number;
  capped?: boolean;
  next?: number;
  canContinue?: boolean;
  continued?: boolean;
};
export type Project = { id: string; name: string; system_prompt: string; pinned: number; collectionIds?: string[] };
export type Chat = {
  id: string;
  project_id: string | null;
  title: string;
  unread: number;
  pinned: number;
  task_id: string | null;
  kind: "chat" | "task" | "skill-builder";
  updated_at: number;
};
export type Message = { id: string; role: "user" | "assistant"; content: string; steps: Step[]; meta: Meta; created_at: number };
export type Task = {
  id: string;
  title: string;
  cron: string;
  prompt: string;
  archived: number;
  chat_id: string;
  last_run_at: number | null;
  last_status: string | null;
  next_run: number | null;
  running: boolean;
  unread: number;
};
export type TaskBrief = { id: string; chat_id: string; title: string; archived: number; running: boolean };
export type PageType = "html" | "markdown" | "svg" | "mermaid";
export type Page = { id: string; title: string; type: PageType; chat_id: string | null; updated_at: number; versions: number };
export type PageVersion = { id: string; version: number; content: string; created_at: number };
export type Skill = { id: string; name: string; description: string; body: string; enabled: number; pack?: string | null; files: { name: string; content: string }[] };
export type MemoryNote = { id: string; text: string; enabled: number };
export type Collection = {
  id: string;
  name: string;
  description: string;
  global: number;
  readonly: number;
  pack: { name: string; version: string; description?: string; license?: string } | null;
  documents: number;
  chunks: number;
  /** What to show next to this collection's content (packs, the automatic local lookup). */
  notice?: { kind: "safety" | "pack" | "local" | null; texts: string[] };
};
export type Settings = {
  modelBaseUrl: string;
  modelName: string;
  /** The model file in use; `upgrade` when it is an earlier default (lib/server/models.ts). */
  model: { file: string; family: string | null; recommended: boolean; upgrade: { file: string; sizeGb: number; url: string } | null };
  apiKey: string;
  apiBaseUrl: string;
  lockEnabled: boolean;
  codeTimeoutSec: number;
  codeMaxSteps: number;
  hiveEnabled: boolean;
  hiveAskWhenStuck: boolean;
  hiveBootstrap: string[];
  hiveControlPort: number;
  mapsPlanetUrl: string;
  mapsMaxAreaGb: number;
  lang: string;
  telemetryEnabled: boolean;
  telemetryExplorerUrl: string;
  updateAuto: boolean;
  emergencyCountry: string;
  localLookupAuto: boolean;
  lowPower: boolean;
  mathsReasoning: "extended" | "long" | "fast" | "off";
  mathsLong: { full: boolean; ram: number; context: number; budget: number; fullFromGib: number };
  modelContext: number;
  modelRestart?: { context: number };
  dataDir: string;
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
  name?: string;
  path?: string | null;
  reachable?: boolean;
};
export type Friend = { peerId: string; name: string; state: "friend" | "incoming" | "outgoing" | "blocked"; online: boolean; lastSeen: number | null; learnTrusted?: boolean };
export type FriendMessage = { id: string; peer: string; dir: "in" | "out"; text: string; ts: number; status: "queued" | "delivered" | "failed" | "expired" };

/** JSON fetch against the app's own API. A 401 means the app got locked: reload to show the unlock screen. */
export async function api<T>(path: string, init: { method?: string; body?: unknown; raw?: BodyInit; type?: string } = {}): Promise<T> {
  const res = await fetch(path, {
    method: init.method || "GET",
    headers: init.raw !== undefined ? { "content-type": init.type || "application/octet-stream" } : init.body !== undefined ? { "content-type": "application/json" } : undefined,
    body: init.raw !== undefined ? init.raw : init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  if (res.status === 401) {
    window.location.reload();
    throw new Error("Locked");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data as T;
}

export type EffortSetting = Effort | "auto";
export type SendOptions = {
  content?: string;
  research: boolean;
  code: boolean;
  page?: boolean;
  diagram?: boolean;
  hive?: boolean;
  effort?: EffortSetting;
  skillIds?: string[];
  regenerate?: boolean;
  /** "Keep thinking" after a landed maths answer. */
  continueMaths?: boolean;
};

// A message typed on the "new chat" screen, handed to the chat page once the chat exists.
let pending: { chatId: string; options: SendOptions } | null = null;
export const setPendingSend = (chatId: string, options: SendOptions) => {
  pending = { chatId, options };
};
export function takePendingSend(chatId: string): SendOptions | null {
  if (pending?.chatId !== chatId) return null;
  const { options } = pending;
  pending = null;
  return options;
}

// Dates and numbers follow the interface language (set by the i18n provider).
let locale: string | undefined;
export const setLocale = (lang: string) => {
  locale = lang;
};

export function formatTime(ms: number | null | undefined): string {
  if (!ms) return "-";
  return new Date(ms).toLocaleString(locale, { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const unit = (n: number, u: "second" | "minute") => {
    try {
      return new Intl.NumberFormat(locale, { style: "unit", unit: u, unitDisplay: "narrow" }).format(n);
    } catch {
      return `${n}${u[0]}`;
    }
  };
  return s < 60 ? unit(s, "second") : `${unit(Math.floor(s / 60), "minute")} ${unit(s % 60, "second")}`;
}

export function formatBytes(n: number): string {
  const [value, unit] = n >= 1e9 ? [n / 1e9, "gigabyte"] : n >= 1e6 ? [n / 1e6, "megabyte"] : [Math.max(1, n / 1e3), "kilobyte"];
  try {
    return new Intl.NumberFormat(locale, { style: "unit", unit, maximumFractionDigits: value >= 10 ? 0 : 1 }).format(value);
  } catch {
    return `${value.toFixed(1)} ${unit}`;
  }
}

export const formatNumber = (n: number, digits = 0) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(n);

/**
 * A cron expression in plain words for the common shapes ("Every day at 06:00",
 * "Mon, Wed at 09:00"); null for anything else, which is then shown as the raw expression.
 */
export function describeCron(cron: string, t: (key: Key, vars?: Vars) => string): string | null {
  const [min, hour, dom, month, dow] = cron.trim().split(/\s+/);
  if (dom !== "*" || month !== "*") return null;
  let m: RegExpMatchArray | null;
  if (hour === "*" && dow === "*") {
    if (min === "0") return t("cron.hourly");
    if ((m = min.match(/^\*\/(\d+)$/))) return t("cron.everyMinutes", { count: Number(m[1]) });
    return null;
  }
  if (min === "0" && dow === "*" && (m = hour.match(/^\*\/(\d+)$/))) return t("cron.everyHours", { count: Number(m[1]) });
  if (!/^\d+$/.test(min) || !/^\d+$/.test(hour)) return null;
  const time = new Date(2024, 0, 1, Number(hour), Number(min)).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  if (dow === "*") return t("cron.daily", { time });
  if (dow === "1-5") return t("cron.weekdays", { time });
  if (dow === "0,6" || dow === "6,0") return t("cron.weekends", { time });
  if (!/^[0-7](,[0-7])*$/.test(dow)) return null;
  // 2024-01-07 was a Sunday: day n of the week is January 7 + n.
  const names = dow.split(",").map((d) => new Date(2024, 0, 7 + (Number(d) % 7)).toLocaleDateString(locale, { weekday: "long" }));
  let days = names.join(", ");
  try {
    days = new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(names);
  } catch {}
  return t("cron.days", { days, time });
}

export const readFileText = (file: File) => file.text();

/** localStorage that never throws (private windows, blocked storage). */
export const store = {
  get(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      window.localStorage.setItem(key, value);
    } catch {}
  },
};
