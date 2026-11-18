import path from "node:path";
import { continueMaths, runAgent, type AgentEvent } from "@/lib/server/agent";
import { api, body, HttpError, str } from "@/lib/server/api";
import { loadConfig } from "@/lib/server/config";
import { localizeError } from "@/lib/server/errors";
import { buildContext, fallbackTitle, generateTitle } from "@/lib/server/context";
import type { EffortSetting } from "@/lib/server/effort";
import { hiveBusy } from "@/lib/server/hive";
import { homeDir } from "@/lib/server/paths";
import { activeRun, SSE_HEADERS, startRun, watchRun } from "@/lib/server/runs";
import { requireAcceptance } from "@/lib/server/safety";
import { addMessage, DEFAULT_TITLE, deleteMessage, getChat, listMessages, updateChat } from "@/lib/server/store";

const EFFORTS = ["auto", "quick", "think", "deep"];

/**
 * Sends a user message (or regenerates the last answer) and streams the reply as
 * server-sent events: user, effort, thinking, plan, step, hive, delta, reset, title, done, error.
 *
 * The answer runs on the server, detached from this request (lib/server/runs.ts): leaving the page
 * does not stop it, and it is stored in the chat when it is done. GET /api/chats/:id/run attaches
 * to it again; DELETE /api/chats/:id/run is the Stop button. 409 while the chat is still answering.
 */
export const POST = api(async (req, { id }) => {
  requireAcceptance(); // 403 with a clear message until the terms, policy and disclaimer are accepted
  const chat = getChat(id);
  if (!chat) throw new HttpError(404, "Chat not found");
  if (activeRun(id)) throw new HttpError(409, "This chat is still answering");
  const b = await body(req);
  const low = loadConfig().lowPower === true;
  const research = b.research === true && !low; // no web research in low power mode
  const code = b.code === true;
  const effort = (EFFORTS.includes(b.effort as string) ? b.effort : "auto") as EffortSetting;
  const skillIds = Array.isArray(b.skillIds) ? b.skillIds.filter((x): x is string => typeof x === "string").slice(0, 8) : [];

  // Where the engine keeps a landed maths reasoning for "Keep thinking" (one per chat, 0600; removed with the chat).
  const mathsSave = path.join(homeDir(), "maths", `${id}.json`);

  // "Keep thinking": continue the reasoning of the last answer, which was landed at its budget, and replace it.
  if (b.continueMaths === true) {
    const all = listMessages(id);
    const last = all[all.length - 1];
    const m = last?.role === "assistant" ? last.meta.maths : undefined;
    if (!m?.landed || !m.next) throw new HttpError(400, "The last answer has no reasoning to continue");
    const run = startRun(id, async (run, send) => {
      try {
        const r = await continueMaths({ save: mathsSave, mode: m.mode, signal: run.signal, onEvent: (e: AgentEvent) => send(e) });
        if (r.status === "ok") {
          deleteMessage(last.id);
          const saved = addMessage(id, "assistant", r.content, [], { ...last.meta, ...r.meta, notes: [...(last.meta.notes || []).filter((n) => !r.meta.notes!.includes(n) && !/reasoning reached its limit/.test(n)), ...r.meta.notes!] });
          send({ type: "done", message: saved, stopped: false });
        } else if (r.status === "no_room") {
          send({ type: "maths_no_room", need: r.need, ctx: r.ctx });
          send({ type: "done", message: null, stopped: false });
        } else send(r.status === "stopped" ? { type: "done", message: null, stopped: true } : { type: "error", error: localizeError(r.error || "") });
      } catch (err) {
        send({ type: "error", error: localizeError(err instanceof Error ? err.message : String(err)) });
      }
    });
    if (!run) throw new HttpError(409, "This chat is still answering");
    return new Response(watchRun(run), { headers: SSE_HEADERS });
  }

  if (b.regenerate === true) {
    // Drop the answer(s) after the last user message and answer it again.
    const all = listMessages(id);
    while (all.length && all[all.length - 1].role === "assistant") deleteMessage(all.pop()!.id);
    if (!all.length) throw new HttpError(400, "Nothing to regenerate");
  } else {
    addMessage(id, "user", str(b.content, "content", 100_000));
  }

  hiveBusy(); // the user is using the model: lending to peers yields
  const history = listMessages(id);
  const userMessage = history[history.length - 1];
  const ctx = buildContext(chat, history, { research, code, page: b.page === true, diagram: b.diagram === true, skillIds, query: userMessage.content });
  const askWhenStuck = loadConfig().hive.askWhenStuck;

  const run = startRun(
    id,
    async (run, send) => {
      try {
        send({ type: "user", message: userMessage, context: ctx.meta });
        const result = await runAgent({
          messages: ctx.messages,
          task: userMessage.content,
          research,
          code,
          effort,
          hive: { ask: b.hive === true, auto: askWhenStuck },
          mathsSave,
          signal: run.signal,
          onEvent: (e: AgentEvent) => send(e),
        });
        // A stopped reply is stored as far as it got; an empty one is not stored, unless a question
        // already went to the hive (what was sent and what came back stay visible).
        const saved =
          result.content || result.steps.length || result.meta.hive?.length
            ? addMessage(id, "assistant", result.content, result.steps, { ...result.meta, ...ctx.meta })
            : null;

        if (chat.title === DEFAULT_TITLE && history.length === 1) {
          const title =
            saved && result.content && !run.signal.aborted
              ? await generateTitle(userMessage.content, result.content)
              : fallbackTitle(userMessage.content);
          updateChat(id, { title });
          send({ type: "title", title });
        }
        send({ type: "done", message: saved, stopped: run.signal.aborted });
      } catch (err) {
        send({ type: "error", error: localizeError(err instanceof Error ? err.message : String(err)) });
      }
    },
    // Finished while nobody was watching: mark the chat unread so the answer is noticed.
    { onUnwatched: () => getChat(id) && updateChat(id, { unread: true }) }
  );
  if (!run) throw new HttpError(409, "This chat is still answering");
  return new Response(watchRun(run), { headers: SSE_HEADERS });
});
