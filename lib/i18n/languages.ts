// The interface languages. English is the source; the others are in locales/<code>.json.
export const LANGUAGES = [
  { code: "en", name: "English", english: "English", dir: "ltr" },
  { code: "de", name: "Deutsch", english: "German", dir: "ltr" },
  { code: "fr", name: "Français", english: "French", dir: "ltr" },
  { code: "es-419", name: "Español (Latinoamérica)", english: "Rioplatense Spanish (use vos: tenés, podés, fijate; never tú or vosotros)", dir: "ltr" },
  { code: "pt-BR", name: "Português (Brasil)", english: "Brazilian Portuguese", dir: "ltr" },
  { code: "it", name: "Italiano", english: "Italian", dir: "ltr" },
  { code: "ru", name: "Русский", english: "Russian", dir: "ltr" },
  { code: "tr", name: "Türkçe", english: "Turkish", dir: "ltr" },
  { code: "id", name: "Bahasa Indonesia", english: "Indonesian", dir: "ltr" },
  { code: "hi", name: "हिन्दी", english: "Hindi", dir: "ltr" },
  { code: "zh-Hans", name: "简体中文", english: "Simplified Chinese", dir: "ltr" },
  { code: "ja", name: "日本語", english: "Japanese", dir: "ltr" },
  { code: "ko", name: "한국어", english: "Korean", dir: "ltr" },
  { code: "ar", name: "العربية", english: "Arabic", dir: "rtl" },
  { code: "he", name: "עברית", english: "Hebrew", dir: "rtl" },
] as const;

export type LangCode = (typeof LANGUAGES)[number]["code"];
export const isLang = (code: unknown): code is LangCode => LANGUAGES.some((l) => l.code === code);
export const langInfo = (code: string) => LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];

/** Picks the interface language for a system locale such as "es_AR.UTF-8" or "pt-BR". */
export function langFromLocale(locale: string): LangCode {
  const tag = locale.replace(/[.@].*$/, "").replace("_", "-").toLowerCase();
  const base = tag.split("-")[0];
  const byBase: Record<string, LangCode> = { es: "es-419", pt: "pt-BR", zh: "zh-Hans", iw: "he", in: "id" };
  return LANGUAGES.find((l) => l.code.toLowerCase() === tag)?.code || byBase[base] || LANGUAGES.find((l) => l.code === base)?.code || "en";
}
