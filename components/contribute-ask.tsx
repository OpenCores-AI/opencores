"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/i18n";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/client";

/**
 * Asked once, at first start, right after the learning question: may this computer send the exercises Core
 * checked by itself to the OpenCores project (learn/CONTRIBUTION.md)? Off until the user says yes; "yes"
 * means Tier 1 only. Two equal buttons, nothing preselected. The Learning page changes it later.
 */
export function ContributeAsk() {
  const t = useT();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    api<{ engine?: boolean; asked?: boolean }>("/api/learn/contribute")
      .then((s) => alive && setShow(s.engine === true && s.asked === false))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  if (!show) return null;
  const answer = async (yes: boolean) => {
    setBusy(true);
    try {
      await api("/api/learn/contribute", { method: "POST", body: { action: "ask", answer: yes } });
      setShow(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
      setBusy(false);
    }
  };
  return (
    <Dialog open disablePointerDismissal onOpenChange={() => {}}>
      <DialogContent className="sm:max-w-lg" showCloseButton={false} data-contribute-ask>
        <DialogHeader>
          <DialogTitle>{t("contribute.askTitle")}</DialogTitle>
          <DialogDescription>{t("contribute.askLater")}</DialogDescription>
        </DialogHeader>
        <div className="flex max-h-[55vh] flex-col gap-3 overflow-y-auto">
          <p className="text-sm leading-relaxed whitespace-pre-line" data-contribute-explain>
            {t("contribute.askBody")}
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">{t("contribute.licence")}</p>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={busy} data-contribute-no onClick={() => answer(false)}>
            {t("contribute.askNo")}
          </Button>
          <Button variant="outline" disabled={busy} data-contribute-yes onClick={() => answer(true)}>
            {t("contribute.askYes")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
