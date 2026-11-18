// Fails the build when a translation is incomplete or malformed. Runs before `npm run build`.
// For every language in lib/i18n/locales: same keys as English, same {placeholders} and %s
// counts, well-formed plurals with an "other" branch, and a glossary note at the top.
import fs from "node:fs";
import path from "node:path";

const dir = path.join("lib", "i18n", "locales");
const en = JSON.parse(fs.readFileSync(path.join(dir, "en.json"), "utf8"));
const codes = [...fs.readFileSync(path.join("lib", "i18n", "languages.ts"), "utf8").matchAll(/code: "([\w-]+)"/g)].map((m) => m[1]);
const keys = Object.keys(en).filter((k) => k !== "_glossary");
const problems = [];

/** Placeholders outside plural bodies, plus the plural variables. */
function shape(text) {
  const vars = new Set();
  let balance = 0;
  for (const ch of text) balance += ch === "{" ? 1 : ch === "}" ? -1 : 0;
  for (const m of text.matchAll(/\{\s*(\w+)\s*(,\s*plural\s*,)?/g)) if (m[2] || /^\{\s*\w+\s*\}/.test(text.slice(m.index))) vars.add(m[1]);
  return { vars: [...vars].sort().join(","), balanced: balance === 0, percent: (text.match(/%s/g) || []).length, plural: /,\s*plural\s*,/.test(text) };
}

for (const code of codes) {
  if (code === "en") continue;
  const file = path.join(dir, `${code}.json`);
  if (!fs.existsSync(file)) {
    problems.push(`${code}: missing file ${file}`);
    continue;
  }
  let dict;
  try {
    dict = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    problems.push(`${code}: not valid JSON (${err.message})`);
    continue;
  }
  if (typeof dict._glossary !== "string" || !dict._glossary.trim()) problems.push(`${code}: no _glossary note`);
  for (const key of keys) {
    const value = dict[key];
    if (typeof value !== "string" || !value.trim()) {
      problems.push(`${code}: missing "${key}"`);
      continue;
    }
    const a = shape(en[key]);
    const b = shape(value);
    if (!b.balanced) problems.push(`${code}: unbalanced braces in "${key}"`);
    if (a.vars !== b.vars) problems.push(`${code}: placeholders differ in "${key}" (${a.vars || "none"} vs ${b.vars || "none"})`);
    if (a.percent !== b.percent) problems.push(`${code}: %s count differs in "${key}"`);
    if (a.plural && !/other\s*\{/.test(value)) problems.push(`${code}: plural without "other" in "${key}"`);
  }
  for (const key of Object.keys(dict)) if (key !== "_glossary" && !(key in en)) problems.push(`${code}: unknown key "${key}"`);
}

if (problems.length) {
  console.error(`Translations: ${problems.length} problem(s)`);
  for (const p of problems.slice(0, 60)) console.error("  " + p);
  if (problems.length > 60) console.error(`  ... and ${problems.length - 60} more`);
  process.exit(1);
}
console.log(`Translations: ${codes.length} languages, ${keys.length} messages each, all complete.`);
