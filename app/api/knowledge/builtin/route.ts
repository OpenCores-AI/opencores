import { api, body, HttpError, json } from "@/lib/server/api";
import { builtinContentPacks, hiddenCollections, installPendingPacks, isHiddenPackId } from "@/lib/server/library";

/**
 * Built-in content (the emergency packs), for Settings > Advanced > Built-in content only: it is
 * kept out of the Knowledge list and the pickers (see library.ts). Removing one uses
 * DELETE /api/knowledge/<id>.
 */
export const GET = api(() => {
  const installed = hiddenCollections();
  return json({
    packs: builtinContentPacks().map((p) => {
      const col = installed.find((c) => c.pack?.id === p.id);
      return {
        id: p.id,
        name: p.name,
        version: p.version,
        language: typeof (p as { language?: unknown }).language === "string" ? (p as { language?: string }).language : "en",
        installed: col ? { collectionId: col.id, version: col.pack?.version || "", documents: col.documents } : null,
      };
    }),
  });
});

/** {"install": "<pack id>"}: installs it the way the installer does (used for answers in its language). */
export const POST = api(async (req) => {
  const b = await body(req);
  const id = String(b.install || "");
  if (!isHiddenPackId(id) || !builtinContentPacks().some((p) => p.id === id)) throw new HttpError(400, "Unknown pack");
  if (!installPendingPacks([id]).length) throw new HttpError(400, "Could not install the pack");
  return json({ ok: true }, 201);
});
