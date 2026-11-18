import { api, HttpError } from "@/lib/server/api";
import { getSkill } from "@/lib/server/library";
import { skillToMarkdown } from "@/lib/server/text";

/** The skill as a single markdown file with YAML front matter. */
export const GET = api((_req, { id }) => {
  const skill = getSkill(id);
  if (!skill) throw new HttpError(404, "Skill not found");
  const name = (skill.name.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "skill").toLowerCase().slice(0, 60);
  return new Response(skillToMarkdown(skill), {
    headers: {
      "content-type": "text/markdown; charset=utf-8",
      "content-disposition": `attachment; filename="${name}.md"`,
      "cache-control": "no-store",
    },
  });
});
