import { api, body, json } from "@/lib/server/api";
import { updateConfig } from "@/lib/server/config";
import { learn, learnDetached } from "@/lib/server/learn";

/** The answer to the one-time question at first start. Yes switches learning on (and prepares the tools). */
export const POST = api(async (req) => {
  const yes = (await body(req)).answer === true;
  updateConfig((c) => {
    c.learn = { asked: true };
  });
  if (!yes) return json({ asked: true, enabled: false });
  const res = await learn<{ enabled?: boolean }>(["on"]);
  const status = (await learn<{ backend?: string | null; setup?: { ready?: boolean; state?: string } }>(["status"])).data;
  const needsSetup = !!status && !status.setup?.ready && status.setup?.state !== "running" && (status.backend === "mlx" || status.backend === "torch");
  if (needsSetup) learnDetached(["setup"]);
  return json({ asked: true, enabled: res.data?.enabled === true, setupStarted: needsSetup });
});
