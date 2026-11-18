"use client";

import { useState } from "react";
import { useT } from "@/components/i18n";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export type TextDialogSpec = {
  title: string;
  description?: string;
  initial?: string;
  multiline?: boolean;
  allowEmpty?: boolean;
  submitLabel?: string;
  onSubmit: (value: string) => Promise<void> | void;
};

/** A small dialog with one text field, used for rename and note edits. */
export function TextDialog({ spec, onClose }: { spec: TextDialogSpec; onClose: () => void }) {
  const t = useT();
  const [value, setValue] = useState(spec.initial || "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!spec.allowEmpty && !value.trim()) return;
    setBusy(true);
    try {
      await spec.onSubmit(value.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{spec.title}</DialogTitle>
            {spec.description && <DialogDescription>{spec.description}</DialogDescription>}
          </DialogHeader>
          {spec.multiline ? (
            <Textarea autoFocus rows={8} value={value} onChange={(e) => setValue(e.target.value)} className="max-h-80" />
          ) : (
            <Input autoFocus value={value} onChange={(e) => setValue(e.target.value)} />
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={busy} data-submit>
              {spec.submitLabel || t("common.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
