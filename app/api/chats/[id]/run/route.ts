import { api, HttpError, json } from "@/lib/server/api";
import { activeRun, SSE_HEADERS, stopRun, watchRun } from "@/lib/server/runs";
import { getChat } from "@/lib/server/store";

/**
 * The chat's answer in progress (lib/server/runs.ts). GET follows it as server-sent events, the same
 * events POST /api/chats/:id/messages sends, starting with a replay of what was produced so far; when
 * nothing is running it answers {running: false} as JSON. Leaving the page never stops an answer.
 */
export const GET = api((_req, { id }) => {
  if (!getChat(id)) throw new HttpError(404, "Chat not found");
  const run = activeRun(id);
  if (!run) return json({ running: false });
  return new Response(watchRun(run), { headers: SSE_HEADERS });
});

/** The Stop button: stops the answer in progress; the part written so far is stored. */
export const DELETE = api((_req, { id }) => {
  if (!getChat(id)) throw new HttpError(404, "Chat not found");
  return json({ stopped: stopRun(id) });
});
