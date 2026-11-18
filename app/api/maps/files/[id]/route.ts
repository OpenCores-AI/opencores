import fs from "node:fs";
import { api, HttpError } from "@/lib/server/api";
import { areaFile, getArea, parseRange } from "@/lib/server/maps";

const MAX_RANGE = 32_000_000;

/** Serves a downloaded .pmtiles file with HTTP range support, which the pmtiles reader in the browser needs. */
export const GET = api(async (req, { id }) => {
  const area = getArea(id);
  const file = areaFile(id);
  if (!area || area.status !== "ready" || !fs.existsSync(file)) throw new HttpError(404, "Area not found");
  const stat = fs.statSync(file);
  const etag = `"${stat.size}-${Math.round(stat.mtimeMs)}"`;
  const common = { "accept-ranges": "bytes", etag, "content-type": "application/octet-stream", "cache-control": "no-cache" };
  const range = parseRange(req.headers.get("range"), stat.size);
  if (!range) {
    if (req.headers.get("range")) return new Response(null, { status: 416, headers: { ...common, "content-range": `bytes */${stat.size}` } });
    if (stat.size > MAX_RANGE) throw new HttpError(400, "Request a byte range");
    return new Response(new Uint8Array(fs.readFileSync(file)), { headers: { ...common, "content-length": String(stat.size) } });
  }
  const length = Math.min(range.end - range.start + 1, MAX_RANGE);
  const buf = Buffer.alloc(length);
  const handle = await fs.promises.open(file, "r");
  try {
    await handle.read(buf, 0, length, range.start);
  } finally {
    await handle.close();
  }
  return new Response(new Uint8Array(buf), {
    status: 206,
    headers: { ...common, "content-length": String(length), "content-range": `bytes ${range.start}-${range.start + length - 1}/${stat.size}` },
  });
});
