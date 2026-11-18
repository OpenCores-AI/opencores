#!/usr/bin/env node
// Prints one user-facing message of the command line or the installer, in the chosen language.
//   node scripts/msg.mjs <key> [value ...]       each %s in the message takes the next value
//   node scripts/msg.mjs --languages             "code<TAB>name" for every interface language
//   node scripts/msg.mjs --guess <locale>        the interface language for a system locale
// The language is OPENCORES_LANG, else `lang` in config.json, else English. Messages live in
// lib/i18n/locales/<lang>.json under the keys "cli.*" and "install.*".
// Other scripts can import { message } from it.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const locales = path.join(root, "lib", "i18n", "locales");
const read = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return {};
  }
};
const languages = [...fs.readFileSync(path.join(root, "lib", "i18n", "languages.ts"), "utf8").matchAll(/code: "([\w-]+)", name: "([^"]+)"/g)].map((m) => ({ code: m[1], name: m[2] }));

function guess(locale) {
  const tag = String(locale || "").replace(/[.@].*$/, "").replace("_", "-").toLowerCase();
  const base = tag.split("-")[0];
  const byBase = { es: "es-419", pt: "pt-BR", zh: "zh-Hans", iw: "he", in: "id" };
  return languages.find((l) => l.code.toLowerCase() === tag)?.code || byBase[base] || languages.find((l) => l.code === base)?.code || "en";
}

/** The message for `key` in the chosen language; each %s takes the next value. */
export function message(key, ...values) {
  const home = process.env.OPENCORES_HOME || path.join(os.homedir(), ".opencores");
  let lang = process.env.OPENCORES_LANG || read(path.join(home, "config.json")).lang || "en";
  if (!languages.some((l) => l.code === lang)) lang = "en";
  const en = read(path.join(locales, "en.json"));
  const dict = lang === "en" ? en : read(path.join(locales, `${lang}.json`));
  let text = dict[key] || en[key] || key || "";
  for (const value of values) text = text.replace("%s", value);
  return text;
}

const realpath = (file) => {
  try {
    return fs.realpathSync(file);
  } catch {
    return file;
  }
};
const main = Boolean(process.argv[1]) && realpath(process.argv[1]) === realpath(fileURLToPath(import.meta.url));
const [first, ...rest] = main ? process.argv.slice(2) : [];
if (main && first === "--languages") {
  for (const l of languages) console.log(`${l.code}\t${l.name}`);
  process.exit(0);
}
if (main && first === "--guess") {
  console.log(guess(rest[0]));
  process.exit(0);
}
if (main && first === "--valid") process.exit(languages.some((l) => l.code === rest[0]) ? 0 : 1);
if (main) console.log(message(first, ...rest));
