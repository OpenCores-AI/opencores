import { api, body, HttpError, json } from "@/lib/server/api";
import { loadConfig } from "@/lib/server/config";
import { hiveFetch } from "@/lib/server/hive";
import { learn, learnDetached } from "@/lib/server/learn";

// Shared learning (learn/SHARED-LEARNING.md). The engine keeps the switches and judges what arrives;
// the hive daemon keeps the devices and trusted friends and moves the files. Pairing and the per-friend
// switch go through the hive proxy (/api/hive/learn/..., /api/hive/friends/<id>/learning).

async function hiveLearn(): Promise<Record<string, unknown> | null> {
  try {
    const res = await hiveFetch("/learn/status");
    return res.ok ? ((await res.json()) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** The engine's view (switches, offer, received versions, notices) and the daemon's (devices, transfers), or null when it is not running. */
export const GET = api(async () => {
  const [engine, hive] = await Promise.all([learn<Record<string, unknown>>(["share", "status"]), hiveLearn()]);
  if (engine.noPython || !engine.data) return json({ available: false, hive });
  return json({ available: true, ...engine.data, hive });
});

const SWITCHES = new Set(["share", "devices", "friends", "project"]);

/** {action: "set", key: share|devices|friends|project, on} · {action: "run"} (test what arrived now) · {action: "sync"} · {action: "discard"}. */
export const POST = api(async (req) => {
  const b = await body(req);
  const fail = (res: { code: number; data: Record<string, unknown> | null; noPython?: boolean }) => {
    if (res.noPython) throw new HttpError(503, "Python 3 is not available");
    if (res.code !== 0) throw new HttpError(res.code === 2 ? 409 : 400, String(res.data?.error || "The learning engine refused"));
    return res.data || {};
  };
  switch (String(b.action || "")) {
    case "set": {
      const key = String(b.key || "");
      if (!SWITCHES.has(key) || typeof b.on !== "boolean") throw new HttpError(400, "key must be share, devices, friends or project, and on a boolean");
      const data = fail(await learn(["share", "set", key, b.on ? "on" : "off"], 120_000));
      // The daemon picks the change up at its next round; ask for it now (best effort).
      hiveFetch("/learn/sync", { method: "POST", body: {} }).then((r) => r.body?.cancel()).catch(() => {});
      return json(data);
    }
    case "sync":
      return json(fail(await learn(["share", "sync"], 120_000)));
    case "run":
      if (loadConfig().lowPower) throw new HttpError(409, "Learning does not run in low power mode");
      return json({ started: learnDetached(["receive", "run", "--now"]) });
    case "discard":
      return json(fail(await learn(["receive", "discard"])));
    default:
      throw new HttpError(400, "Unknown action");
  }
});
