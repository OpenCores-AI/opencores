import fs from "node:fs";
import path from "node:path";
import { api, HttpError } from "@/lib/server/api";
import { packImagesDir } from "@/lib/server/paths";

const TYPES: Record<string, string> = { ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

/**
 * An image that came with a knowledge pack. Behind the lock like everything else. The
 * Content-Security-Policy makes an SVG inert even if someone opens it directly: no scripts,
 * no network. The app itself only ever shows these through <img>.
 */
export const GET = api((_req, { collection, file }) => {
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type || !/^[\w-]+$/.test(collection) || !/^[\w.-]+$/.test(file) || file.startsWith(".")) throw new HttpError(404, "Not found");
  const full = path.join(packImagesDir(), collection, file);
  if (!fs.existsSync(full)) throw new HttpError(404, "Not found");
  return new Response(new Uint8Array(fs.readFileSync(full)), {
    headers: {
      "content-type": type,
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "x-content-type-options": "nosniff",
      "cache-control": "private, max-age=3600",
    },
  });
});
