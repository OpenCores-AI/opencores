import { api, body, HttpError, json, str } from "@/lib/server/api";
import { cronError } from "@/lib/server/cron";
import { syncScheduler } from "@/lib/server/scheduler";
import { deleteTask, getTask, updateTask } from "@/lib/server/store";
import { taskView as view } from "@/lib/server/tasks";

/** Edits a task. archived: true stops the schedule and keeps the chat; false schedules it again. */
export const PATCH = api(async (req, { id }) => {
  if (!getTask(id)) throw new HttpError(404, "Task not found");
  const b = await body(req);
  const patch: { title?: string; cron?: string; prompt?: string; archived?: boolean } = {};
  if (b.title !== undefined) patch.title = str(b.title, "title", 200);
  if (b.prompt !== undefined) patch.prompt = str(b.prompt, "prompt");
  if (b.cron !== undefined) {
    patch.cron = str(b.cron, "cron", 100).split(/\s+/).join(" ");
    const error = cronError(patch.cron);
    if (error) throw new HttpError(400, error);
  }
  if (b.archived !== undefined) patch.archived = b.archived === true;
  const task = updateTask(id, patch)!;
  syncScheduler();
  return json(view(task));
});

/** Deletes the task and its chat. */
export const DELETE = api((_req, { id }) => {
  if (!getTask(id)) throw new HttpError(404, "Task not found");
  deleteTask(id);
  syncScheduler();
  return json({ ok: true });
});
