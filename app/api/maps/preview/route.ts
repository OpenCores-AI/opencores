import { api, json } from "@/lib/server/api";
import { planetUrl } from "@/lib/server/maps";

/**
 * Online preview for choosing an area: forwards byte-range requests to the planet archive.
 * This is the only map route that uses the network at view time, and it is used only on the
 * "Download an area" screen. Without a connection it answers 502 and the preview is absent.
 */
export const GET = api(async (req) => {
  const range = req.headers.get("range");
  if (!range || !/^bytes=\d+-\d+$/.test(range)) return json({ error: "Request a byte range" }, 400);
  try {
    const upstream = await fetch(await planetUrl(), { headers: { range }, signal: AbortSignal.timeout(30_000) });
    if (upstream.status !== 206) return json({ error: `The map server returned HTTP ${upstream.status}` }, 502);
    const headers: Record<string, string> = { "content-type": "application/octet-stream", "cache-control": "private, max-age=3600" };
    for (const name of ["content-range", "content-length", "etag"]) {
      const value = upstream.headers.get(name);
      if (value) headers[name] = value;
    }
    return new Response(upstream.body, { status: 206, headers });
  } catch {
    return json({ error: "No connection to the map server" }, 502);
  }
});
