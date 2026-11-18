import { api, body, HttpError, json, str } from "@/lib/server/api";
import { linkedCollections, setLinkedCollections } from "@/lib/server/library";
import { deleteProject, getProject, updateProject } from "@/lib/server/store";

function load(id: string) {
  const project = getProject(id);
  if (!project) throw new HttpError(404, "Project not found");
  return { ...project, collectionIds: linkedCollections("project", id) };
}

export const GET = api((_req, { id }) => json(load(id)));

export const PATCH = api(async (req, { id }) => {
  load(id);
  const b = await body(req);
  const patch: { name?: string; systemPrompt?: string; pinned?: boolean } = {};
  if (b.name !== undefined) patch.name = str(b.name, "name", 100);
  if (b.systemPrompt !== undefined) {
    if (typeof b.systemPrompt !== "string") throw new HttpError(400, "systemPrompt must be a string");
    patch.systemPrompt = b.systemPrompt.slice(0, 20000);
  }
  if (b.pinned !== undefined) patch.pinned = b.pinned === true;
  updateProject(id, patch);
  if (Array.isArray(b.collectionIds)) setLinkedCollections("project", id, b.collectionIds.filter((x) => typeof x === "string"));
  return json(load(id));
});

export const DELETE = api((req, { id }) => {
  load(id);
  deleteProject(id, new URL(req.url).searchParams.get("deleteChats") === "1");
  return json({ ok: true });
});
