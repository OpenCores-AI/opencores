"use client";

import { useCallback, useEffect, useState } from "react";
import { useT } from "@/components/i18n";
import { ErrorNote } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { Key } from "@/lib/i18n";
import { api } from "@/lib/client";

// "Checks when answering" on the Learning page: the three answer-time switches (lib/server/agent.ts,
// learn/answer.py, learn/library.py) and the size of the verified-solution library, with a delete button.
// What each one measurably does is in learn/RSI-RESULTS.md.

type Checks = { code: boolean; math: boolean; library: boolean };
type State = { checks: Checks; library: { entries?: number } | null; python: boolean };

const ROWS: [keyof Checks, Key, Key][] = [
  ["code", "learnChecks.code", "learnChecks.codeHelp"],
  ["math", "learnChecks.math", "learnChecks.mathHelp"],
  ["library", "learnChecks.library", "learnChecks.libraryHelp"],
];

export function LearnChecks() {
  const t = useT();
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => api<State>("/api/learn/checks").then(setState).catch((e) => setError(String(e?.message || e))), []);
  useEffect(() => {
    load();
  }, [load]);
  if (!state) return null;
  const set = async (k: keyof Checks, v: boolean) => {
    try {
      const r = await api<{ checks: Checks }>("/api/learn/checks", { method: "PATCH", body: { [k]: v } });
      setState({ ...state, checks: r.checks });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const clear = async () => {
    if (!window.confirm(t("learnChecks.clearConfirm"))) return;
    await api("/api/learn/checks", { method: "DELETE" }).catch(() => {});
    load();
  };
  return (
    <section data-section="checks" className="flex flex-col gap-3 rounded-xl border p-4">
      <h2 className="text-sm font-semibold">{t("learnChecks.title")}</h2>
      <p className="text-sm leading-relaxed text-muted-foreground">{t("learnChecks.intro")}</p>
      {ROWS.map(([k, label, help]) => (
        <div key={k} className="flex items-start justify-between gap-4" data-check={k}>
          <div className="flex flex-col gap-0.5">
            <span className="text-sm">{t(label)}</span>
            <span className="text-xs leading-relaxed text-muted-foreground">{t(help)}</span>
          </div>
          <Switch checked={state.checks[k]} disabled={!state.python} onCheckedChange={(v) => set(k, v)} aria-label={t(label)} />
        </div>
      ))}
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground" data-library-count>
        <span>{t("learnChecks.libraryCount", { count: state.library?.entries ?? 0 })}</span>
        {(state.library?.entries ?? 0) > 0 && (
          <Button size="sm" variant="outline" onClick={clear}>
            {t("learnChecks.clear")}
          </Button>
        )}
      </div>
      {!state.python && <p className="text-xs text-muted-foreground">{t("learn.noPython")}</p>}
      {error && <ErrorNote text={error} />}
    </section>
  );
}
