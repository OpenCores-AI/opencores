import { api, body, HttpError, json, str } from "@/lib/server/api";
import { createSkill } from "@/lib/server/library";
import { skillFromMarkdown } from "@/lib/server/text";

/** Imports a skill from one markdown file with `name` and `description` front matter. */
export const POST = api(async (req) => {
  const parsed = skillFromMarkdown(str((await body(req)).markdown, "markdown", 500_000));
  if (!parsed.name || !parsed.description) throw new HttpError(400, 'The file needs front matter with "name" and "description"');
  if (!parsed.body) throw new HttpError(400, "The skill has no instructions after the front matter");
  return json(createSkill({ ...parsed, name: parsed.name.slice(0, 100), description: parsed.description.slice(0, 500) }), 201);
});
