import { api, body, HttpError, json } from "@/lib/server/api";
import {
  cookieFrom, createSession, disableLock, enableLock, lockEnabled, sessionCookie, sessionValid, verifyPassphrase, clearCookie,
} from "@/lib/server/auth";

/** Lock status. Readable while locked so the UI knows to show the unlock screen. */
export const GET = api(
  (req) => {
    const enabled = lockEnabled();
    return json({ enabled, unlocked: !enabled || sessionValid(cookieFrom(req)) });
  },
  { skipLock: true }
);

/** Turns the passphrase lock on ({enabled: true, passphrase}) or off ({enabled: false, passphrase}). */
export const POST = api(async (req) => {
  const b = await body(req);
  const passphrase = typeof b.passphrase === "string" ? b.passphrase : "";
  if (b.enabled === true) {
    if (lockEnabled()) throw new HttpError(400, "The lock is already on");
    if (passphrase.length < 4) throw new HttpError(400, "Passphrase must be at least 4 characters");
    enableLock(passphrase);
    // Keep the current browser unlocked.
    return json({ enabled: true }, 200, { "set-cookie": sessionCookie(createSession()) });
  }
  if (!lockEnabled()) return json({ enabled: false });
  if (!verifyPassphrase(passphrase)) throw new HttpError(403, "Wrong passphrase");
  disableLock();
  return json({ enabled: false }, 200, { "set-cookie": clearCookie() });
});
