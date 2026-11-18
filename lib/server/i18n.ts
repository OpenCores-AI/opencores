import fs from "node:fs";
import path from "node:path";
import { en, makeT, type Key, type Vars } from "../i18n";
import { isLang } from "../i18n/languages";
import { loadConfig } from "./config";

const cache = new Map<string, Record<string, string>>();

/** The dictionary of one language, read from lib/i18n/locales. English when it cannot be read. */
export function loadDict(lang: string): Record<string, string> {
  if (!isLang(lang) || lang === "en") return en as Record<string, string>;
  let dict = cache.get(lang);
  if (!dict) {
    try {
      dict = JSON.parse(fs.readFileSync(path.join(/*turbopackIgnore: true*/ process.cwd(), "lib", "i18n", "locales", `${lang}.json`), "utf8"));
    } catch {
      dict = {};
    }
    cache.set(lang, dict!);
  }
  return dict!;
}

/** Translates a message on the server, in the language chosen in the settings. */
export function st(key: Key, vars?: Vars): string {
  const lang = loadConfig().lang;
  return makeT(lang, loadDict(lang))(key, vars);
}
