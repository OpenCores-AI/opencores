import { api, HttpError, json } from "@/lib/server/api";
import { getChunk, getCollection } from "@/lib/server/library";
import { sourceNotice } from "@/lib/server/safety";

/** One chunk, for the "Sources" chips on an answer. */
export const GET = api((_req, { id }) => {
  const chunk = getChunk(id);
  if (!chunk) throw new HttpError(404, "This excerpt no longer exists");
  return json({ ...chunk, notice: sourceNotice(getCollection(chunk.collection_id)) });
});
