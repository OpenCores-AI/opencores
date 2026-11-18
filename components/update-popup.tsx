"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowUpCircle, Minus } from "lucide-react";
import { useT } from "@/components/i18n";
import { Button } from "@/components/ui/button";
import type { Key } from "@/lib/i18n";
import { api, store } from "@/lib/client";

type Info = { current: string; latest: string; updateAvailable: boolean; signed: boolean; upgradeRequired: boolean; auto: boolean; manifest: { notes?: string } | null; command: string };
type Run = { state: "idle" | "running" | "done" | "failed"; step?: string; version?: string; error?: string };
const STEPS: Record<string, Key> = {
  starting: "update.stepStarting",
  fetching: "update.stepFetching",
  verifying: "update.stepVerifying",
  installing: "update.stepInstalling",
  restarting: "update.stepRestarting",
};

/**
 * Shown on every screen while a newer signed release is known. It can be minimised to a
 * badge but not dismissed for that version. Nothing is installed without the click, unless
 * update.auto is on.
 */
export function UpdatePopup({ onHiveEvent }: { onHiveEvent: (fn: (e: { type: string }) => void) => () => void }) {
  const t = useT();
  const [info, setInfo] = useState<Info | null>(null);
  const [run, setRun] = useState<Run>({ state: "idle" });
  const [min, setMin] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api<{ info: Info | null; run: Run }>("/api/update");
      setInfo(d.info);
      setRun(d.run);
      return d;
    } catch {
      return null;
    }
  }, []);
  const start = useCallback(async () => {
    try {
      setRun((await api<{ run: Run }>("/api/update", { method: "POST" })).run);
    } catch {}
  }, []);

  useEffect(() => {
    load().then((d) => {
      if (d?.info?.updateAvailable && d.info.signed) setMin(store.get("oc-update-min") === d.info.latest);
    });
    const timer = setInterval(load, 10 * 60_000);
    const off = onHiveEvent((e) => e.type === "update-available" && load());
    return () => {
      clearInterval(timer);
      off();
    };
  }, [load, onHiveEvent]);
  // While an update runs, follow its progress. The app restarts in the middle: keep trying.
  useEffect(() => {
    if (run.state !== "running") return;
    const timer = setInterval(load, 1500);
    return () => clearInterval(timer);
  }, [run.state, load]);
  // update.auto: start without the click.
  const autoKey = info?.updateAvailable && info.signed && info.auto && run.state === "idle" ? info.latest : "";
  useEffect(() => {
    if (autoKey) start();
  }, [autoKey, start]);

  const pending = info?.updateAvailable && info.signed;
  if (!pending && run.state === "idle") return null;
  if (!pending && run.state === "done" && !run.version) return null;
  const version = info?.latest || run.version || "";

  if (min && run.state === "idle")
    return (
      <button data-update-badge onClick={() => (setMin(false), store.set("oc-update-min", ""))} title={t("update.show")} className="fixed end-4 bottom-4 z-40 flex items-center gap-1.5 rounded-full border bg-popover px-3 py-1.5 text-xs shadow-md">
        <ArrowUpCircle className="size-4 text-sky-600" /> {version}
      </button>
    );

  return (
    <div data-update-popup role="status" className="fixed end-4 bottom-4 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-xl border bg-popover p-4 text-sm shadow-lg">
      <div className="flex items-start gap-2">
        <ArrowUpCircle className="mt-0.5 size-4 shrink-0 text-sky-600" />
        <p className="flex-1 font-medium">{run.state === "done" ? t("update.done", { version: run.version || version }) : t("update.available", { version })}</p>
        {run.state === "idle" && (
          <button aria-label={t("update.minimize")} title={t("update.minimize")} onClick={() => (setMin(true), store.set("oc-update-min", version))}>
            <Minus className="size-4" />
          </button>
        )}
      </div>
      {info?.upgradeRequired && run.state === "idle" && <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">{t("update.required")}</p>}
      {info?.manifest?.notes && run.state === "idle" && <p className="mt-2 max-h-24 overflow-y-auto text-xs whitespace-pre-wrap text-muted-foreground">{info.manifest.notes}</p>}
      {run.state === "running" && (
        <p className="mt-2 animate-pulse text-xs text-muted-foreground" data-update-step>
          {t("update.running")} {run.step && STEPS[run.step] ? t(STEPS[run.step]) : ""}
        </p>
      )}
      {run.state === "failed" && (
        <div className="mt-2 text-xs" data-update-failed>
          <p className="text-destructive">{t("update.failed", { error: run.error || "" })}</p>
          <p className="mt-1 text-muted-foreground">{t("update.byHand")}</p>
          <code className="mt-1 block rounded bg-muted px-2 py-1">opencores update</code>
        </div>
      )}
      {(run.state === "idle" || run.state === "failed") && pending && (
        <Button size="sm" className="mt-3" onClick={start} data-update-now>
          {t("update.now")}
        </Button>
      )}
    </div>
  );
}
