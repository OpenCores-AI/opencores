import { api, body, json, str } from "@/lib/server/api";
import { deleteMemory, updateMemory } from "@/lib/server/library";

export const PATCH = api(async (req, { id }) => {
  const b = await body(req);
  updateMemory(id, {
    text: b.text !== undefined ? str(b.text, "text", 1000) : undefined,
    enabled: b.enabled !== undefined ? b.enabled === true : undefined,
  });
  return json({ ok: true });
});

export const DELETE = api((_req, { id }) => {
  deleteMemory(id);
  return json({ ok: true });
});
