"use client";

import { useState } from "react";
import { useT } from "@/components/i18n";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/client";

/**
 * Asked once, at the first start after the terms are accepted: switch learning on or not. Learning stays
 * off until the user says yes. The answer is stored; the Learning page changes it later.
 */
export function LearnAsk({ onAnswered }: { onAnswered: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const answer = async (yes: boolean) => {
    setBusy(true);
    try {
      await api("/api/learn/ask", { method: "POST", body: { answer: yes } });
      onAnswered();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
      setBusy(false);
    }
  };
  return (
    <Dialog open disablePointerDismissal onOpenChange={() => {}}>
      <DialogContent className="sm:max-w-lg" showCloseButton={false} data-learn-ask>
        <DialogHeader>
          <DialogTitle>{t("learn.askTitle")}</DialogTitle>
          <DialogDescription>{t("learn.askLater")}</DialogDescription>
        </DialogHeader>
        <div className="flex max-h-[55vh] flex-col gap-3 overflow-y-auto">
          <p className="text-sm leading-relaxed whitespace-pre-line" data-learn-explain>
            {t("learn.explain")}
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">{t("learn.disclaimer")}</p>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={busy} data-learn-no onClick={() => answer(false)}>
            {t("learn.askNo")}
          </Button>
          <Button disabled={busy} data-learn-yes onClick={() => answer(true)}>
            {t("learn.askYes")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
