import fs from "node:fs";
import path from "node:path";
import { emergencyTopics } from "./emergency-topics";
import { emergencyCountry } from "./geo";
import { listCollections } from "./library";

// Emergency telephone numbers per country, from packs/emergency/emergency-numbers.json.
// The file is assembled separately from cited public sources; the app works without it.

type Entry = { country?: string; police?: string | null; ambulance?: string | null; fire?: string | null; general?: string | null; notes?: string | null; source?: string };
const cache = new Map<string, { mtime: number; data: Record<string, unknown> }>();

function readPackJson(name: string): Record<string, unknown> {
  const file = path.join(/*turbopackIgnore: true*/ process.cwd(), "packs", "emergency", name);
  try {
    const mtime = fs.statSync(file).mtimeMs;
    const hit = cache.get(name);
    if (hit && hit.mtime === mtime) return hit.data;
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    cache.set(name, { mtime, data });
    return data;
  } catch {
    return {};
  }
}
const numbers = () => readPackJson("emergency-numbers.json") as Record<string, Entry>;
/** Alert systems, broadcasters and radio options per country (emergency-radio.json). May be absent. */
const radio = () => readPackJson("emergency-radio.json");

export type EmergencyInfo = {
  available: boolean;
  installed: boolean;
  code: string;
  country: string;
  police: string | null;
  ambulance: string | null;
  fire: string | null;
  general: string | null;
  source: string | null;
  retrieved: string | null;
  /** The country's entry from emergency-radio.json, as written there, or null. */
  radio: unknown;
  countries: { code: string; name: string }[];
};

/** True when a knowledge pack from the emergency family (emergency, emergency-es, ...) is installed. */
export const emergencyPackInstalled = () => listCollections().some((c) => /^emergency(-|$)/.test(c.pack?.id || ""));

export function emergencyInfo(): EmergencyInfo {
  const data = numbers();
  const code = emergencyCountry();
  const entry = data[code];
  const meta = data._meta as { retrieved?: string } | undefined;
  const clean = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  return {
    available: Object.keys(data).length > 1,
    installed: emergencyPackInstalled(),
    code,
    country: clean(entry?.country) || code,
    police: clean(entry?.police),
    ambulance: clean(entry?.ambulance),
    fire: clean(entry?.fire),
    general: clean(entry?.general),
    source: clean(entry?.source),
    retrieved: clean(meta?.retrieved),
    radio: radio()[code] ?? null,
    countries: Object.entries(data)
      .filter(([k, v]) => /^[A-Z]{2}$/.test(k) && typeof v?.country === "string")
      .map(([k, v]) => ({ code: k, name: v.country! }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/**
 * The line the model gets with the user's local emergency numbers: only while the emergency pack
 * is installed, the numbers are known, and the message is about an emergency topic in any of the
 * interface languages (asking for the number, first aid, a disaster, ...). It is never shown in
 * the interface on its own; the answer cites it.
 */
export function emergencyLine(query = ""): string {
  if (!emergencyTopics(query).length || !emergencyPackInstalled()) return "";
  const e = emergencyInfo();
  const parts = [
    e.general && `general emergency ${e.general}`,
    e.police && `police ${e.police}`,
    e.ambulance && `ambulance ${e.ambulance}`,
    e.fire && `fire ${e.fire}`,
  ].filter(Boolean);
  if (!parts.length) return "";
  const source = `Source: the OpenCores emergency pack's numbers table (UK government travel advice and national sources${e.retrieved ? `, retrieved ${e.retrieved}` : ""}); numbers can change, so the user should confirm them locally.`;
  return `Local emergency numbers for ${e.country}: ${parts.join(", ")}. ${source} If the user asks for an emergency number, give these numbers first.`;
}
