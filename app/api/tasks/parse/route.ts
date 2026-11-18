import { api, body, HttpError, json, str } from "@/lib/server/api";
import { nextRun } from "@/lib/server/cron";
import { parseTaskRequest } from "@/lib/server/tasks";

/** Turns a natural language request into a task draft. Nothing is saved here. */
export const POST = api(async (req) => {
  const b = await body(req);
  const parsed = await parseTaskRequest(str(b.text, "text", 2000));
  if (!parsed)
    throw new HttpError(422, 'Could not work out a schedule. Try a phrase like "every day at 6 am ..." or fill in the fields by hand.');
  return json({ ...parsed, next_run: nextRun(parsed.cron) });
});
