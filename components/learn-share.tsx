"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy } from "lucide-react";
import { useT } from "@/components/i18n";
import { ErrorNote } from "@/components/page-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { Key } from "@/lib/i18n";
import { api, formatTime } from "@/lib/client";

// "Learning together" on the Learning page: the four switches (all off by default, each with its
// warning), paired devices, what arrived and how this computer's own tests judged it, and notices.
// See learn/SHARED-LEARNING.md.

type Switches = { share: boolean; receive: { devices: boolean; friends: boolean; project: boolean } };
type Received = {
  time: number;
  kind: "adopt" | "reject";
  generation: string | null;
  name: string | null;
  group: string | null;
  parent_received: boolean;
  reasons: string[] | null;
  stored: boolean;
};
type Notice = { time: number; kind: string; name?: string | null; generation?: string | null };
type Device = { peerId: string; name: string; online: boolean; pairedAt: number | null };
type HiveLearn = {
  devices: Device[];
  pairing: { expiresAt: number } | null;
  offer: { id: string; generation: string | null; audience: string[]; adoptedBy: number } | null;
  transfers: { id: string; name: string; group: string | null; state: string; done: number; total: number }[];
  refused: { id: string | null; from: string; name: string; reason: string; at: number }[];
};
type Share = {
  available: boolean;
  switches: Switches;
  offer: { id: string; generation: string; audience: string[] } | null;
  offer_reason: string | null;
  queue: { id: string; state: string; name: string | null; group: string | null; done?: number; total?: number }[];
  received: Received[];
  notices: Notice[];
  hive: HiveLearn | null;
};

const SWITCHES = [
  ["share", "learn.share.share", "learn.share.shareWarn"],
  ["devices", "learn.share.devices", "learn.share.devicesWarn"],
  ["friends", "learn.share.friends", "learn.share.friendsWarn"],
  ["project", "learn.share.project", "learn.share.projectWarn"],
] as const;

