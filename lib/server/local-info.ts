import { langInfo } from "../i18n/languages";
import { runAgent } from "./agent";
import { loadConfig, updateConfig } from "./config";
import { emergencyCountry, whereAmI } from "./geo";
import { hiveBusy } from "./hive";
import { addDocument, createCollection, deleteDocument, listCollections, listDocuments } from "./library";
import { st } from "./i18n";
import { LOCAL_COLLECTION } from "./safety";

// Local emergency information from the web: the local civil-protection office, hospitals
// with emergency rooms, radio stations that carry official emergency information, and
// local alert channels. The cited pack holds what is true for a whole country; this holds
// what only a search for the user's own place can find. It runs by itself once after
// install (in the background, never blocking the start), and again from "Refresh".
//
// What leaves the computer: search queries that contain the place name and nothing else
// about the user, and requests to the pages the model reads.

/** A scheduled task whose prompt starts with this refreshes the collection instead of doing research. */
export const LOCAL_TASK_PREFIX = "Refresh my local emergency info";

const ATTEMPTS = 4;
const RETRY_MS = Number(process.env.OPENCORES_LOCAL_LOOKUP_RETRY_MS || 3 * 60_000);
const FIRST_DELAY_MS = Number(process.env.OPENCORES_LOCAL_LOOKUP_DELAY_MS || 20_000);

type State = { running: boolean; error: string | null; attempts: number };
const g = globalThis as unknown as { __ocLocal?: State };
const state = (g.__ocLocal ??= { running: false, error: null, attempts: 0 });

const prompt = (place: string) => `Find official local emergency information for ${place}. Search the web and read the most relevant pages.
List, each with its source URL:
1. The local civil-protection or emergency-management office and its phone number.
2. The nearest hospitals with an emergency room, with address and phone.
3. Local AM/FM radio stations that carry official emergency information, with frequency.
4. Local official alert channels (SMS or app alerts, sirens, official social media accounts).
Prefer official sites: government, civil protection, health ministry, the broadcasting regulator. Mark every item that does not come from an official site with "(not official)". If you cannot find an item, say so; do not guess numbers.
In your searches use only the place name and the topic.`;

/** The place the lookup is for: "City, Country" from the same source as the map centre. */
export async function localPlace(): Promise<string> {
  const loc = await whereAmI();
  let country = loc.country || emergencyCountry();
  try {
    if (/^[A-Z]{2}$/.test(country)) country = new Intl.DisplayNames(["en"], { type: "region" }).of(country) || country;
  } catch {}
  return [loc.city, country].filter(Boolean).join(", ");
}

function collectionId(): string {
  const existing = listCollections().find((c) => c.name === LOCAL_COLLECTION && !c.readonly);
  return (existing || createCollection(LOCAL_COLLECTION, "Collected automatically from the web. Not verified. You can edit or delete it.", { global: true })).id;
}

export function localInfoStatus() {
  const cfg = loadConfig().localLookup;
  const col = listCollections().find((c) => c.name === LOCAL_COLLECTION && !c.readonly);
  const doc = col ? listDocuments(col.id)[0] : undefined;
  return { auto: cfg.auto, doneAt: cfg.doneAt, place: cfg.place, notice: cfg.notice, running: state.running, error: state.error, collectionId: col?.id || null, documentId: doc?.id || null };
}

/**
 * Runs the lookup once and saves the result as the document of the "Local emergency info"
 * collection (replacing the previous automatic result, never anything from a pack).
 */
export async function refreshLocalInfo(): Promise<{ ok: boolean; place: string; error?: string }> {
  if (state.running) return { ok: false, place: "", error: "Already running" };
  if (loadConfig().lowPower) return { ok: false, place: "", error: "Off in low power mode" };
  state.running = true;
  state.error = null;
  let place = "";
  try {
    place = await localPlace();
    if (!place) throw new Error("The place is not known");
    hiveBusy();
    const result = await runAgent({
      messages: [
        { role: "system", content: `You gather local emergency information. Reply in ${langInfo(loadConfig().lang).english}. You can search the web with web_search and read pages with fetch_page.` },
        { role: "user", content: prompt(place) },
      ],
      task: prompt(place),
      research: true,
      code: false,
      effort: "quick",
      hive: { ask: false, auto: false },
      signal: AbortSignal.timeout(15 * 60_000),
    });
    const searched = result.steps.some((s) => s.type === "search" && !s.error);
    if (!searched || !result.content.trim()) throw new Error("The search did not work (offline?)");
    const date = new Date().toISOString().slice(0, 10);
    const text = `# Local emergency info: ${place}\n\n> Collected automatically from the web on ${date}, not verified. Check the sources before you rely on it.\n\n${result.content.trim()}\n\nRetrieved: ${date}\n`;
    const id = collectionId();
    for (const d of listDocuments(id)) if (d.title.startsWith("Local emergency info:")) deleteDocument(d.id);
    addDocument(id, `Local emergency info: ${place}`, text);
    updateConfig((c) => {
      c.localLookup = { ...c.localLookup, doneAt: Date.now(), place, notice: true };
    });
    return { ok: true, place };
  } catch (err) {
    state.error = err instanceof Error ? err.message : String(err);
    return { ok: false, place, error: state.error };
  } finally {
    state.running = false;
  }
}

/** Called at startup: the first automatic lookup, a few attempts, then it waits for the next start. */
export function scheduleLocalLookup() {
  const cfg = loadConfig().localLookup;
  if (!cfg.auto || cfg.doneAt || process.env.OPENCORES_SKIP_LOCAL_LOOKUP === "1") return;
  const attempt = async () => {
    const now = loadConfig().localLookup;
    if (!now.auto || now.doneAt) return;
    state.attempts++;
    const res = await refreshLocalInfo();
    if (!res.ok && state.attempts < ATTEMPTS) setTimeout(attempt, RETRY_MS).unref?.();
  };
  setTimeout(attempt, FIRST_DELAY_MS).unref?.();
}

export const dismissLocalNotice = () =>
  updateConfig((c) => {
    c.localLookup.notice = false;
  });

export const localNoticeText = (place: string) => st("local.added", { place });
