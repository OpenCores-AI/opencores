import { api, HttpError, json } from "@/lib/server/api";
import { getArea, requeueArea } from "@/lib/server/maps";

/** Downloads a failed or cancelled area again, from the start. */
export const POST = api((_req, { id }) => {
  const area = getArea(id);
  if (!area) throw new HttpError(404, "Area not found");
  if (area.status !== "failed" && area.status !== "cancelled") throw new HttpError(400, "Only a failed or cancelled download can be restarted");
  requeueArea(id);
  return json({ ok: true }, 202);
});