export function LearnShare({ busy, onChanged }: { busy: boolean; onChanged: () => void }) {
  const t = useT();
  const [s, setS] = useState<Share | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [code, setCode] = useState("");
  const [pairing, setPairing] = useState<{ code: string; longCode: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setS(await api<Share>("/api/learn/share"));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
    }
  }, [t]);
  useEffect(() => {
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [load]);

  const guard = async (fn: () => Promise<unknown>) => {
    setError("");
    setMessage("");
    try {
      await fn();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
    }
  };
  if (!s || !s.available) return null;

  const on = (key: string) => (key === "share" ? s.switches.share : s.switches.receive[key as keyof Switches["receive"]]);
  const anyOn = s.switches.share || Object.values(s.switches.receive).some(Boolean);
  const hive = s.hive;
  const name = (n: string | null | undefined) => n || t("learn.share.unnamed");
  const groupName = (g: string | null) => (g ? t(`learn.share.group.${g}` as Key) : "");
  const reasonText = (r: string) => {
    const key = `learn.share.reason.${r}` as Key;
    const out = t(key);
    return out === key ? r : out;
  };
  const audience = s.offer ? (hive?.offer?.audience.includes("public") ? "public" : s.offer.audience.includes("friends") ? "friends" : "devices") : "";
  const pair = () =>
    guard(async () => {
      try {
        const res = await api<{ device: Device }>("/api/hive/learn/pair/join", { method: "POST", body: { code: code.trim() } });
        setCode("");
        setMessage(t("learn.share.paired", { name: name(res.device.name) }));
      } catch (err) {
        const m = err instanceof Error ? err.message : "";
        throw new Error(m === "bad_code" || m === "invalid_code" ? t("learn.share.badCode") : m === "device_not_found" ? t("learn.share.notFound") : m === "device_unreachable" ? t("learn.share.unreachable") : m || t("common.error"));
      }
    });

  return (
    <section data-section="share" className="flex flex-col gap-3 rounded-xl border p-4">
      <h2 className="text-sm font-semibold">{t("learn.share.title")}</h2>
      <p className="text-sm leading-relaxed text-muted-foreground">{t("learn.share.intro")}</p>

      {s.notices.slice(-3).reverse().map((n, i) => (
        <p key={`${n.time}-${i}`} data-share-notice={n.kind} className="rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-sm">
          {t(`learn.share.notice.${n.kind}` as Key, { name: name(n.name), generation: n.generation || "" })}{" "}
          <span className="text-xs text-muted-foreground">{formatTime(n.time * 1000)}</span>
        </p>
      ))}
      {anyOn && !hive && (
        <p data-share-hive-down className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          {t("learn.share.hiveDown")}
        </p>
      )}

      {SWITCHES.map(([key, label, warn]) => (
        <div key={key} className="flex flex-col gap-1">
          <label className="flex items-center justify-between gap-3 text-sm">
            {t(label)}
            <Switch data-share-switch={key} checked={on(key)} disabled={busy} onCheckedChange={(v) => guard(() => api("/api/learn/share", { method: "POST", body: { action: "set", key, on: v } }).then(onChanged))} />
          </label>
          <p className="text-xs leading-relaxed text-muted-foreground" data-share-warn={key}>
            {t(warn)}
          </p>
          {key === "share" && s.switches.share && (
            <p className="text-xs" data-share-offer>
              {s.offer
                ? `${t("learn.share.offer", { generation: s.offer.generation, audience: t(`learn.share.audience.${audience}` as Key) })} ${hive?.offer ? t("learn.share.adoptedBy", { count: hive.offer.adoptedBy }) : ""}`
                : t(`learn.share.noOffer.${s.offer_reason || "shipped_model"}` as Key)}
            </p>
          )}
        </div>
      ))}

      <div className="flex flex-col gap-2 border-t pt-3" data-share-devices>
        <h3 className="text-sm font-medium">{t("learn.share.devicesTitle")}</h3>
        <p className="text-xs text-muted-foreground">{t("learn.share.devicesNote")}</p>
        {hive && !hive.devices.length && <p className="text-sm text-muted-foreground">{t("learn.share.noDevices")}</p>}
        {hive?.devices.map((d) => (
          <div key={d.peerId} className="flex items-center gap-2 text-sm" data-device={name(d.name)}>
            <span className={`size-2 shrink-0 rounded-full ${d.online ? "bg-emerald-500" : "bg-muted-foreground/40"}`} title={d.online ? t("friends.online") : t("friends.offline")} />
            <span className="min-w-0 flex-1 truncate">{name(d.name)}</span>
            <Button
              size="xs"
              variant="ghost"
              data-remove-device
              onClick={() => window.confirm(t("learn.share.confirmRemoveDevice", { name: name(d.name) })) && guard(() => api(`/api/hive/learn/devices/${encodeURIComponent(d.peerId)}/remove`, { method: "POST", body: {} }))}
            >
              {t("learn.share.removeDevice")}
            </Button>
          </div>
        ))}
        {hive && (
          <>
            {pairing ? (
              <div className="flex flex-col gap-1 rounded-lg border p-2 text-sm" data-pair-code>
                <p>{t("learn.share.codeShown")}</p>
                <p className="font-mono text-lg tracking-widest" dir="ltr" data-pair-short>
                  {pairing.code}
                </p>
                <p className="text-xs text-muted-foreground">{t("learn.share.longCode")}</p>
                <div className="flex gap-2">
                  <Input readOnly dir="ltr" value={pairing.longCode} className="font-mono text-xs" data-pair-long aria-label={t("learn.share.longCode")} />
                  <Button variant="outline" size="icon" aria-label={t("common.copy")} title={t("common.copy")} onClick={() => navigator.clipboard.writeText(pairing.longCode).catch(() => {})}>
                    <Copy />
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="self-start"
                data-add-device
                onClick={() => guard(async () => setPairing(await api<{ code: string; longCode: string }>("/api/hive/learn/pair/start", { method: "POST", body: {} })))}
              >
                {t("learn.share.addDevice")}
              </Button>
            )}
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                pair();
              }}
            >
              <Input dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} placeholder={t("learn.share.enterCode")} aria-label={t("learn.share.enterCode")} data-pair-input />
              <Button type="submit" data-pair-join disabled={code.trim().length < 12}>
                {t("learn.share.pair")}
              </Button>
            </form>
          </>
        )}
      </div>

      <div className="flex flex-col gap-2 border-t pt-3" data-share-received>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-medium">{t("learn.share.receivedTitle")}</h3>
          {s.queue.some((q) => q.state === "complete" || q.state === "checking") && (
            <Button size="xs" variant="outline" data-share-test disabled={busy} onClick={() => guard(() => api("/api/learn/share", { method: "POST", body: { action: "run" } }))}>
              {t("learn.share.testNow")}
            </Button>
          )}
        </div>
        {s.queue.map((q) => (
          <p key={q.id} className="text-sm" data-share-queue={q.state}>
            {t(`learn.share.queue.${q.state === "downloading" ? "downloading" : q.state === "checking" ? "checking" : "complete"}` as Key, { name: name(q.name), done: q.done ?? 0, total: q.total ?? 0 })}
          </p>
        ))}
        {!s.queue.length && !s.received.length && <p className="text-sm text-muted-foreground">{t("learn.share.receivedNone")}</p>}
        <ul className="flex flex-col divide-y rounded-lg border empty:hidden">
          {[...s.received].reverse().map((r, i) => (
            <li key={`${r.time}-${i}`} className="flex flex-col gap-0.5 px-3 py-2 text-sm" data-received={r.kind}>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={r.kind === "adopt" ? "default" : "secondary"}>{r.kind === "adopt" ? t("learn.share.kept") : t("learn.share.discarded")}</Badge>
                <span>{t("learn.share.from", { name: name(r.name), group: groupName(r.group) })}</span>
                {r.kind === "adopt" && r.generation && <span className="text-xs text-muted-foreground">{r.generation}</span>}
                <span className="text-xs text-muted-foreground">{formatTime(r.time * 1000)}</span>
              </div>
              {r.parent_received && <p className="text-xs text-muted-foreground">{t("learn.share.builtOnReceived")}</p>}
              {r.reasons?.length ? (
                <p className="text-xs text-muted-foreground" dir="ltr">
                  {r.reasons.join("; ")}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
        {hive?.refused.slice(-3).map((r, i) => (
          <p key={`${r.at}-${i}`} className="text-xs text-muted-foreground" data-share-refused={r.reason}>
            {t("learn.share.refused", { name: name(r.name), reason: reasonText(r.reason) })}
          </p>
        ))}
      </div>
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
      <ErrorNote text={error} />
    </section>
  );
}
