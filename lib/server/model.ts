import { loadConfig } from "./config";

export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
export type ChatMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
};
export type ToolDef = {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
};

export type TurnResult = { content: string; toolCalls: ToolCall[] };

type Options = {
  messages: ChatMessage[];
  tools?: ToolDef[];
  signal?: AbortSignal;
  /** Extra body fields, e.g. temperature or response_format. */
  extra?: Record<string, unknown>;
  onDelta?: (text: string) => void;
  /** Reasoning text sent by the server in separate `reasoning_content` deltas. */
  onReasoning?: (text: string) => void;
};

export class ModelError extends Error {}

function endpoint(): { url: string; model: string } {
  const cfg = loadConfig();
  return { url: cfg.modelBaseUrl.replace(/\/+$/, "") + "/chat/completions", model: cfg.modelName };
}

async function post(payload: Record<string, unknown>, signal?: AbortSignal): Promise<Response> {
  const { url, model } = endpoint();
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model, ...payload }),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ModelError(
      `The model is not reachable at ${url}. Start it with "opencores start" or check the base URL in Settings.`
    );
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new ModelError(`The model returned HTTP ${res.status}: ${text.slice(0, 300)}`);
  }
  return res;
}

/** Streams one assistant turn. Text deltas go to onDelta; tool call fragments are assembled. */
export async function streamTurn(opts: Options): Promise<TurnResult> {
  const res = await post(
    {
      messages: opts.messages,
      stream: true,
      ...(opts.tools?.length ? { tools: opts.tools } : {}),
      ...opts.extra,
    },
    opts.signal
  );
  if (!res.body) throw new ModelError("The model returned an empty response.");

  let content = "";
  const calls: ToolCall[] = [];
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const handle = (line: string) => {
    if (!line.startsWith("data:")) return;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") return;
    let chunk: {
      choices?: {
        delta?: {
          content?: string | null;
          reasoning_content?: string | null;
          tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string } }[];
        };
      }[];
    };
    try {
      chunk = JSON.parse(data);
    } catch {
      return;
    }
    const delta = chunk.choices?.[0]?.delta;
    if (!delta) return;
    if (typeof delta.reasoning_content === "string" && delta.reasoning_content) opts.onReasoning?.(delta.reasoning_content);
    if (typeof delta.content === "string" && delta.content) {
      content += delta.content;
      opts.onDelta?.(delta.content);
    }
    for (const tc of delta.tool_calls || []) {
      const i = tc.index ?? 0;
      const call = (calls[i] ??= { id: "", type: "function", function: { name: "", arguments: "" } });
      if (tc.id) call.id = tc.id;
      if (tc.function?.name) call.function.name += tc.function.name;
      if (tc.function?.arguments) call.function.arguments += tc.function.arguments;
    }
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      handle(buffer.slice(0, nl).trimEnd());
      buffer = buffer.slice(nl + 1);
    }
  }
  if (buffer.trim()) handle(buffer.trim());

  const toolCalls = calls
    .filter((c) => c && c.function.name)
    .map((c, i) => ({ ...c, id: c.id || `call_${Date.now()}_${i}` }));
  return { content, toolCalls };
}

/** Non-streaming completion for short helper prompts (titles, schedule parsing). */
export async function complete(
  messages: ChatMessage[],
  opts: { signal?: AbortSignal; extra?: Record<string, unknown> } = {}
): Promise<string> {
  const res = await post(
    {
      messages,
      stream: false,
      // ChatML-style templates in llama-server honour this and skip the reasoning block.
      chat_template_kwargs: { enable_thinking: false },
      ...opts.extra,
    },
    opts.signal
  );
  const data = (await res.json()) as { choices?: { message?: { content?: string | null } }[] };
  return stripThinking(data.choices?.[0]?.message?.content || "");
}

/** Removes <think>...</think> blocks, including one that is still open. */
export function stripThinking(text: string): string {
  return splitThinking(text).visible;
}

/**
 * Separates reasoning written inline as <think>...</think> from the answer text.
 * A block that is still open (the stream has not reached </think>) counts as reasoning.
 */
export function splitThinking(text: string): { visible: string; thinking: string } {
  let thinking = "";
  const visible = text
    .replace(/<think>([\s\S]*?)(<\/think>|$)/g, (_m, inner: string) => {
      thinking += inner;
      return "";
    })
    .trimStart();
  return { visible, thinking };
}

/** Returns the first balanced JSON object found in the text, or null. */
export function extractJsonObject(text: string): { value: Record<string, unknown>; start: number; end: number } | null {
  for (let start = text.indexOf("{"); start >= 0; start = text.indexOf("{", start + 1)) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === '"') inString = false;
      } else if (ch === '"') inString = true;
      else if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) {
          try {
            const value = JSON.parse(text.slice(start, i + 1));
            if (value && typeof value === "object" && !Array.isArray(value)) return { value, start, end: i + 1 };
          } catch {}
          break;
        }
      }
    }
  }
  return null;
}
