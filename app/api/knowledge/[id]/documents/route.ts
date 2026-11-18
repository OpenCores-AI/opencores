import { api, body, HttpError, json, str } from "@/lib/server/api";
import { addDocument, getCollection } from "@/lib/server/library";

/** Adds a document (markdown, plain text or HTML) to a collection, from an upload or pasted text. */
export const POST = api(async (req, { id }) => {
  const c = getCollection(id);
  if (!c) throw new HttpError(404, "Collection not found");
  if (c.readonly) throw new HttpError(400, "An installed pack cannot be edited");
  const b = await body(req);
  const format = b.format === "html" || b.format === "txt" ? b.format : "md";
  return json(addDocument(id, typeof b.title === "string" ? b.title.slice(0, 200) : "", str(b.content, "content", 2_000_000), format), 201);
});
