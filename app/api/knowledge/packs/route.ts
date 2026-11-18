import { api, HttpError, json } from "@/lib/server/api";
import { installBuiltinPack, installZipPack } from "@/lib/server/library";

const MAX_ZIP_BYTES = 20_000_000;

/**
 * Installs a knowledge pack as a read-only collection. Send JSON {"builtin": "<name>"} for a
 * pack from the packs/ folder, or the bytes of a .zip (Content-Type: application/zip).
 */
export const POST = api(async (req) => {
  try {
    if ((req.headers.get("content-type") || "").includes("json")) {
      const b = await req.json().catch(() => ({}));
      return json(installBuiltinPack(String(b.builtin || "")), 201);
    }
    const data = Buffer.from(await req.arrayBuffer());
    if (!data.length) throw new Error("The upload is empty");
    if (data.length > MAX_ZIP_BYTES) throw new Error("The pack is larger than 20 MB");
    return json(installZipPack(data), 201);
  } catch (err) {
    throw new HttpError(400, err instanceof Error ? err.message : "Could not install the pack");
  }
});
