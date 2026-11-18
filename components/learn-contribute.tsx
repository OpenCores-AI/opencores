"use client";

import { useCallback, useEffect, useState } from "react";
import { useT } from "@/components/i18n";
import { ErrorNote } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { api, formatTime } from "@/lib/client";

// "Help improve Core" on the Learning page: contribution on/off, Tier 2 on/off with its warning, what waits
// and what was sent, the exact preview, the local log, a new anonymous id, and deletion. See
// learn/CONTRIBUTION.md and PRIVACY-CONTRIBUTION.md.

type Status = {
  engine?: boolean;
  available?: boolean;
  asked: boolean;
  on: boolean;
  tier2: boolean;
  server: string | null;
  installation: string | null;
  waiting: { tier1: number; tier2: number };
  sent_items: number;
  last_sent: number | null;
  last_error: string | null;
  deletion_pending: boolean;
};
type Batch = { time: number; items: number; batch?: string; refused?: string; payload?: string };

export function LearnContribute({ busy }: { busy: boolean }) {
  const t = useT();
  const [s, setS] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<{ payload: { items: unknown[] } | null } | null>(null);
  const [log, setLog] = useState<Batch[] | null>(null);
  const [working, setWorking] = useState(false);

  const load = useCallback(async () => {
    try {
      setS(await api<Status>("/api/learn/contribute"));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
    }
  }, [t]);
  useEffect(() => {
    load();
  }, [load]);

  const act = async (body: Record<string, unknown>) => {
    setError("");
    setMessage("");
    setWorking(true);
    try {
      return await api<Record<string, unknown>>("/api/learn/contribute", { method: "POST", body });
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
      return null;
    } finally {
      setWorking(false);
      load();
    }
  };
  if (!s || !s.engine) return null;
  const waiting = (s.waiting?.tier1 || 0) + (s.waiting?.tier2 || 0);
  const disabled = busy || working;

  return (
    <section data-section="contribute" className="flex flex-col gap-3 rounded-xl border p-4">
      <h2 className="text-sm font-semibold">{t("contribute.title")}</h2>
      <p className="text-sm leading-relaxed text-muted-foreground">{t("contribute.intro")}</p>

      <div className="flex flex-col gap-1">
        <label className="flex items-center justify-between gap-3 text-sm">
          {t("contribute.switch")}
          <Switch data-contribute-switch checked={s.on} disabled={disabled} onCheckedChange={(v) => act({ action: "set", on: v })} />
        </label>
        <p className="text-xs leading-relaxed text-muted-foreground">{t("contribute.switchNote")}</p>
      </div>

      <div className="flex flex-col gap-1">
        <label className="flex items-center justify-between gap-3 text-sm">
          {t("contribute.tier2")}
          <Switch data-contribute-tier2 checked={s.tier2} disabled={disabled || !s.on} onCheckedChange={(v) => act({ action: "tier2", on: v })} />
        </label>
        <p className="text-xs leading-relaxed text-muted-foreground" data-contribute-tier2-warn>
          {t("contribute.tier2Warn")}
        </p>
      </div>

      {s.on && !s.available && (
        <p data-contribute-unavailable className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          {t("contribute.unavailable")}
        </p>
      )}
      {s.deletion_pending && (
        <p data-contribute-deletion-pending className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          {t("contribute.deletionPending")}
        </p>
      )}

      <div className="flex flex-col gap-0.5 text-sm" data-contribute-counts>
        {s.on && <p>{t("contribute.waiting", { count: waiting })}</p>}
        <p>{t("contribute.sent", { count: s.sent_items || 0 })}</p>
        {s.last_sent ? <p className="text-xs text-muted-foreground">{t("contribute.lastSent", { time: formatTime(s.last_sent * 1000) })}</p> : null}
        {s.on && s.last_error ? <p className="text-xs text-muted-foreground">{t("contribute.lastError", { error: s.last_error })}</p> : null}
        {s.installation && (
          <p className="text-xs text-muted-foreground" dir="ltr">
            {t("contribute.installation", { id: s.installation })}
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          data-contribute-preview
          disabled={disabled || !s.on}
          onClick={async () => {
            const res = await act({ action: "preview" });
            if (res) setPreview(res as { payload: { items: unknown[] } | null });
          }}
        >
          {t("contribute.preview")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          data-contribute-send
          disabled={disabled || !s.on || !s.available || !waiting}
          onClick={async () => {
            const res = await act({ action: "send" });
            if (res?.status === "sent") setMessage(t("contribute.sentNow", { count: Number(res.sent) || 0 }));
          }}
        >
          {t("contribute.sendNow")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          data-contribute-log
          disabled={disabled}
          onClick={async () => {
            const res = await act({ action: "log", full: true });
            if (res) setLog((res.batches as Batch[]) || []);
          }}
        >
          {t("contribute.log")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          data-contribute-rotate
          disabled={disabled || !s.installation}
          onClick={async () => {
            if (await act({ action: "rotate" })) setMessage(t("contribute.rotated"));
          }}
        >
          {t("contribute.rotate")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          data-contribute-forget
          disabled={disabled}
          onClick={async () => {
            if (!window.confirm(t("contribute.forgetConfirm"))) return;
            const res = await act({ action: "forget" });
            if (res) setMessage(t(res.ok ? "contribute.forgotten" : "contribute.forgetPending"));
          }}
        >
          {t("contribute.forget")}
        </Button>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">{t("contribute.licence")}</p>
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
      <ErrorNote text={error} />

      <Dialog open={preview !== null} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="sm:max-w-3xl" data-contribute-preview-dialog>
          <DialogHeader>
            <DialogTitle>{t("contribute.previewTitle")}</DialogTitle>
            <DialogDescription>{t("contribute.previewNote")}</DialogDescription>
          </DialogHeader>
          {preview?.payload?.items?.length ? (
            <pre dir="ltr" className="max-h-[60vh] overflow-auto rounded-lg border bg-muted/40 p-3 text-xs whitespace-pre-wrap">
              {JSON.stringify(preview.payload, null, 2)}
            </pre>
          ) : (
            <p className="text-sm text-muted-foreground">{t("contribute.previewEmpty")}</p>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={log !== null} onOpenChange={(o) => !o && setLog(null)}>
        <DialogContent className="sm:max-w-3xl" data-contribute-log-dialog>
          <DialogHeader>
            <DialogTitle>{t("contribute.logTitle")}</DialogTitle>
          </DialogHeader>
          {log?.length ? (
            <div className="flex max-h-[60vh] flex-col gap-2 overflow-auto">
              {[...log].reverse().map((b, i) => (
                <details key={`${b.time}-${i}`} className="rounded-lg border px-3 py-2 text-sm">
                  <summary>{t("contribute.logRow", { time: formatTime(b.time * 1000), count: b.items })}</summary>
                  {b.payload && (
                    <pre dir="ltr" className="mt-2 overflow-auto text-xs whitespace-pre-wrap">
                      {JSON.stringify(JSON.parse(b.payload), null, 2)}
                    </pre>
                  )}
                </details>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t("contribute.logNone")}</p>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
