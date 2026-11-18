import { api, body, json, str } from "@/lib/server/api";
import { createSkill, filesFrom, visibleSkills } from "@/lib/server/library";

// Skills that came with built-in content (the emergency packs) are not listed (lib/server/library.ts).
export const GET = api(() => json(visibleSkills()));

export const POST = api(async (req) => {
  const b = await body(req);
  return json(
    createSkill({
      name: str(b.name, "name", 100),
      description: str(b.description, "description", 500),
      body: str(b.body, "body", 100_000),
      files: filesFrom(b.files),
    }),
    201
  );
});
