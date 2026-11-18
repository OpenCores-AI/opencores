import { api, body, json } from "@/lib/server/api";
import { deletePin, updatePin } from "@/lib/server/maps";

export const PATCH = api(async (req, { id }) => {
  const b = await body(req);
  updatePin(id, typeof b.note === "string" ? b.note.slice(0, 500) : "");
  return json({ ok: true });
});

export const DELETE = api((_req, { id }) => {
  deletePin(id);
  return json({ ok: true });
});
