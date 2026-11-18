"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/i18n";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/client";

/**
 * Asked once, inside a chat after the second answer (`ready`): may this computer send the practice
 * exercises Core wrote and checked by itself to the OpenCores project (learn/CONTRIBUTION.md)? Off
 * until the user says yes; "yes" means Tier 1 only. Two equal buttons, nothing preselected. The
 * Learning page changes it later.
 */
export function ContributeAsk({ ready }: { ready: boolean }) {
  const t = useT();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const checked = useRef(false);
  useEffect(() => {
    if (!ready || checked.current) return;
    checked.current = true;
    api<{ engine?: boolean; asked?: boolean }>("/api/learn/contribute")
      .then((s) => setShow(s.engine === true && s.asked === false))
      .catch(() => {});
  }, [ready]);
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
        </DialogHeader>
        <div className="flex max-h-[55vh] flex-col gap-3 overflow-y-auto">
          <p className="text-sm leading-relaxed whitespace-pre-line" data-contribute-explain>
            {t("contribute.askBody")}
          </p>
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
