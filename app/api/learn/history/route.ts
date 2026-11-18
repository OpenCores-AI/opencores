import { api, json } from "@/lib/server/api";
import { learn } from "@/lib/server/learn";

/** The decision history, newest last, with the result of checking its hash chain and signatures. */
export const GET = api(async () => {
  const res = await learn<{ entries: unknown[]; verify: unknown }>(["history", "--verify", "--limit", "200"]);
  return json(res.data || { entries: [], verify: null });
});
