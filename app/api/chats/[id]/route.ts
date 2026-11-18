import { api, body, HttpError, json, str } from "@/lib/server/api";
import { nextRun } from "@/lib/server/cron";
import { linkedCollections, setLinkedCollections } from "@/lib/server/library";
import { activeRun, stopRun } from "@/lib/server/runs";
import { syncScheduler } from "@/lib/server/scheduler";
import { deleteChat, getChat, getProject, getTask, listMessages, updateChat } from "@/lib/server/store";
import { isRunning } from "@/lib/server/tasks";

function load(id: string) {
  const chat = getChat(id);
  if (!chat) throw new HttpError(404, "Chat not found");
  return chat;
}

/**
 * Returns the chat with its messages (and its task, for a task chat) and marks it as read.
 * `answering` is true while an answer is still being written (GET /api/chats/:id/run follows it).
 */
export const GET = api((req, { id }) => {
  let chat = load(id);
  // peek=1 is used by background polling, which must not clear the unread mark.
  if (chat.unread && new URL(req.url).searchParams.get("peek") !== "1") chat = updateChat(id, { unread: false })!;
  const task = chat.task_id ? getTask(chat.task_id) : undefined;
  return json({
    chat,
    messages: listMessages(id),
    collectionIds: linkedCollections("chat", id),
    answering: activeRun(id) !== null,
    task: task ? { ...task, running: isRunning(task.id), next_run: task.archived ? null : nextRun(task.cron) } : null,
  });
});

export const PATCH = api(async (req, { id }) => {
  const chat = load(id);
  const b = await body(req);
  const patch: { title?: string; projectId?: string | null; pinned?: boolean } = {};
  if (b.title !== undefined) patch.title = str(b.title, "title", 200);
  if (b.pinned !== undefined) patch.pinned = b.pinned === true;
  if (b.projectId !== undefined) {
    if (chat.task_id) throw new HttpError(400, "A task chat cannot be moved into a project");
    if (b.projectId === null || b.projectId === "") patch.projectId = null;
    else if (typeof b.projectId === "string" && getProject(b.projectId)) patch.projectId = b.projectId;
    else throw new HttpError(404, "Project not found");
  }
  if (Array.isArray(b.collectionIds)) setLinkedCollections("chat", id, b.collectionIds.filter((x) => typeof x === "string"));
  return json(updateChat(id, patch));
});

/** Deleting a task chat deletes its task. */
export const DELETE = api((_req, { id }) => {
  const chat = load(id);
  stopRun(id); // an answer still being written for this chat stops with it
  deleteChat(id);
  if (chat.task_id) syncScheduler();
  return json({ ok: true });
});
