import { api, body, HttpError, json, str } from "@/lib/server/api";
import { deleteDocument, documentContent, getCollection, getDocument, replaceDocument } from "@/lib/server/library";
import { sourceNotice } from "@/lib/server/safety";

function load(id: string, write: boolean) {
  const doc = getDocument(id);
  if (!doc) throw new HttpError(404, "Document not found");
  if (write && getCollection(doc.collection_id)?.readonly) throw new HttpError(400, "An installed pack cannot be edited");
  return doc;
}

/** The document with its full text, for viewing and editing. */
export const GET = api((_req, { id }) => {
  const doc = load(id, false);
  return json({ ...doc, content: documentContent(id), notice: sourceNotice(getCollection(doc.collection_id)) });
});

export const PATCH = api(async (req, { id }) => {
  const doc = load(id, true);
  const b = await body(req);
  return json(replaceDocument(id, typeof b.title === "string" && b.title.trim() ? b.title.slice(0, 200) : doc.title, str(b.content, "content", 2_000_000)));
});

export const DELETE = api((_req, { id }) => {
  load(id, true);
  deleteDocument(id);
  return json({ ok: true });
});
