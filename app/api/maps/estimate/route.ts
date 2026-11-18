import { api, body, json } from "@/lib/server/api";
import { areaRequest, measureArea, roughBytes } from "@/lib/server/maps";

/** Size of an area before downloading: measured with a dry run when possible, otherwise a rough guess. */
export const POST = api(async (req) => {
  const { bbox, maxzoom } = areaRequest(await body(req));
  try {
    return json({ bytes: await measureArea(bbox, maxzoom), exact: true });
  } catch (err) {
    return json({ bytes: roughBytes(bbox, maxzoom), exact: false, reason: err instanceof Error ? err.message : "" });
  }
});
