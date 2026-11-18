"use client";

import { createContext, useContext, useMemo } from "react";
import { makeT, type Translate } from "@/lib/i18n";
import { langInfo } from "@/lib/i18n/languages";
import { setLocale } from "@/lib/client";

type I18n = { t: Translate; lang: string; dir: "ltr" | "rtl" };
const Ctx = createContext<I18n | null>(null);

/** Gives client components the translate function for the language chosen in the settings. */
export function I18nProvider({ lang, dict, children }: { lang: string; dict: Record<string, string>; children: React.ReactNode }) {
  setLocale(lang); // dates and numbers use the same language
  const value = useMemo<I18n>(() => ({ t: makeT(lang, dict), lang, dir: langInfo(lang).dir }), [lang, dict]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}
export const useT = () => useI18n().t;
