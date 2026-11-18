import { api, HttpError, json } from "@/lib/server/api";
import { learn } from "@/lib/server/learn";

/** What one round practised and how it was decided. */
export const GET = api(async (_req, params) => {
  if (!/^gen-\d{4}$/.test(params.generation || "")) throw new HttpError(400, "Unknown round");
  const res = await learn(["report", params.generation]);
  if (res.code !== 0 || !res.data) throw new HttpError(404, "No report for this round");
  return json(res.data);
});
