import { api, body, HttpError, json } from "@/lib/server/api";
import { learn } from "@/lib/server/learn";

// Contribution (learn/contribute.py, learn/CONTRIBUTION.md): off until the user says yes; Tier 2 is a
// separate switch, off by default. The engine keeps the switches, the queue, the key and the local log.

type Res = { code: number; data: Record<string, unknown> | null; noPython?: boolean };

function fail(res: Res, okCodes = [0]) {
  if (res.noPython) throw new HttpError(503, "Python 3 is not available");
  if (!okCodes.includes(res.code)) throw new HttpError(res.code === 2 ? 409 : 400, String(res.data?.error || "The learning engine refused"));
  return res.data || {};
}

/** Switches, what waits, what was sent, the installation id, whether a server is configured. */
export const GET = api(async () => {
  const res = await learn<Record<string, unknown>>(["contribute", "status"]);
  if (res.noPython || !res.data) return json({ available: false });
  return json({ engine: true, ...res.data });
});

/**
 * {action: "ask", answer: boolean}     the one-time question at first start (yes = Tier 1 only)
 * {action: "set", on: boolean}         contribution on or off
 * {action: "tier2", on: boolean}       Tier 2 (exercises derived from the user's own work)
 * {action: "preview"}                  exactly what the next upload would contain; sends nothing
 * {action: "send"}                     send one batch now
 * {action: "log", full?: boolean}      what was sent (the exact payloads with full)
 * {action: "rotate"}                   a new installation key
 * {action: "forget"}                   off, deletion requested on the server for every key, local data removed
 */
export const POST = api(async (req) => {
  const b = await body(req);
  switch (String(b.action || "")) {
    case "ask":
      if (typeof b.answer !== "boolean") throw new HttpError(400, "answer must be a boolean");
      return json(fail(await learn(["contribute", "ask", b.answer ? "yes" : "no"])));
    case "set":
      if (typeof b.on !== "boolean") throw new HttpError(400, "on must be a boolean");
      return json(fail(await learn(["contribute", b.on ? "on" : "off"])));
    case "tier2":
      if (typeof b.on !== "boolean") throw new HttpError(400, "on must be a boolean");
      return json(fail(await learn(["contribute", "tier", b.on ? "2" : "1"])));
    case "preview":
      return json(fail(await learn(["contribute", "preview"], 120_000)));
    case "send":
      return json(fail(await learn(["contribute", "send"], 120_000), [0, 2]));
    case "log":
      return json(fail(await learn(["contribute", "log", "--limit", "50", ...(b.full === true ? ["--full"] : [])])));
    case "rotate":
      return json(fail(await learn(["contribute", "rotate"])));
    case "forget":
      return json(fail(await learn(["contribute", "forget"], 120_000), [0, 2]));
    default:
      throw new HttpError(400, "Unknown action");
  }
});
