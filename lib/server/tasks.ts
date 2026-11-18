import { runAgent } from "./agent";
import { buildContext } from "./context";
import { cronError, nextRun, parseSchedulePhrase } from "./cron";
import { hiveBusy } from "./hive";
import { LOCAL_TASK_PREFIX, localNoticeText, refreshLocalInfo } from "./local-info";
import { complete, extractJsonObject } from "./model";
import { addMessage, getChat, getTask, recordTaskRun, updateChat, type Task } from "./store";

export type ParsedTask = { title: string; cron: string; prompt: string; source: "model" | "fallback" };

const PARSE_PROMPT = `You convert a request for a recurring task into JSON. The request may be in any language.
Reply with only a JSON object with these keys:
- "title": a short title, at most 6 words
- "cron": a 5-field cron expression (minute hour day-of-month month day-of-week) in the user's local time
- "prompt": the instruction to carry out at each run, without the schedule words

Example request: every weekday at 9 am summarize the top technology news
Example reply: {"title": "Technology news summary", "cron": "0 9 * * 1-5", "prompt": "Summarize the top technology news."}`;

/** Turns natural language into {title, cron, prompt}: model first, deterministic parser second. */
export async function parseTaskRequest(text: string): Promise<ParsedTask | null> {
  try {
    const raw = await complete(
      [
        { role: "system", content: PARSE_PROMPT },
        { role: "user", content: text },
      ],
      { signal: AbortSignal.timeout(60_000), extra: { temperature: 0, response_format: { type: "json_object" } } }
    );
    const v = extractJsonObject(raw)?.value;
    if (
      v &&
      typeof v.title === "string" &&
      typeof v.cron === "string" &&
      typeof v.prompt === "string" &&
      v.title.trim() &&
      v.prompt.trim() &&
      !cronError(v.cron)
    ) {
      return { title: v.title.trim().slice(0, 80), cron: v.cron.trim().split(/\s+/).join(" "), prompt: v.prompt.trim(), source: "model" };
    }
  } catch {
    // Model unreachable or bad output: fall through to the deterministic parser.
  }
  const parsed = parseSchedulePhrase(text);
  return parsed ? { ...parsed, source: "fallback" } : null;
}

const g = globalThis as unknown as { __ocRunning?: Set<string> };
const running = (g.__ocRunning ??= new Set<string>());
export const isRunning = (id: string) => running.has(id);

/** A task as the API returns it: with its running state, next run and unread mark. */
export const taskView = (t: Task) => ({
  ...t,
  running: isRunning(t.id),
  next_run: t.archived ? null : nextRun(t.cron),
  unread: getChat(t.chat_id)?.unread ?? 0,
});

/**
 * Runs a task with the Research agent and appends the result to the task's own chat as a new
 * assistant message, marking the chat unread. Earlier runs are not sent to the model, and a
 * scheduled run never asks the hive: nobody is there to see what would be sent.
 */
export async function runTask(id: string): Promise<void> {
  const task = getTask(id);
  const chat = task && getChat(task.chat_id);
  if (!task || !chat) throw new Error("Task not found");
  if (running.has(id)) return;
  running.add(id);
  hiveBusy();
  const startedAt = Date.now();
  let status = "ok";
  try {
    // The "refresh my local emergency info" template updates the collection, then reports here.
    if (task.prompt.startsWith(LOCAL_TASK_PREFIX)) {
      const res = await refreshLocalInfo();
      if (!res.ok) throw new Error(res.error || "The lookup did not work");
      if (getTask(id)) addMessage(chat.id, "assistant", localNoticeText(res.place), [], { run: startedAt });
      return;
    }
    const ctx = buildContext(chat, [{ role: "user", content: task.prompt }], { research: true, query: task.prompt });
    const result = await runAgent({
      messages: ctx.messages,
      task: task.prompt,
      research: true,
      code: false,
      effort: "auto",
      hive: { ask: false, auto: false },
      signal: AbortSignal.timeout(20 * 60_000),
    });
    if (!getTask(id)) return; // deleted while running
    addMessage(chat.id, "assistant", result.content || "The model returned an empty answer.", result.steps, {
      ...result.meta,
      ...ctx.meta,
      run: startedAt,
    });
  } catch (err) {
    status = "error";
    if (getTask(id))
      addMessage(chat.id, "assistant", `This run failed: ${err instanceof Error ? err.message : String(err)}`, [], { run: startedAt });
  } finally {
    running.delete(id);
    if (getTask(id)) {
      updateChat(chat.id, { unread: true });
      recordTaskRun(id, status);
    }
  }
}

/** Starts a run in the background. Returns false when the task is already running. */
export function startTask(id: string): boolean {
  if (running.has(id)) return false;
  runTask(id).catch((err) => console.error(`[tasks] task ${id} failed:`, err));
  return true;
}
