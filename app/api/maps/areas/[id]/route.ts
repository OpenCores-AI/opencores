import { api, body, HttpError, json, str } from "@/lib/server/api";
import { deleteArea, getArea, renameArea, setKept } from "@/lib/server/maps";

export const PATCH = api(async (req, { id }) => {
  if (!getArea(id)) throw new HttpError(404, "Area not found");
  const b = await body(req);
  if (b.name !== undefined) renameArea(id, str(b.name, "name", 100));
  if (b.kept !== undefined) setKept(id, b.kept === true);
  return json(getArea(id));
});

/** Deletes the area and its file. A running download is stopped. A map marked Keep is refused. */
export const DELETE = api((_req, { id }) => {
  if (!getArea(id)) throw new HttpError(404, "Area not found");
  deleteArea(id);
  return json({ ok: true });
});
