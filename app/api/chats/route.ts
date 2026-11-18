import { api, body, HttpError, json } from "@/lib/server/api";
import { SKILL_BUILDER_PROMPT } from "@/lib/server/context";
import { createChat, getProject, listChats } from "@/lib/server/store";

export const GET = api(() => json(listChats()));

export const POST = api(async (req) => {
  const b = await body(req);
  // "Create with Core": a chat whose system prompt interviews the user and writes a skill.
  if (b.skillBuilder === true) return json(createChat({ title: "New skill", kind: "skill-builder", systemPrompt: SKILL_BUILDER_PROMPT }), 201);
  let projectId: string | null = null;
  if (typeof b.projectId === "string" && b.projectId) {
    if (!getProject(b.projectId)) throw new HttpError(404, "Project not found");
    projectId = b.projectId;
  }
  return json(createChat({ projectId }), 201);
});
