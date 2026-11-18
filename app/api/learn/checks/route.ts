import { api, body, HttpError, json } from "@/lib/server/api";
import { loadConfig, updateConfig } from "@/lib/server/config";
import { learn } from "@/lib/server/learn";

// Answer-time checks (learn/answer.py) and the verified-solution library (learn/library.py):
// GET the switches and the library's size, PATCH a switch, DELETE the library (or one entry with ?key=).

type Stats = { entries?: number; heldout?: number; by_source?: Record<string, number>; cap?: number };

export const GET = api(async () => {
  const lib = await learn<Stats>(["library", "stats"]);
  return json({ checks: loadConfig().checks, library: lib.data, python: !lib.noPython });
});

export const PATCH = api(async (req) => {
  const b = await body(req);
  const cfg = updateConfig((c) => {
    for (const k of ["code", "math", "library"] as const) if (typeof b[k] === "boolean") c.checks[k] = b[k] as boolean;
  });
  return json({ checks: cfg.checks });
});

export const DELETE = api(async (req) => {
  const key = new URL(req.url).searchParams.get("key");
  if (key !== null && !/^[0-9a-f]{20}$/.test(key)) throw new HttpError(400, "Invalid key");
  const res = await learn<{ removed?: number }>(key ? ["library", "delete", key] : ["library", "clear"]);
  if (res.noPython) throw new HttpError(503, "Python 3 is not available");
  return json({ removed: res.data?.removed ?? 0 });
});
