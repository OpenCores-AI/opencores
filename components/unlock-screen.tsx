"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import { useT } from "@/components/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function UnlockScreen() {
  const t = useT();
  const [passphrase, setPassphrase] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/unlock", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ passphrase }),
    });
    if (res.ok) window.location.reload();
    else {
      setError(t("unlock.wrong"));
      setBusy(false);
    }
  }

  return (
    <main className="flex h-full items-center justify-center p-6" data-locked>
      <form onSubmit={submit} className="flex w-full max-w-xs flex-col gap-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Lock className="size-4" /> {t("unlock.locked")}
        </div>
        <Input type="password" autoFocus placeholder={t("unlock.passphrase")} value={passphrase} onChange={(e) => setPassphrase(e.target.value)} aria-label={t("unlock.passphrase")} />
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={busy || !passphrase}>
          {t("unlock.button")}
        </Button>
      </form>
    </main>
  );
}
