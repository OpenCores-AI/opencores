"use client";

import { useEffect, useId, useState } from "react";
import { useApp } from "@/components/app-shell";
import { useT } from "@/components/i18n";

/**
 * Draws a mermaid diagram. The library is bundled with the app and runs with its "strict"
 * security level: labels are escaped, click handlers and links are off, and the result is
 * sanitized by the library before it is put in the page. Nothing is loaded from the network.
 */
export function Mermaid({ code }: { code: string }) {
  const t = useT();
  const { dark } = useApp();
  const id = "m" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [svg, setSvg] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    (async () => {
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: dark ? "dark" : "default", fontFamily: "ui-sans-serif, system-ui, sans-serif" });
        const out = await mermaid.render(id, code);
        if (current) {
          setSvg(out.svg);
          setFailed(false);
        }
      } catch {
        document.getElementById("d" + id)?.remove(); // mermaid leaves an error node behind
        if (current) setFailed(true);
      }
    })();
    return () => {
      current = false;
    };
  }, [code, dark, id]);

  if (failed) return <p className="px-3 py-2 text-xs text-muted-foreground" data-mermaid="error">{t("diagram.error")}</p>;
  return <div className="mermaid-diagram overflow-x-auto p-3" data-mermaid="ok" dangerouslySetInnerHTML={{ __html: svg }} />;
}
