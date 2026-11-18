import { cookieFrom, lockEnabled, sessionValid } from "./auth";
import { localizeError } from "./errors";

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** A JSON response. A top-level "error" text is given in the interface language (see errors.ts). */
export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(withLocalError(data)), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
  });
function withLocalError(data: unknown): unknown {
  if (!data || typeof data !== "object" || Array.isArray(data)) return data;
  const error = (data as { error?: unknown }).error;
  return typeof error === "string" ? { ...data, error: localizeError(error) } : data;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function hostname(host: string): string {
  if (host.startsWith("[")) return host.slice(0, host.indexOf("]") + 1);
  return host.split(":")[0];
}

/**
 * Rejects requests that did not come from this machine's own browser tab:
 * a foreign Host header (DNS rebinding) or a cross-origin page (CSRF).
 */
export function checkLocalOrigin(req: Request): Response | null {
  const host = req.headers.get("host") || "";
  if (!LOCAL_HOSTS.has(hostname(host))) return json({ error: "Forbidden host" }, 403);
  const origin = req.headers.get("origin");
  if (origin) {
    let originHost = "";
    try {
      originHost = new URL(origin).host;
    } catch {}
    if (originHost !== host) return json({ error: "Cross-origin request refused" }, 403);
  } else if (req.method !== "GET" && req.headers.get("sec-fetch-site") === "cross-site") {
    return json({ error: "Cross-origin request refused" }, 403);
  }
  return null;
}

export function checkLock(req: Request): Response | null {
  if (lockEnabled() && !sessionValid(cookieFrom(req))) return json({ error: "Locked" }, 401);
  return null;
}

type Ctx = { params: Promise<Record<string, string>> };
type Handler = (req: Request, params: Record<string, string>) => Promise<Response> | Response;

/** Wraps a route handler with the origin check, the lock check and JSON error handling. */
export function api(handler: Handler, opts: { skipLock?: boolean } = {}) {
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    const denied = checkLocalOrigin(req) || (opts.skipLock ? null : checkLock(req));
    if (denied) return denied;
    try {
      return await handler(req, await ctx.params);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      console.error(err);
      return json({ error: err instanceof Error ? err.message : "Internal error" }, 500);
    }
  };
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    const data = await req.json();
    if (data && typeof data === "object") return data as T;
  } catch {}
  throw new HttpError(400, "Invalid JSON body");
}

export function str(value: unknown, name: string, max = 20000): string {
  if (typeof value !== "string" || !value.trim()) throw new HttpError(400, `${name} is required`);
  if (value.length > max) throw new HttpError(400, `${name} is too long`);
  return value.trim();
}
