import { api, body, HttpError, json, str } from "@/lib/server/api";
import { deleteSkill, filesFrom, getSkill, updateSkill } from "@/lib/server/library";

export const PATCH = api(async (req, { id }) => {
  if (!getSkill(id)) throw new HttpError(404, "Skill not found");
  const b = await body(req);
  return json(
    updateSkill(id, {
      name: b.name !== undefined ? str(b.name, "name", 100) : undefined,
      description: b.description !== undefined ? str(b.description, "description", 500) : undefined,
      body: b.body !== undefined ? str(b.body, "body", 100_000) : undefined,
      enabled: b.enabled !== undefined ? b.enabled === true : undefined,
      files: filesFrom(b.files),
    })
  );
});

export const DELETE = api((_req, { id }) => {
  if (!getSkill(id)) throw new HttpError(404, "Skill not found");
  deleteSkill(id);
  return json({ ok: true });
});
