import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Meta, Step } from "./agent";
import { db } from "./db";
import { homeDir } from "./paths";
import { ftsAll } from "./text";

export type Project = { id: string; name: string; system_prompt: string; pinned: number; created_at: number };
export type Chat = {
  id: string;
  project_id: string | null;
  title: string;
  unread: number;
  pinned: number;
  task_id: string | null;
  kind: "chat" | "task" | "skill-builder";
  system_prompt: string;
  created_at: number;
  updated_at: number;
};
export type Message = {
  id: string;
  chat_id: string;
  role: "user" | "assistant";
  content: string;
  steps: Step[];
  meta: Meta;
  created_at: number;
};
export type Task = {
  id: string;
  title: string;
  cron: string;
  prompt: string;
  archived: number;
  chat_id: string;
  last_run_at: number | null;
  last_status: string | null;
  resumed_at: number | null;
  created_at: number;
};

export const DEFAULT_TITLE = "New chat";
export const newId = () => crypto.randomUUID();

// Projects
const PROJECT_COLS = "id, name, system_prompt, pinned, created_at";
export const listProjects = () => db().prepare(`SELECT ${PROJECT_COLS} FROM projects ORDER BY created_at ASC`).all() as Project[];
export const getProject = (id: string) =>
  db().prepare(`SELECT ${PROJECT_COLS} FROM projects WHERE id = ?`).get(id) as Project | undefined;
export function createProject(name: string, systemPrompt = ""): Project {
  const id = newId();
  db()
    .prepare("INSERT INTO projects (id, name, system_prompt, builtin, created_at) VALUES (?, ?, ?, 0, ?)")
    .run(id, name, systemPrompt, Date.now());
  return getProject(id)!;
}
export function updateProject(id: string, patch: { name?: string; systemPrompt?: string; pinned?: boolean }) {
  if (patch.name !== undefined) db().prepare("UPDATE projects SET name = ? WHERE id = ?").run(patch.name, id);
  if (patch.systemPrompt !== undefined)
    db().prepare("UPDATE projects SET system_prompt = ? WHERE id = ?").run(patch.systemPrompt, id);
  if (patch.pinned !== undefined) db().prepare("UPDATE projects SET pinned = ? WHERE id = ?").run(patch.pinned ? 1 : 0, id);
  return getProject(id);
}
/** Deletes the project. Its chats are deleted too when deleteChats is set, otherwise they move to "Chats". */
export function deleteProject(id: string, deleteChats: boolean) {
  db().transaction(() => {
    if (deleteChats) db().prepare("DELETE FROM chats WHERE project_id = ? AND task_id IS NULL").run(id);
    db().prepare("UPDATE chats SET project_id = NULL WHERE project_id = ?").run(id);
    db().prepare("DELETE FROM collection_links WHERE scope = 'project' AND target_id = ?").run(id);
    db().prepare("DELETE FROM projects WHERE id = ?").run(id);
  })();
}

// Chats
export const listChats = () => db().prepare("SELECT * FROM chats ORDER BY updated_at DESC").all() as Chat[];
export const getChat = (id: string) => db().prepare("SELECT * FROM chats WHERE id = ?").get(id) as Chat | undefined;
export function createChat(opts: {
  projectId?: string | null;
  title?: string;
  taskId?: string | null;
  kind?: Chat["kind"];
  systemPrompt?: string;
}): Chat {
  const id = newId();
  const now = Date.now();
  db()
    .prepare(
      "INSERT INTO chats (id, project_id, title, unread, created_at, updated_at, task_id, kind, system_prompt) VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?)"
    )
    .run(id, opts.projectId ?? null, opts.title || DEFAULT_TITLE, now, now, opts.taskId ?? null, opts.kind || "chat", opts.systemPrompt || "");
  return getChat(id)!;
}
export function updateChat(id: string, patch: { title?: string; projectId?: string | null; unread?: boolean; pinned?: boolean }) {
  if (patch.title !== undefined) db().prepare("UPDATE chats SET title = ? WHERE id = ?").run(patch.title, id);
  if (patch.projectId !== undefined)
    db().prepare("UPDATE chats SET project_id = ? WHERE id = ?").run(patch.projectId, id);
  if (patch.unread !== undefined) db().prepare("UPDATE chats SET unread = ? WHERE id = ?").run(patch.unread ? 1 : 0, id);
  if (patch.pinned !== undefined) db().prepare("UPDATE chats SET pinned = ? WHERE id = ?").run(patch.pinned ? 1 : 0, id);
  return getChat(id);
}
export const touchChat = (id: string) => db().prepare("UPDATE chats SET updated_at = ? WHERE id = ?").run(Date.now(), id);
/** Deletes a chat. A task chat takes its task with it: deleting the chat is how a task ends. */
export function deleteChat(id: string) {
  db().transaction(() => {
    db().prepare("DELETE FROM tasks WHERE chat_id = ?").run(id);
    db().prepare("DELETE FROM collection_links WHERE scope = 'chat' AND target_id = ?").run(id);
    db().prepare("DELETE FROM chats WHERE id = ?").run(id);
  })();
  // A maths reasoning kept for "Keep thinking" (app/api/chats/[id]/messages) goes with the chat.
  fs.rmSync(path.join(homeDir(), "maths", `${id}.json`), { force: true });
}

