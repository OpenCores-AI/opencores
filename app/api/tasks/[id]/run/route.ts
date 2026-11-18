import { api, HttpError, json } from "@/lib/server/api";
import { getTask } from "@/lib/server/store";
import { startTask } from "@/lib/server/tasks";

/** "Run now": starts the run in the background and returns at once. Poll GET /api/tasks for `running`. */
export const POST = api((_req, { id }) => {
  const task = getTask(id);
  if (!task) throw new HttpError(404, "Task not found");
  const started = startTask(id);
  return json({ started, running: true, chatId: task.chat_id }, 202);
});
