import en from "./locales/en.json";

export type Dict = typeof en;
export type Key = Exclude<keyof Dict, "_glossary">;
export type Vars = Record<string, string | number>;
export type Translate = (key: Key, vars?: Vars) => string;

function closing(s: string, open: number): number {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === "{") depth++;
    else if (s[i] === "}" && --depth === 0) return i;
  }
  return -1;
}

/** Splits "one {# chat} other {# chats}" into its options. */
function pluralOptions(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  let i = 0;
  while (i < s.length) {
    const open = s.indexOf("{", i);
    if (open < 0) break;
    const end = closing(s, open);
    if (end < 0) break;
    out[s.slice(i, open).trim()] = s.slice(open + 1, end);
    i = end + 1;
  }
  return out;
}

/**
 * Fills a message: {name} placeholders and ICU-style plurals,
 * "{count, plural, one {# chat} other {# chats}}", with the language's own plural rules.
 */
export function format(lang: string, template: string, vars: Vars = {}): string {
  let out = "";
  let i = 0;
  while (i < template.length) {
    const open = template.indexOf("{", i);
    if (open < 0) return out + template.slice(i);
    const end = closing(template, open);
    if (end < 0) return out + template.slice(i);
    out += template.slice(i, open);
    const inner = template.slice(open + 1, end);
    const plural = inner.match(/^\s*(\w+)\s*,\s*plural\s*,([\s\S]*)$/);
    if (plural) {
      const n = Number(vars[plural[1]]);
      const options = pluralOptions(plural[2]);
      let category = "other";
      try {
        category = new Intl.PluralRules(lang).select(n);
      } catch {}
      const chosen = options[`=${n}`] ?? options[category] ?? options.other ?? "";
      let shown = String(n);
      try {
        shown = new Intl.NumberFormat(lang).format(n);
      } catch {}
      out += format(lang, chosen.replace(/#/g, shown), vars);
    } else {
      const value = vars[inner.trim()];
      out += value === undefined ? `{${inner}}` : String(value);
    }
    i = end + 1;
  }
  return out;
}

/** A translate function for one language. Keys missing from its dictionary fall back to English. */
export function makeT(lang: string, dict: Partial<Record<string, string>>): Translate {
  const source = en as Record<string, string>;
  return (key, vars) => format(lang, dict[key] ?? source[key] ?? key, vars);
}

export { en };
