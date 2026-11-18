import { api, body, HttpError, json } from "@/lib/server/api";
import { clearCookie, cookieFrom, createSession, dropSession, lockEnabled, sessionCookie, verifyPassphrase } from "@/lib/server/auth";

/** The only route that works while locked: exchanges the passphrase for a session cookie. */
export const POST = api(
  async (req) => {
    if (!lockEnabled()) return json({ ok: true });
    const b = await body(req);
    if (typeof b.passphrase !== "string" || !verifyPassphrase(b.passphrase)) {
      await new Promise((r) => setTimeout(r, 500)); // slow down guessing
      throw new HttpError(403, "Wrong passphrase");
    }
    return json({ ok: true }, 200, { "set-cookie": sessionCookie(createSession()) });
  },
  { skipLock: true }
);

/** Lock now: ends this browser's session. */
export const DELETE = api(
  (req) => {
    dropSession(cookieFrom(req));
    return json({ ok: true }, 200, { "set-cookie": clearCookie() });
  },
  { skipLock: true }
);
