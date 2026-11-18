import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import "katex/dist/katex.min.css";
import { AppShell } from "@/components/app-shell";
import { I18nProvider } from "@/components/i18n";
import { UnlockScreen } from "@/components/unlock-screen";
import { langInfo } from "@/lib/i18n/languages";
import { lockEnabled, SESSION_COOKIE, sessionValid } from "@/lib/server/auth";
import { loadConfig } from "@/lib/server/config";
import { loadDict } from "@/lib/server/i18n";
import { legalStatus } from "@/lib/server/safety";

export const metadata: Metadata = {
  title: "OpenCores",
  description: "Local chat interface for the Core models",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

// Every page depends on the lock state and the language, so nothing is prerendered.
export const dynamic = "force-dynamic";

// Runs before the first paint so the saved theme (light, dark or system) never flashes.
const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("oc-theme")||"system";var d=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light"}catch(e){}})()`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const locked = lockEnabled() && !sessionValid(jar.get(SESSION_COOKIE)?.value);
  const lang = langInfo(loadConfig().lang);
  return (
    <html lang={lang.code} dir={lang.dir} className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="h-full overflow-hidden">
        <I18nProvider lang={lang.code} dict={loadDict(lang.code)}>
          {locked ? <UnlockScreen /> : <AppShell disclaimerNeeded={!legalStatus().accepted}>{children}</AppShell>}
        </I18nProvider>
      </body>
    </html>
  );
}
