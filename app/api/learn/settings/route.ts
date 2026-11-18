import { api, body, HttpError, json } from "@/lib/server/api";
import { learn } from "@/lib/server/learn";

const KEYS: Record<string, "bool" | "int"> = { use_my_code_runs: "bool", max_minutes_per_day: "int", max_disk_mb: "int", keep_generations: "int" };

/** Changes the engine's user settings ({use_my_code_runs, max_minutes_per_day, max_disk_mb, keep_generations}). */
export const PATCH = api(async (req) => {
  const b = await body(req);
  const out: Record<string, unknown> = {};
  for (const [key, kind] of Object.entries(KEYS)) {
    if (b[key] === undefined) continue;
    const value = kind === "bool" ? (b[key] === true ? "on" : "off") : String(b[key]);
    if (kind === "int" && !/^\d+$/.test(value)) throw new HttpError(400, `${key} must be a whole number`);
    const res = await learn<Record<string, unknown>>(["set", key, value]);
    if (res.noPython) throw new HttpError(503, "Python 3 is not available");
    if (res.code !== 0) throw new HttpError(400, String(res.data?.error || "Invalid value"));
    Object.assign(out, res.data);
  }
  return json(out);
});
