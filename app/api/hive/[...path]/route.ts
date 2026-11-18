import { checkLocalOrigin, checkLock, json } from "@/lib/server/api";
import { loadConfig, updateConfig } from "@/lib/server/config";
import { HIVE_DOWN, hiveFetch } from "@/lib/server/hive";
import { st } from "@/lib/server/i18n";
import type { Key } from "@/lib/i18n";

// The browser never talks to the hive daemon directly: these routes forward a fixed set of
// calls to its control port on 127.0.0.1, behind the same origin and lock checks as the rest.
const PEER = "[\\w.-]{1,120}";
const ALLOWED: Record<string, RegExp> = {
  GET: new RegExp(`^(status|peers|jobs/${PEER}|friends|messages|update|telemetry|reputation|events|learn/status)$`),
  POST: new RegExp(
    `^(enabled|lend|ask|busy|profile|telemetry|block|unblock|buzz|messages|friends/invite|friends/add|friends/${PEER}/(accept|decline|remove|block|learning)|jobs/${PEER}/verdict|learn/(sync|pair/start|pair/cancel|pair/join)|learn/devices/${PEER}/remove)$`
  ),
};

// The hive process answers errors with a code ("not_friends", "offline", ...). The code is kept
// in "code" for the page to act on, and "error" becomes a message in the interface language.
const HIVE_ERRORS: Record<string, Key> = {
  bad_code: "error.hiveBadCode",
  bad_invite: "error.hiveBadCode",
  bad_request: "error.hiveBadRequest",
  not_found: "error.hiveNotFound",
  blocked: "error.hiveBlocked",
  not_friends: "error.hiveNotFriends",
  rate_limited: "error.hiveRateLimited",
  too_many_requests: "error.hiveRateLimited",
  timeout: "error.hiveTimeout",
  offline: "error.hiveOffline",
  cooldown: "error.hiveCooldown",
  not_allowed: "error.hiveNotAllowed",
  internal_error: "error.hiveInternal",
  not_sharing: "error.hiveNotSharing",
  no_session: "error.hiveNoSession",
  no_request: "error.hiveNoSession",
};
function localizeHiveError(status: number, text: string): string {
  if (status < 400) return text;
  try {
    const data = JSON.parse(text);
    const key = data && typeof data.error === "string" ? HIVE_ERRORS[data.error] : undefined;
    if (key) return JSON.stringify({ ...data, code: data.error, error: st(key) });
  } catch {}
  return text;
}

async function forward(req: Request, ctx: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const denied = checkLocalOrigin(req) || checkLock(req);
  if (denied) return denied;
  const path = (await ctx.params).path.map(encodeURIComponent).join("/");
  if (!ALLOWED[req.method]?.test(decodeURIComponent(path))) return json({ error: "Not found" }, 404);

  // Server-sent events (messages, buzz, friend requests, updates): passed through as a stream.
  if (path === "events") {
    try {
      const upstream = await fetch(`http://127.0.0.1:${loadConfig().hive.controlPort}/events`, { signal: req.signal });
      if (!upstream.ok || !upstream.body) return json({ error: HIVE_DOWN, running: false }, 503);
      return new Response(upstream.body, {
        headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no" },
      });
    } catch {
      return json({ error: HIVE_DOWN, running: false }, 503);
    }
  }

  let payload: Record<string, unknown> | undefined;
  if (req.method === "POST") {
    payload = await req.json().catch(() => ({}));
    if (!payload || typeof payload !== "object") return json({ error: "Invalid JSON body" }, 400);
    // The on/off choice is also kept in the config file, where the CLI reads and writes it.
    if (path === "enabled" && typeof payload.enabled === "boolean") {
      const enabled = payload.enabled;
      updateConfig((c) => {
        c.hive.enabled = enabled;
      });
    }
  }
  try {
    const res = await hiveFetch("/" + path + new URL(req.url).search, { method: req.method, body: payload });
    // The Learning page maps the learning codes itself (learn/*), so those pass unchanged.
    const raw = await res.text();
    const text = path.startsWith("learn") ? raw : localizeHiveError(res.status, raw);
    return new Response(text, { status: res.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  } catch {
    return json({ error: HIVE_DOWN, running: false }, 503);
  }
}

export { forward as GET, forward as POST };
