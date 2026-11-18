"use client";

import { useEffect, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { useT } from "@/components/i18n";
import { Markdown } from "@/components/markdown";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Key } from "@/lib/i18n";
import { api, formatTime } from "@/lib/client";
import { cn } from "@/lib/utils";

type Doc = "terms" | "usagePolicy" | "disclaimer";
type Versions = Record<Doc, string>;
export type LegalInfo = { versions: Versions; accepted: boolean; acceptedVersions: Versions; acceptedAt: string; texts: Record<Doc, string> };
const DOCS: { id: Doc; label: Key; read: Key }[] = [
  { id: "terms", label: "legal.terms", read: "disclaimer.readTerms" },
  { id: "usagePolicy", label: "legal.policy", read: "disclaimer.readPolicy" },
  { id: "disclaimer", label: "legal.disclaimer", read: "disclaimer.readFull" },
];

/**
 * Shown on first use, and again when TERMS.md, USAGE_POLICY.md or DISCLAIMER.md gets a new
 * version. It cannot be closed: the only way on is to tick the box and continue. The chat
 * and the model API refuse requests until then (see lib/server/safety.ts).
 */
export function DisclaimerDialog({ onAccepted }: { onAccepted: () => void }) {
  const t = useT();
  const [info, setInfo] = useState<LegalInfo | null>(null);
  const [open, setOpen] = useState<Doc | null>(null);
  const [ticked, setTicked] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    api<LegalInfo>("/api/legal")
      .then(setInfo)
      .catch((err) => setError(err instanceof Error ? err.message : t("common.error")));
  }, [t]);
  const accept = async () => {
    if (!info) return;
    try {
      await api("/api/legal", { method: "POST", body: { accept: true, versions: info.versions } });
      onAccepted();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
    }
  };
  return (
    <Dialog open disablePointerDismissal onOpenChange={() => {}}>
      <DialogContent className="sm:max-w-lg" showCloseButton={false} data-disclaimer-dialog>
        <DialogHeader>
          <DialogTitle>{t("disclaimer.title")}</DialogTitle>
          {info && info.acceptedAt && !info.accepted && <DialogDescription>{t("disclaimer.changed")}</DialogDescription>}
        </DialogHeader>
        <div className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto">
          <p className="text-sm leading-relaxed" data-disclaimer-short>
            {t("disclaimer.short")}
          </p>
          <p className="text-sm leading-relaxed">{t("disclaimer.responsibility")}</p>
          <p className="text-sm font-medium">{t("disclaimer.emergency")}</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {DOCS.map((d) => (
              <button key={d.id} className="w-fit text-sm underline" data-legal-toggle={d.id} aria-expanded={open === d.id} onClick={() => setOpen(open === d.id ? null : d.id)}>
                {open === d.id ? t("disclaimer.hideFull") : t(d.read)}
              </button>
            ))}
          </div>
          {open && info && (
            <div className="max-h-[40vh] shrink-0 overflow-y-auto rounded-lg border p-3 text-sm" data-legal-full={open}>
              <Markdown text={info.texts[open]} />
            </div>
          )}
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 shrink-0" data-disclaimer-tick checked={ticked} onChange={(e) => setTicked(e.target.checked)} />
          {t("disclaimer.understand")}
        </label>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button data-disclaimer-continue disabled={!ticked || !info} onClick={accept}>
            {t("disclaimer.continue")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Settings > About: the Terms of Use, the Usage Policy and the disclaimer, and what was accepted. */
export function DisclaimerAbout() {
  const t = useT();
  const [info, setInfo] = useState<LegalInfo | null>(null);
  const [open, setOpen] = useState<Doc>("terms");
  useEffect(() => {
    api<LegalInfo>("/api/legal").then(setInfo).catch(() => {});
  }, []);
  if (!info) return null;
  const at = Date.parse(info.acceptedAt);
  const versions = DOCS.map((d) => `${t(d.label)} ${info.acceptedVersions[d.id]}`).join(", ");
  return (
    <div className="flex flex-col gap-2" data-disclaimer-about>
      <p className="text-xs text-muted-foreground">
        {info.accepted && Number.isFinite(at) ? t("disclaimer.acceptedOn", { date: formatTime(at), version: versions }) : t("disclaimer.notAccepted")}
      </p>
      <div className="flex flex-wrap gap-1" role="tablist">
        {DOCS.map((d) => (
          <Button key={d.id} size="sm" variant={open === d.id ? "secondary" : "ghost"} role="tab" aria-selected={open === d.id} data-about-doc={d.id} onClick={() => setOpen(d.id)}>
            {t(d.label)}
          </Button>
        ))}
      </div>
      <div className="max-h-96 overflow-y-auto rounded-lg border p-3 text-sm" data-about-text={open}>
        <Markdown text={info.texts[open]} />
      </div>
    </div>
  );
}

export type SourceNoticeInfo = { kind: "safety" | "pack" | "local" | null; texts: string[] };

/** A persistent one-line notice next to pack content and automatically collected information. */
export function SourceNotice({ notice, className }: { notice?: SourceNoticeInfo | null; className?: string }) {
  const t = useT();
  if (!notice?.kind) return null;
  const line = notice.kind === "safety" ? t("notice.safetyPack") : notice.kind === "local" ? t("notice.local") : t("notice.pack");
  return (
    <div className={cn("flex flex-col gap-1 text-xs text-amber-700 dark:text-amber-400", className)} data-source-notice={notice.kind}>
      <p className="flex items-start gap-1.5">
        <TriangleAlert className="mt-px size-3.5 shrink-0" />
        <span>{line}</span>
      </p>
      {notice.texts.map((text, i) => (
        <p key={i} className="ps-5 text-muted-foreground" data-pack-notice>
          {t("notice.fromPack")}: {text}
        </p>
      ))}
    </div>
  );
}

/** A plain one-line notice (Map page, emergency card). */
export function NoticeLine({ text, className, ...rest }: { text: string; className?: string } & Record<`data-${string}`, string | boolean>) {
  return (
    <p className={cn("flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400", className)} {...rest}>
      <TriangleAlert className="mt-px size-3.5 shrink-0" />
      <span>{text}</span>
    </p>
  );
}
