import { api, body, json, str } from "@/lib/server/api";
import { createProject, listProjects } from "@/lib/server/store";

export const GET = api(() => json(listProjects()));

export const POST = api(async (req) => {
  const b = await body(req);
  const prompt = typeof b.systemPrompt === "string" ? b.systemPrompt.slice(0, 20000) : "";
  return json(createProject(str(b.name, "name", 100), prompt), 201);
});
