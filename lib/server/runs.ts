// Answers that keep running when the page is closed.
//
// A chat answer (and an "Ask the hive" exchange, which can take minutes on a CPU-only machine while
// peers answer and the local model writes the final answer) runs here, on the server, not inside the
// HTTP request that started it. The request only watches: closing the tab, reloading or opening
// another page stops the watching, never the answer, which is stored in the chat when it is done.
// Coming back to the chat attaches to the same run (GET /api/chats/:id/run) and replays what it has
// produced so far. A run ends only when it finishes, when the user presses Stop (DELETE
// /api/chats/:id/run), when its chat is deleted, or at the time limit below, so an abandoned run
// never keeps the model busy forever.

/** One server-sent event, as the chat UI reads it (see app/api/chats/[id]/messages/route.ts). */
export type RunEvent = { type: string; [key: string]: unknown };

type Listener = (event: RunEvent | null) => void;

export type Run = {
  chatId: string;
  startedAt: number;
  signal: AbortSignal;
  /** True once the user (or the time limit) stopped it. */
  stopped: boolean;
  finished: boolean;
};

type RunState = Run & {
  controller: AbortController;
  events: RunEvent[];
  listeners: Set<Listener>;
  timer: ReturnType<typeof setTimeout>;
};

/**
 * The longest one answer may run, watched or not: 30 minutes by default (OPENCORES_RUN_MAX_MINUTES,
 * 1 to 240). The slowest real case measured: an "Ask the hive" question on a 4 tokens/s CPU (peers
 * up to 10 minutes, then the local model writes a long final answer and checks it, up to 5 minutes).
 */
export function runMaxMs(): number {
  const n = Number(process.env.OPENCORES_RUN_MAX_MINUTES);
  return (Number.isFinite(n) && n >= 1 && n <= 240 ? n : 30) * 60_000;
}
const MAX_EVENTS = 2000;

// One registry per server process, also when Next.js loads this module once per route.
const g = globalThis as unknown as { __opencoresRuns?: Map<string, RunState> };
const runs: Map<string, RunState> = (g.__opencoresRuns ??= new Map());

/** The chat's answer in progress, if any. */
export function activeRun(chatId: string): Run | null {
  const run = runs.get(chatId);
  return run && !run.finished ? run : null;
}

/** True while any chat is answering (a model server restart would break it). */
export const anyRunActive = () => [...runs.values()].some((r) => !r.finished);

/**
 * Starts `work` for a chat, detached from any request. `emit` sends an event to whoever is watching
 * and keeps it for anyone who attaches later. Returns null when the chat already has a run.
 * `onUnwatched` is called at the end if nobody was watching (to mark the chat unread).
 */
export function startRun(
  chatId: string,
  work: (run: Run, emit: (event: RunEvent) => void) => Promise<void>,
  opts: { onUnwatched?: () => void } = {}
): Run | null {
  if (activeRun(chatId)) return null;
  const controller = new AbortController();
  const run: RunState = {
    chatId,
    startedAt: Date.now(),
    controller,
    signal: controller.signal,
    stopped: false,
    finished: false,
    events: [],
    listeners: new Set(),
    timer: setTimeout(() => {
      run.stopped = true;
      controller.abort(new Error("time limit"));
    }, runMaxMs()),
  };
  run.timer.unref?.();
  runs.set(chatId, run);
  const emit = (event: RunEvent) => {
    keep(run, event);
    for (const l of run.listeners) l(event);
  };
  void (async () => {
    try {
      await work(run, emit);
    } catch (err) {
      emit({ type: "error", error: err instanceof Error ? err.message : String(err) });
    } finally {
      clearTimeout(run.timer);
      run.finished = true;
      if (runs.get(chatId) === run) runs.delete(chatId);
      const watched = run.listeners.size > 0;
      for (const l of run.listeners) l(null);
      run.listeners.clear();
      if (!watched) {
        try {
          opts.onUnwatched?.();
        } catch {}
      }
    }
  })();
  return run;
}

/** Stops the chat's answer in progress. The part produced so far is stored. */
export function stopRun(chatId: string): boolean {
  const run = runs.get(chatId);
  if (!run || run.finished) return false;
  run.stopped = true;
  run.controller.abort();
  return true;
}

/**
 * Keeps an event for replay, compactly: consecutive text deltas are joined, a "reset" drops the
 * answer text kept so far, and a step or hive note replaces its earlier versions.
 */
function keep(run: RunState, event: RunEvent) {
  const last = run.events[run.events.length - 1];
  if ((event.type === "delta" || event.type === "thinking") && last?.type === event.type) {
    run.events[run.events.length - 1] = { ...last, text: String(last.text ?? "") + String(event.text ?? "") };
    return;
  }
  if (event.type === "reset") {
    run.events = run.events.filter((e) => e.type !== "delta");
    return;
  }
  // The maths reasoning state is repeated while it runs (lib/server/agent.ts): keep only the latest.
  if (event.type === "maths") {
    const i = run.events.findIndex((e) => e.type === "maths");
    if (i >= 0) {
      run.events[i] = event;
      return;
    }
  }
  if ((event.type === "step" || event.type === "hive") && typeof event.index === "number") {
    const i = run.events.findIndex((e) => e.type === event.type && e.index === event.index);
    if (i >= 0) {
      run.events[i] = event;
      return;
    }
  }
  if (run.events.length < MAX_EVENTS) run.events.push(event);
}

/**
 * A server-sent event stream that replays the run's events so far, then follows it until it ends.
 * Cancelling the stream (the page went away) only stops the watching.
 */
export function watchRun(run: Run): ReadableStream<Uint8Array> {
  const state = run as RunState;
  const encoder = new TextEncoder();
  let listener: Listener | null = null;
  return new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: RunEvent) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          if (listener) state.listeners.delete(listener);
        }
      };
      for (const event of state.events) send(event);
      if (state.finished) {
        controller.close();
        return;
      }
      listener = (event) => {
        if (event) return send(event);
        try {
          controller.close();
        } catch {}
      };
      state.listeners.add(listener);
    },
    cancel() {
      if (listener) state.listeners.delete(listener);
    },
  });
}

export const SSE_HEADERS = {
  "content-type": "text/event-stream; charset=utf-8",
  "cache-control": "no-cache, no-transform",
  "x-accel-buffering": "no",
};
