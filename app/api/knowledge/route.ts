import { api, body, json, str } from "@/lib/server/api";
import { createCollection, offeredPacks, visibleCollections } from "@/lib/server/library";
import { sourceNotice } from "@/lib/server/safety";

// Each collection and offered pack carries the notice to show next to it (see lib/server/safety.ts).
// Built-in content (the emergency packs) is left out: see /api/knowledge/builtin.
export const GET = api(() =>
  json({
    collections: visibleCollections().map((c) => ({ ...c, notice: sourceNotice(c) })),
    packs: offeredPacks().map((p) => ({ ...p, notice: sourceNotice({ name: p.name, readonly: 1, pack: p }) })),
  })
);

export const POST = api(async (req) => {
  const b = await body(req);
  return json(createCollection(str(b.name, "name", 100), typeof b.description === "string" ? b.description.slice(0, 500) : ""), 201);
});
