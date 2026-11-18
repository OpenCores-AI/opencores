import { api, json } from "@/lib/server/api";
import { lockEnabled } from "@/lib/server/auth";
import { loadConfig } from "@/lib/server/config";
import { listChats, listProjects, listTasks } from "@/lib/server/store";
import { isRunning } from "@/lib/server/tasks";

/** Everything the sidebar needs. */
export const GET = api(() =>
  json({
    projects: listProjects(),
    chats: listChats().map((c) => ({ ...c, system_prompt: undefined })),
    tasks: listTasks().map((t) => ({ id: t.id, chat_id: t.chat_id, title: t.title, archived: t.archived, running: isRunning(t.id) })),
    lockEnabled: lockEnabled(),
    learnAsked: loadConfig().learn.asked,
  })
);
