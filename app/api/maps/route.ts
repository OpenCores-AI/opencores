import { api, json } from "@/lib/server/api";
import { loadConfig } from "@/lib/server/config";
import { assetsInstalled, findPmtiles, freeDiskBytes, listAreas, listPins, MAX_ZOOM, WARN_BYTES } from "@/lib/server/maps";

/** Everything the Map page needs: downloaded areas, pins, and what is installed. */
export const GET = api(() => {
  const areas = listAreas();
  return json({
    areas,
    totalBytes: areas.reduce((sum, a) => sum + (a.status === "ready" ? a.bytes : 0), 0),
    freeBytes: freeDiskBytes(),
    pins: listPins(),
    tool: !!findPmtiles(),
    assets: assetsInstalled(),
    maxZoom: MAX_ZOOM,
    warnBytes: WARN_BYTES,
    maxBytes: loadConfig().maps.maxAreaGb * 1e9,
  });
});
