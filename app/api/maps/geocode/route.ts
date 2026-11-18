import { api, HttpError, json } from "@/lib/server/api";

/**
 * Place name lookup for choosing an area to download, through OpenStreetMap's Nominatim.
 * Needs a connection; the query text is sent to nominatim.openstreetmap.org, at most one
 * request per second, identified only as "OpenCores".
 */
const g = globalThis as unknown as { __ocGeocode?: { last: number; chain: Promise<unknown> } };
const state = (g.__ocGeocode ??= { last: 0, chain: Promise.resolve() });

/** Nominatim's usage policy: at most one request per second. Requests wait their turn. */
function throttled<T>(fn: () => Promise<T>): Promise<T> {
  const run = state.chain.then(async () => {
    const wait = state.last + 1100 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    state.last = Date.now();
    return fn();
  });
  state.chain = run.catch(() => {});
  return run;
}

export const GET = api(async (req) => {
  const q = (new URL(req.url).searchParams.get("q") || "").trim().slice(0, 200);
  if (q.length < 2) throw new HttpError(400, "q is required");
  // NOMINATIM_URL is for tests; the default is the public OpenStreetMap service.
  const base = process.env.OPENCORES_NOMINATIM_URL || "https://nominatim.openstreetmap.org";
  try {
    const rows = await throttled(async () => {
      const res = await fetch(`${base}/search?format=jsonv2&limit=5&q=${encodeURIComponent(q)}`, {
        headers: { "user-agent": "OpenCores/0.1 (local desktop app)", accept: "application/json" },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error();
      return (await res.json()) as { display_name: string; boundingbox: string[]; lat?: string; lon?: string }[];
    });
    return json(
      rows
        .filter((r) => Array.isArray(r.boundingbox) && r.boundingbox.length === 4)
        .map((r) => {
          const [south, north, west, east] = r.boundingbox.map(Number);
          return { name: r.display_name, bbox: { west, south, east, north } };
        })
    );
  } catch {
    throw new HttpError(502, "Place search needs a connection and did not get an answer.");
  }
});
