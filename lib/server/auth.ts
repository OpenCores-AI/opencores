import crypto from "node:crypto";
import { loadConfig, updateConfig } from "./config";

export const SESSION_COOKIE = "oc_session";

// Session tokens live in memory only: restarting the server locks the app again.
const g = globalThis as unknown as { __ocSessions?: Set<string> };
const sessions = (g.__ocSessions ??= new Set<string>());

function hashPassphrase(passphrase: string, salt: string): string {
  return crypto.scryptSync(passphrase, Buffer.from(salt, "hex"), 64).toString("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const x = crypto.createHash("sha256").update(a).digest();
  const y = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(x, y);
}

export const lockEnabled = () => loadConfig().lock.enabled;

export function verifyPassphrase(passphrase: string): boolean {
  const { lock } = loadConfig();
  if (!lock.enabled || !lock.salt || !lock.hash) return false;
  return safeEqual(hashPassphrase(passphrase, lock.salt), lock.hash);
}

export function enableLock(passphrase: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = hashPassphrase(passphrase, salt);
  updateConfig((c) => {
    c.lock = { enabled: true, salt, hash };
  });
  sessions.clear();
}

export function disableLock() {
  updateConfig((c) => {
    c.lock = { enabled: false, salt: "", hash: "" };
  });
  sessions.clear();
}

export function createSession(): string {
  const token = crypto.randomBytes(32).toString("hex");
  sessions.add(token);
  return token;
}

export const dropSession = (token: string | undefined) => token && sessions.delete(token);
export const sessionValid = (token: string | undefined) => !!token && sessions.has(token);

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict`;
}
export const clearCookie = () => `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;

export function cookieFrom(req: Request): string | undefined {
  const header = req.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === SESSION_COOKIE) return v.join("=");
  }
  return undefined;
}
