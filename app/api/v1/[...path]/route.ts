import { json } from "@/lib/server/api";
import { safeEqual } from "@/lib/server/auth";
import { loadConfig } from "@/lib/server/config";
import { hiveBusy } from "@/lib/server/hive";
import { ACCEPTANCE_ERROR, legalStatus } from "@/lib/server/safety";

/** The second model id: the same model with its thinking mode on (see README, "Thinking mode"). */
const THINK_SUFFIX = "-think";

/**
 * Prepares a chat completion request for the model server. Everything the client sends
 * (tools, tool_choice, stream_options, max_tokens or max_completion_tokens, ...) passes
 * through unchanged, with two exceptions:
 *  - the model id: "<name>-think" is sent as "<name>" with thinking on;
 *  - thinking is off by default, because coding agents want answers and tool calls, not
 *    pages of reasoning. A client that sets chat_template_kwargs.enable_thinking itself wins.
 * Returns null when the body is not a JSON object; it is then forwarded as it came.
 */
function prepareChatBody(raw: string, modelName: string): string | null {
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  const think = b.model === modelName + THINK_SUFFIX;
  if (think) b.model = modelName;
  const kwargs = b.chat_template_kwargs && typeof b.chat_template_kwargs === "object" ? (b.chat_template_kwargs as Record<string, unknown>) : {};
  if (typeof kwargs.enable_thinking !== "boolean") kwargs.enable_thinking = think;
  b.chat_template_kwargs = kwargs;
  return JSON.stringify(b);
}

/** Adds the "-think" id to the model server's list, so clients that list models can offer it. */
function withThinkModel(text: string, modelName: string): string {
  try {
    const list = JSON.parse(text);
    if (!Array.isArray(list?.data)) return text;
    const base = list.data.find((m: { id?: string }) => m?.id === modelName) || list.data[0];
    if (base && !list.data.some((m: { id?: string }) => m?.id === modelName + THINK_SUFFIX)) {
      const id = modelName + THINK_SUFFIX;
      list.data.push({ ...base, id, ...(Array.isArray(base.aliases) ? { aliases: [id] } : {}) });
    }
    return JSON.stringify(list);
  } catch {
    return text;
  }
}

/**
 * OpenAI-compatible endpoint for other tools on this machine. Forwards /api/v1/* to the
 * model server (chat/completions, models, embeddings, ...) and keeps streaming intact.
 * Authenticated with the API key instead of the browser session.
 */
async function proxy(req: Request, ctx: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const cfg = loadConfig();
  const auth = req.headers.get("authorization") || "";
  const key = auth.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || "";
  if (!key || !safeEqual(key, cfg.apiKey)) {
    return json({ error: { message: "Invalid or missing API key", type: "invalid_request_error", code: "invalid_api_key" } }, 401);
  }

  // Requests that use the model need the terms, policy and disclaimer accepted (in the app or `opencores terms accept`).
  if (req.method === "POST" && !legalStatus().accepted) {
    return json({ error: { message: ACCEPTANCE_ERROR, type: "invalid_request_error", code: "terms_not_accepted" } }, 403);
  }

  const { path } = await ctx.params;
  const route = path.join("/");
  if (req.method === "POST") hiveBusy(); // the model is in use: lending to the hive yields
  const target = cfg.modelBaseUrl.replace(/\/+$/, "") + "/" + path.map(encodeURIComponent).join("/") + new URL(req.url).search;
  const headers = new Headers();
  for (const name of ["content-type", "accept"]) {
    const value = req.headers.get(name);
    if (value) headers.set(name, value);
  }
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  let body: BodyInit | null | undefined = hasBody ? req.body : undefined;
  if (req.method === "POST" && route === "chat/completions") {
    const raw = await req.text();
    body = prepareChatBody(raw, cfg.modelName) ?? raw;
  }
  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: req.method,
      headers,
      body,
      signal: req.signal,
      // Required by Node's fetch when the body is a stream.
      ...(body instanceof ReadableStream ? { duplex: "half" } : {}),
    } as RequestInit);
  } catch {
    return json({ error: { message: "The model server is not reachable", type: "server_error", code: "model_unreachable" } }, 502);
  }

  const out = new Headers();
  out.set("content-type", upstream.headers.get("content-type") || "application/json");
  out.set("cache-control", "no-cache, no-transform");
  out.set("x-accel-buffering", "no");
  if (req.method === "GET" && route === "models" && upstream.ok) {
    return new Response(withThinkModel(await upstream.text(), cfg.modelName), { status: upstream.status, headers: out });
  }
  return new Response(upstream.body, { status: upstream.status, headers: out });
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as DELETE };
