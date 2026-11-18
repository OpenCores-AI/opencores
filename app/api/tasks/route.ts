import { api, body, HttpError, json, str } from "@/lib/server/api";
import { cronError } from "@/lib/server/cron";
import { syncScheduler } from "@/lib/server/scheduler";
import { createTask, listTasks } from "@/lib/server/store";
import { taskView as view } from "@/lib/server/tasks";

export const GET = api(() => json(listTasks().map(view)));

/** Creates the task and its chat. */
export const POST = api(async (req) => {
  const b = await body(req);
  const cron = str(b.cron, "cron", 100).split(/\s+/).join(" ");
  const error = cronError(cron);
  if (error) throw new HttpError(400, error);
  const task = createTask({ title: str(b.title, "title", 200), cron, prompt: str(b.prompt, "prompt") });
  syncScheduler();
  return json(view(task), 201);
});