// Messages
type MessageRow = Omit<Message, "steps" | "meta"> & { steps: string; meta: string };
const parse = <T>(text: string, fallback: T): T => {
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
};
const toMessage = (r: MessageRow): Message => ({ ...r, steps: parse<Step[]>(r.steps, []), meta: parse<Meta>(r.meta, {}) });
export const listMessages = (chatId: string) =>
  (
    db().prepare("SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at ASC, rowid ASC").all(chatId) as MessageRow[]
  ).map(toMessage);
export function addMessage(chatId: string, role: "user" | "assistant", content: string, steps: Step[] = [], meta: Meta = {}): Message {
  const id = newId();
  const now = Date.now();
  db()
    .prepare("INSERT INTO messages (id, chat_id, role, content, steps, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(id, chatId, role, content, JSON.stringify(steps), JSON.stringify(meta), now);
  touchChat(chatId);
  return { id, chat_id: chatId, role, content, steps, meta, created_at: now };
}
export const deleteMessage = (id: string) => db().prepare("DELETE FROM messages WHERE id = ?").run(id);

// Search
export type SearchHit = { chat: Chat; titleMatch: boolean; snippets: { messageId: string; role: string; snippet: string }[] };
/** Full-text search over chat titles and message text, grouped by chat, best match first. */
export function searchChats(query: string, limit = 60): SearchHit[] {
  const match = ftsAll(query);
  if (!match) return [];
  const rows = db()
    .prepare(
      `SELECT kind, chat_id, ref_id, snippet(search_fts, 0, char(2), char(3), ' ... ', 14) AS snippet
       FROM search_fts WHERE search_fts MATCH ? ORDER BY bm25(search_fts) LIMIT ?`
    )
    .all(match, limit) as { kind: string; chat_id: string; ref_id: string; snippet: string }[];
  const hits = new Map<string, SearchHit>();
  for (const row of rows) {
    let hit = hits.get(row.chat_id);
    if (!hit) {
      const chat = getChat(row.chat_id);
      if (!chat) continue;
      hits.set(row.chat_id, (hit = { chat, titleMatch: false, snippets: [] }));
    }
    if (row.kind === "title") hit.titleMatch = true;
    else if (hit.snippets.length < 3) {
      const role = (db().prepare("SELECT role FROM messages WHERE id = ?").get(row.ref_id) as { role: string } | undefined)?.role;
      hit.snippets.push({ messageId: row.ref_id, role: role || "assistant", snippet: row.snippet });
    }
  }
  return [...hits.values()];
}

// Tasks
export const listTasks = () => db().prepare("SELECT * FROM tasks ORDER BY created_at ASC").all() as Task[];
export const getTask = (id: string) => db().prepare("SELECT * FROM tasks WHERE id = ?").get(id) as Task | undefined;
/** Creates a task together with the one chat that will hold all of its runs. */
export function createTask(t: { title: string; cron: string; prompt: string }): Task {
  const id = newId();
  db().transaction(() => {
    const chat = createChat({ title: t.title, taskId: id, kind: "task" });
    db()
      .prepare("INSERT INTO tasks (id, title, cron, prompt, enabled, archived, chat_id, created_at) VALUES (?, ?, ?, ?, 1, 0, ?, ?)")
      .run(id, t.title, t.cron, t.prompt, chat.id, Date.now());
  })();
  return getTask(id)!;
}
export function updateTask(id: string, patch: { title?: string; cron?: string; prompt?: string; archived?: boolean }) {
  const task = getTask(id);
  if (!task) return undefined;
  if (patch.title !== undefined) {
    db().prepare("UPDATE tasks SET title = ? WHERE id = ?").run(patch.title, id);
    db().prepare("UPDATE chats SET title = ? WHERE id = ?").run(patch.title, task.chat_id);
  }
  if (patch.cron !== undefined) db().prepare("UPDATE tasks SET cron = ? WHERE id = ?").run(patch.cron, id);
  if (patch.prompt !== undefined) db().prepare("UPDATE tasks SET prompt = ? WHERE id = ?").run(patch.prompt, id);
  if (patch.archived !== undefined) {
    // resumed_at marks when the schedule (re)started, so unarchiving does not count as a missed run.
    db()
      .prepare("UPDATE tasks SET archived = ?, enabled = ?, resumed_at = ? WHERE id = ?")
      .run(patch.archived ? 1 : 0, patch.archived ? 0 : 1, Date.now(), id);
  }
  if (patch.cron !== undefined && patch.archived === undefined)
    db().prepare("UPDATE tasks SET resumed_at = ? WHERE id = ?").run(Date.now(), id);
  return getTask(id);
}
export const recordTaskRun = (id: string, status: string) =>
  db().prepare("UPDATE tasks SET last_run_at = ?, last_status = ? WHERE id = ?").run(Date.now(), status, id);
export function deleteTask(id: string) {
  const task = getTask(id);
  if (task) deleteChat(task.chat_id);
}

/**
 * Removes every chat, project, task, page, skill, memory note, collection and map pin.
 * Config is kept, and so are downloaded map areas (delete those on the Map page).
 */
export function deleteAllData() {
  db().exec(`
    DELETE FROM messages; DELETE FROM chats; DELETE FROM tasks; DELETE FROM projects;
    DELETE FROM page_versions; DELETE FROM pages;
    DELETE FROM skill_files; DELETE FROM skills; DELETE FROM skills_fts;
    DELETE FROM memory;
    DELETE FROM chunks; DELETE FROM documents; DELETE FROM collection_links; DELETE FROM collections; DELETE FROM chunks_fts;
    DELETE FROM search_fts;
    DELETE FROM map_pins;
  `);
  fs.rmSync(path.join(homeDir(), "maths"), { recursive: true, force: true });
}
