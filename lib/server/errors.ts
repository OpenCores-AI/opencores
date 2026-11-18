import { en, type Key } from "../i18n";
import { st } from "./i18n";

// Server error messages in the interface language.
//
// Routes throw errors with their English text (the text API clients and the tests see when the
// language is English). Before a response leaves the server, json() in api.ts passes the "error"
// field through localizeError(): when the English text is one of the "error.*" messages of
// lib/i18n/locales/en.json, it is replaced by that message in the chosen language, with the
// values it contained ({name}, {max}, ...) carried over. Unknown texts are left as they are.

type Pattern = { key: Key; re: RegExp; vars: string[] };
let patterns: Pattern[] | null = null;

function compile(): Pattern[] {
  if (patterns) return patterns;
  patterns = [];
  for (const [key, text] of Object.entries(en as Record<string, string>)) {
    if (!key.startsWith("error.") || typeof text !== "string") continue;
    const vars: string[] = [];
    // "{name} is required" -> /^(.+?) is required$/ with vars ["name"]
    const source = text
      .split(/(\{\w+\})/)
      .map((part) => {
        const m = part.match(/^\{(\w+)\}$/);
        if (m) {
          vars.push(m[1]);
          return "([\\s\\S]+?)";
        }
        return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      })
      .join("");
    patterns.push({ key: key as Key, re: new RegExp(`^${source}$`), vars });
  }
  // Fixed messages before ones with values ("Model name is required" before "{name} is required"),
  // then longer (more specific) ones first.
  patterns.sort((a, b) => a.vars.length - b.vars.length || b.re.source.length - a.re.source.length);
  return patterns;
}

/** The message in the interface language when it is a known server error; otherwise unchanged. */
export function localizeError(message: string): string {
  if (typeof message !== "string" || !message) return message;
  for (const p of compile()) {
    const m = message.match(p.re);
    if (!m) continue;
    const vars: Record<string, string> = {};
    p.vars.forEach((name, i) => (vars[name] = m[i + 1]));
    try {
      return st(p.key, vars);
    } catch {
      return message;
    }
  }
  return message;
}
