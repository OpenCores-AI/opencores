import { api, body, HttpError, json, str } from "@/lib/server/api";
import { loadConfig } from "@/lib/server/config";
import { localizeError } from "@/lib/server/errors";
import { areaRequest, createArea, freeDiskBytes, listAreas, measureArea, WARN_BYTES } from "@/lib/server/maps";

// A failed area's error is shown in the interface language (see lib/server/errors.ts).
export const GET = api(() => json(listAreas().map((a) => (a.error ? { ...a, error: localizeError(a.error) } : a))));

/**
 * Queues an area for download. The size is measured first: above the configured cap the
 * request is refused, above 2 GB it needs {"confirmLarge": true}.
 */
export const POST = api(async (req) => {
  if (loadConfig().lowPower) throw new HttpError(400, "Map downloads are off in low power mode.");
  const b = await body(req);
  const name = str(b.name, "name", 100);
  const { bbox, maxzoom } = areaRequest(b);
  let bytes: number;
  try {
    bytes = await measureArea(bbox, maxzoom);
  } catch (err) {
    throw new HttpError(502, err instanceof Error ? err.message : "Could not reach the map server");
  }
  const cap = loadConfig().maps.maxAreaGb * 1e9;
  if (bytes > cap)
    throw new HttpError(400, `This area is about ${(bytes / 1e9).toFixed(1)} GB, above the limit of ${loadConfig().maps.maxAreaGb} GB set in Settings. Choose a smaller area or a lower detail level.`);
  if (bytes > WARN_BYTES && b.confirmLarge !== true) return json({ needsConfirm: true, bytes }, 409);
  const free = freeDiskBytes();
  if (free !== null && bytes > free) throw new HttpError(400, "There is not enough free disk space for this area.");
  // Queued: downloads run one at a time.
  return json(createArea(name, bbox, maxzoom, bytes), 201);
});
