import fs from "node:fs";
import path from "node:path";
import { checkLocalOrigin, checkLock, json } from "@/lib/server/api";
import { mapAssetsDir } from "@/lib/server/paths";

const TYPES: Record<string, string> = { ".pbf": "application/x-protobuf", ".json": "application/json", ".png": "image/png" };

/** Map fonts (glyph ranges) and sprites, read from ~/.opencores/map-assets. Never fetched from the network. */
export async function GET(req: Request, ctx: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const denied = checkLocalOrigin(req) || checkLock(req);
  if (denied) return denied;
  const parts = (await ctx.params).path;
  const type = TYPES[path.extname(parts[parts.length - 1] || "")];
  if (!type || !["fonts", "sprites"].includes(parts[0]) || parts.some((p) => p === ".." || p.includes("/") || p.includes("\\") || p.startsWith(".")))
    return json({ error: "Not found" }, 404);
  const root = mapAssetsDir();
  const file = path.join(root, ...parts);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return json({ error: "Not found" }, 404);
  return new Response(new Uint8Array(fs.readFileSync(file)), { headers: { "content-type": type, "cache-control": "private, max-age=86400" } });
}
