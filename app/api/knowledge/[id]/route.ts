import { api, body, HttpError, json, str } from "@/lib/server/api";
import { deleteCollection, getCollection, listDocuments, searchChunks, updateCollection } from "@/lib/server/library";

function load(id: string) {
  const c = getCollection(id);
  if (!c) throw new HttpError(404, "Collection not found");
  return c;
}

/** The collection with its documents. With ?q= also the chunks that match. */
export const GET = api((req, { id }) => {
  const q = new URL(req.url).searchParams.get("q");
  return json({ collection: load(id), documents: listDocuments(id), matches: q ? searchChunks(q, id) : [] });
});

export const PATCH = api(async (req, { id }) => {
  const c = load(id);
  const b = await body(req);
  if (c.readonly && (b.name !== undefined || b.description !== undefined)) throw new HttpError(400, "An installed pack cannot be edited");
  return json(
    updateCollection(id, {
      name: b.name !== undefined ? str(b.name, "name", 100) : undefined,
      description: typeof b.description === "string" ? b.description.slice(0, 500) : undefined,
      global: b.global !== undefined ? b.global === true : undefined,
    })
  );
});

export const DELETE = api((_req, { id }) => {
  load(id);
  deleteCollection(id);
  return json({ ok: true });
});
