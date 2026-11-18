import { api, body, HttpError, json } from "@/lib/server/api";
import { loadConfig } from "@/lib/server/config";
import { learn, learnDetached } from "@/lib/server/learn";

type Status = { enabled?: boolean; use_my_code_runs?: boolean; backend?: string | null; setup?: { ready?: boolean; state?: string } };

/** Everything the Learning page shows (the engine's `status`, plus the usable code-run count). */
export const GET = api(async () => {
  const [status, experience] = await Promise.all([learn<Status>(["status"]), learn<Record<string, unknown>>(["experience"])]);
  if (status.noPython || !status.data) return json({ available: false, reason: status.noPython ? "python" : "engine", asked: loadConfig().learn.asked });
  return json({ available: true, asked: loadConfig().learn.asked, ...status.data, experience: experience.data });
});

const TARGET = /^(gen-\d{4}|previous|base)$/;

/** Switch on/off, pause/resume, learn now, stop a run, prepare the tools, roll back, dry run. */
export const POST = api(async (req) => {
  const b = await body(req);
  const action = String(b.action || "");
  const fail = (res: { code: number; data: Record<string, unknown> | null; noPython?: boolean }) => {
    if (res.noPython) throw new HttpError(503, "Python 3 is not available");
    if (res.code !== 0) throw new HttpError(res.code === 2 ? 409 : 400, String(res.data?.error || "The learning engine refused"));
    return res.data || {};
  };
  switch (action) {
    case "on": {
      const data = fail(await learn(["on"]));
      const status = (await learn<Status>(["status"])).data;
      const needsSetup = !!status && !status.setup?.ready && status.setup?.state !== "running" && (status.backend === "mlx" || status.backend === "torch");
      if (needsSetup) learnDetached(["setup"]);
      return json({ ...data, setupStarted: needsSetup });
    }
    case "off":
    case "pause":
    case "resume":
    case "stop":
      return json(fail(await learn([action])));
    case "run":
      if (loadConfig().lowPower) throw new HttpError(409, "Learning does not run in low power mode");
      return json({ started: learnDetached(["run", "--now"]) });
    case "setup":
      return json({ started: learnDetached(["setup"]) });
    case "dry-run":
      return json(fail(await learn(["run", "--dry-run"])));
    case "rollback": {
      const target = String(b.target || "");
      if (!TARGET.test(target)) throw new HttpError(400, "target must be gen-NNNN, previous or base");
      return json(fail(await learn(["rollback", target], 150_000)));
    }
    default:
      throw new HttpError(400, "Unknown action");
  }
});
