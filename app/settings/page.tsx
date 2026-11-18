"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Copy } from "lucide-react";
import { useApp, type Theme } from "@/components/app-shell";
import { DisclaimerAbout } from "@/components/disclaimer";
import { EmergencyInfoPanel } from "@/components/emergency-info";
import { useI18n } from "@/components/i18n";
import { ErrorNote, PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { LANGUAGES } from "@/lib/i18n/languages";
import { api, formatTime, store, type HiveStatus, type Settings } from "@/lib/client";
import { cn } from "@/lib/utils";

type Peer = { peerId: string; addrs: string[]; lastSeen: number; served: number };
type Rep = { peerId: string; score: number; blocked: boolean };
type Telemetry = { enabled: boolean; lastSentAt: number | null; payload: unknown; preview: unknown };

export default function SettingsPage() {
  const router = useRouter();
  const { t, lang } = useI18n();
  const { refresh, theme, setTheme, power, setLowPower } = useApp();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [form, setForm] = useState({ baseUrl: "", modelName: "", timeout: "", steps: "", bootstrap: "", planetUrl: "", maxAreaGb: "", nodeName: "" });
  const [passphrase, setPassphrase] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [hive, setHive] = useState<HiveStatus | null>(null);
  const [hiveChecked, setHiveChecked] = useState(false);
  const [peers, setPeers] = useState<Peer[]>([]);
  const [reputation, setReputation] = useState<Rep[]>([]);
  const [telemetry, setTelemetry] = useState<Telemetry | null>(null);
  const [showSent, setShowSent] = useState(false);
  const [mute, setMute] = useState(false);

  const apply = (s: Settings) => {
    setSettings(s);
    setForm((f) => ({
      ...f,
      baseUrl: s.modelBaseUrl,
      modelName: s.modelName,
      timeout: String(s.codeTimeoutSec),
      steps: String(s.codeMaxSteps),
      bootstrap: s.hiveBootstrap.join("\n"),
      planetUrl: s.mapsPlanetUrl,
      maxAreaGb: String(s.mapsMaxAreaGb),
    }));
  };
  const loadHive = useCallback(async (first = false) => {
    const get = async <T,>(path: string): Promise<T | null> => {
      try {
        const res = await fetch(`/api/hive/${path}`);
        return res.ok ? ((await res.json()) as T) : null;
      } catch {
        return null;
      }
    };
    const status = await get<HiveStatus>("status");
    setHive(status);
    if (status) {
      setPeers((await get<Peer[]>("peers")) || []);
      setReputation((await get<{ peers: Rep[] }>("reputation"))?.peers || []);
      setTelemetry(await get<Telemetry>("telemetry"));
      if (first) setForm((f) => ({ ...f, nodeName: status.name || "" }));
    }
    setHiveChecked(true);
  }, []);
  useEffect(() => {
    api<Settings>("/api/settings").then(apply).catch(() => {});
    setMute(store.get("oc-mute-buzz") === "1");
    loadHive(true);
    const timer = setInterval(() => loadHive(), power.lowPower ? 60_000 : 5000);
    return () => clearInterval(timer);
  }, [loadHive, power.lowPower]);

  const run = async (fn: () => Promise<string | void>) => {
    setError("");
    setMessage("");
    try {
      setMessage((await fn()) || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
    }
  };
  const patch = (body: Record<string, unknown>, done = t("common.saved")) =>
    run(async () => {
      apply(await api<Settings>("/api/settings", { method: "PATCH", body }));
      return done;
    });

  if (!settings) return <div className="p-8 text-sm text-muted-foreground">{t("common.loading")}</div>;

  const hivePost = (path: string, body: Record<string, unknown>) =>
    run(async () => {
      await api(`/api/hive/${path}`, { method: "POST", body });
      await loadHive();
      if (path === "enabled") apply(await api<Settings>("/api/settings"));
    });

  const newKey = () =>
    run(async () => {
      if (!window.confirm(t("settings.confirmNewKey"))) return;
      const { apiKey } = await api<{ apiKey: string }>("/api/settings/key", { method: "POST" });
      setSettings({ ...settings, apiKey });
      return t("settings.keyCreated");
    });

  const setLock = (enabled: boolean) =>
    run(async () => {
      await api("/api/lock", { method: "POST", body: { enabled, passphrase } });
      setPassphrase("");
      setSettings({ ...settings, lockEnabled: enabled });
      await refresh();
      return enabled ? t("settings.lockIsOn") : t("settings.lockIsOff");
    });

  const deleteAll = () =>
    run(async () => {
      if (!window.confirm(t("settings.confirmDeleteAll"))) return;
      await api("/api/settings/delete-data", { method: "POST", body: { confirm: "DELETE" } });
      await refresh();
      router.push("/");
    });

  const setLang = (code: string) =>
    run(async () => {
      await api("/api/settings", { method: "PATCH", body: { lang: code } });
      window.location.reload(); // the whole interface, and its direction, changes
    });

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [key]: e.target.value });
  const blocked = reputation.filter((r) => r.blocked);
  const reach = hive?.path === "direct" || hive?.reachable ? t("settings.reachDirect") : hive?.path === "relay" || hive?.path === "punched" ? t("settings.reachRelay") : t("settings.reachUnknown");

  return (
    <PageShell title={t("nav.settings")}>
      {message && <p className="rounded-lg border px-3 py-2 text-sm" data-message>{message}</p>}
      <ErrorNote text={error} />

      <Section id="appearance" title={t("settings.appearance")} note={t("settings.appearanceNote")}>
        <div className="flex gap-1" role="radiogroup" aria-label={t("settings.appearance")}>
          {(["light", "dark", "system"] as Theme[]).map((th) => (
            <button
              key={th}
              role="radio"
              data-theme-option={th}
              aria-checked={theme === th}
              onClick={() => setTheme(th)}
              className={cn("rounded-lg border px-3 py-1.5 text-sm", theme === th ? "border-foreground bg-muted font-medium" : "text-muted-foreground hover:text-foreground")}
            >
              {t(`theme.${th}`)}
            </button>
          ))}
        </div>
        <Field label={t("settings.language")} id="language" note={t("settings.languageNote")}>
          <select id="language" className="h-8 max-w-xs rounded-lg border bg-background px-2 text-sm" value={lang} onChange={(e) => setLang(e.target.value)}>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
      </Section>

      <Section id="lowpower" title={t("lowpower.title")} note={t("lowpower.note")}>
        <SwitchRow id="low-power" label={t("lowpower.title")} checked={power.lowPower} onChange={setLowPower} />
        {power.battery && <p className="text-xs text-muted-foreground">{t("lowpower.battery", { percent: power.battery.percent })}</p>}
      </Section>

      <Section id="model" title={t("settings.model")} note={t("settings.modelNote")}>
        <Field label={t("settings.baseUrl")} id="base-url">
          <Input id="base-url" dir="ltr" value={form.baseUrl} onChange={set("baseUrl")} />
        </Field>
        <Field label={t("settings.modelName")} id="model-name">
          <Input id="model-name" dir="ltr" value={form.modelName} onChange={set("modelName")} />
        </Field>
        {settings.model?.file && (
          <p className="text-xs text-muted-foreground" data-model-file dir="auto">
            {t("settings.modelFile", { file: settings.model.file })}
          </p>
        )}
        {/* An earlier default file (4-bit Q4_K_M): offered, never downloaded without asking. */}
        {settings.model?.upgrade && (
          <p className="rounded-lg border px-3 py-2 text-xs" data-model-upgrade>
            {t("settings.modelUpgrade", { file: settings.model.upgrade.file, size: settings.model.upgrade.sizeGb })}{" "}
            <code dir="ltr">opencores model upgrade</code>
          </p>
        )}
        <Button className="self-start" onClick={() => patch({ modelBaseUrl: form.baseUrl, modelName: form.modelName })} disabled={form.baseUrl === settings.modelBaseUrl && form.modelName === settings.modelName}>
          {t("common.save")}
        </Button>
      </Section>

      <Section id="code" title={t("settings.code")} note={t("settings.codeNote")}>
        <Field label={t("settings.codeTimeout")} id="code-timeout">
          <Input id="code-timeout" type="number" min={10} max={1800} value={form.timeout} onChange={set("timeout")} className="max-w-40" />
        </Field>
        <Field label={t("settings.codeSteps")} id="code-steps">
          <Input id="code-steps" type="number" min={1} max={40} value={form.steps} onChange={set("steps")} className="max-w-40" />
        </Field>
        <Button
          className="self-start"
          data-save-code
          onClick={() => patch({ codeTimeoutSec: Number(form.timeout), codeMaxSteps: Number(form.steps) })}
          disabled={form.timeout === String(settings.codeTimeoutSec) && form.steps === String(settings.codeMaxSteps)}
        >
          {t("common.save")}
        </Button>
      </Section>

      {/* Maths reasoning (lib/server/agent.ts mathsBudget, docs/MATHS-REASONING.md): default Extended. Long changes
          the model server's context on machines with 16 GiB or more, so choosing it (or leaving it) restarts the model. */}
      <Section id="maths" title={t("maths.title")} note={t("maths.note")}>
        <div className="flex flex-col gap-1" role="radiogroup" aria-label={t("maths.title")}>
          {(["extended", "long", "fast", "off"] as const).map((m) => (
            <button
              key={m}
              role="radio"
              data-maths-option={m}
              aria-checked={settings.mathsReasoning === m}
              onClick={() =>
                settings.mathsReasoning !== m &&
                run(async () => {
                  const s = await api<Settings>("/api/settings", { method: "PATCH", body: { mathsReasoning: m } });
                  apply(s);
                  return s.modelRestart ? t("maths.restarting", { tokens: s.modelRestart.context.toLocaleString() }) : t("common.saved");
                })
              }
              className={cn(
                "flex flex-col items-start rounded-lg border px-3 py-1.5 text-start text-sm",
                settings.mathsReasoning === m ? "border-foreground bg-muted font-medium" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <span>{t(`maths.${m}`)}</span>
              <span className="text-xs font-normal text-muted-foreground" data-maths-hint={m}>
                {m === "long" && !settings.mathsLong.full
                  ? t("maths.longHintCapped", { ram: settings.mathsLong.ram, tokens: settings.mathsLong.budget.toLocaleString() })
                  : t(`maths.${m}Hint`)}
              </span>
            </button>
          ))}
        </div>
      </Section>

      <Section id="api" title={t("settings.api")} note={t("settings.apiNote")}>
        <Field label={t("settings.baseUrl")} id="api-base">
          <CopyField id="api-base" value={settings.apiBaseUrl} />
        </Field>
        <Field label={t("settings.apiKey")} id="api-key">
          <CopyField id="api-key" value={settings.apiKey} secret />
        </Field>
        <Button variant="outline" className="self-start" onClick={newKey}>
          {t("settings.newKey")}
        </Button>
      </Section>

      <Section id="lock" title={t("settings.lock")} note={t("settings.lockNote")}>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="password"
            placeholder={settings.lockEnabled ? t("settings.currentPass") : t("settings.newPass")}
            aria-label={t("unlock.passphrase")}
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
            className="max-w-xs"
          />
          <Button variant="outline" disabled={!passphrase} onClick={() => setLock(!settings.lockEnabled)}>
            {settings.lockEnabled ? t("settings.lockOff") : t("settings.lockOn")}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">{t("settings.status", { state: settings.lockEnabled ? t("common.on") : t("common.off") })}</p>
      </Section>

      <Section id="hive" title={t("settings.hive")} note={t("settings.hiveNote")}>
        <div data-hive-status data-running={hive ? "yes" : hiveChecked ? "no" : undefined} className={cn("rounded-lg border px-3 py-2 text-sm", hiveChecked && !hive && "text-muted-foreground")}>
          {!hiveChecked ? (
            t("settings.checking")
          ) : !hive ? (
            t("settings.hiveNotRunning")
          ) : (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt className="text-muted-foreground">{t("settings.hiveStatus")}</dt>
              <dd data-hive-peers={hive.peers}>{hive.enabled ? t("settings.hiveRunning", { count: hive.peers }) : t("settings.hiveOff")}</dd>
              <dt className="text-muted-foreground">{t("settings.peerId")}</dt>
              <dd className="font-mono text-xs break-all" dir="ltr">{hive.peerId}</dd>
              <dt className="text-muted-foreground">{t("settings.listening")}</dt>
              <dd className="font-mono text-xs break-all" dir="ltr">{hive.listenAddrs.join(", ") || "-"}</dd>
              <dt className="text-muted-foreground">{t("settings.questions")}</dt>
              <dd>{t("settings.questionsLine", { asked: hive.jobsAsked, served: hive.jobsServed, credits: hive.credits })}</dd>
              <dt className="text-muted-foreground">{t("settings.version")}</dt>
              <dd dir="ltr">{hive.version}</dd>
            </dl>
          )}
        </div>
        <SwitchRow id="hive-enabled" label={t("settings.takePart")} checked={hive ? hive.enabled : settings.hiveEnabled} onChange={(enabled) => (hive ? hivePost("enabled", { enabled }) : patch({ hiveEnabled: enabled }, ""))} />
        <SwitchRow id="hive-lend" label={t("settings.lend")} checked={!!hive?.lend} disabled={!hive || power.lowPower} onChange={(lend) => hivePost("lend", { lend })} />
        <SwitchRow id="hive-stuck" label={t("settings.askStuck")} checked={settings.hiveAskWhenStuck} onChange={(hiveAskWhenStuck) => patch({ hiveAskWhenStuck }, "")} />
        <p className="text-xs text-muted-foreground">
          {t("settings.stuckNote")} {t("chat.hiveReadByOthers")}
        </p>
        <Field label={t("settings.bootstrap")} id="hive-bootstrap">
          <Textarea id="hive-bootstrap" dir="ltr" rows={3} className="font-mono text-xs" value={form.bootstrap} onChange={set("bootstrap")} placeholder="/dns4/example.org/tcp/4001/p2p/12D3Koo..." />
        </Field>
        <Button
          className="self-start"
          disabled={form.bootstrap === settings.hiveBootstrap.join("\n")}
          onClick={() => patch({ hiveBootstrap: form.bootstrap.split("\n").map((l) => l.trim()).filter(Boolean) }, t("settings.addressesSaved"))}
        >
          {t("settings.saveAddresses")}
        </Button>
        {hive && peers.length > 0 && (
          <div className="text-sm">
            <p className="mb-1 font-medium">{t("settings.peers")}</p>
            {peers.map((p) => (
              <p key={p.peerId} className="flex flex-wrap gap-x-3 text-xs text-muted-foreground" data-peer>
                <span className="font-mono" dir="ltr">{p.peerId.slice(0, 12)}…{p.peerId.slice(-6)}</span>
                <span>{t("settings.lastSeen", { time: formatTime(p.lastSeen) })}</span>
                <span>{t("settings.answered", { count: p.served })}</span>
              </p>
            ))}
          </div>
        )}
      </Section>

      <Section id="network" title={t("settings.network")} note={t("settings.networkNote")}>
        <Field label={t("settings.nodeName")} id="node-name" note={t("settings.nodeNameHint")}>
          <div className="flex gap-2">
            <Input id="node-name" value={form.nodeName} onChange={set("nodeName")} maxLength={24} disabled={!hive} className="max-w-xs" />
            <Button variant="outline" data-save-name disabled={!hive || form.nodeName === (hive?.name || "")} onClick={() => hivePost("profile", { name: form.nodeName.trim() })}>
              {t("common.save")}
            </Button>
          </div>
        </Field>
        {hive && (
          <p className="text-sm" data-reach>
            <span className="text-muted-foreground">{t("settings.reach")}: </span>
            {reach}
          </p>
        )}
        <SwitchRow
          id="telemetry"
          label={t("settings.telemetry")}
          checked={telemetry ? telemetry.enabled : settings.telemetryEnabled}
          disabled={power.lowPower}
          onChange={(enabled) => (hive ? hivePost("telemetry", { enabled }) : patch({ telemetryEnabled: enabled }, ""))}
        />
        <p className="text-xs text-muted-foreground">{t("settings.telemetryNote")}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" data-see-sent disabled={!telemetry} onClick={() => setShowSent(true)}>
            {t("settings.seeSent")}
          </Button>
          {settings.telemetryExplorerUrl && (
            <a href={settings.telemetryExplorerUrl} target="_blank" rel="noreferrer noopener" className="inline-flex h-7 items-center rounded-lg border px-2.5 text-[0.8rem] font-medium hover:bg-muted">
              {t("settings.explorer")}
            </a>
          )}
        </div>
        <SwitchRow id="update-auto" label={t("settings.updateAuto")} checked={settings.updateAuto} onChange={(updateAuto) => patch({ updateAuto }, "")} />
        <SwitchRow
          id="mute-buzz"
          label={t("friends.muteBuzz")}
          checked={mute}
          onChange={(on) => {
            setMute(on);
            store.set("oc-mute-buzz", on ? "1" : "0");
          }}
        />
        {hive && reputation.length > 0 && (
          <div className="text-sm">
            <p className="font-medium">{t("settings.reputation")}</p>
            <p className="mb-1 text-xs text-muted-foreground">{t("settings.reputationNote")}</p>
            {reputation
              .filter((r) => !r.blocked)
              .map((r) => (
                <p key={r.peerId} className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground" data-reputation>
                  <span className="font-mono" dir="ltr">{r.peerId.slice(0, 12)}…{r.peerId.slice(-6)}</span>
                  <span>{t("settings.score", { score: r.score })}</span>
                  <button className="underline" data-block onClick={() => hivePost("block", { peerId: r.peerId })}>
                    {t("settings.block")}
                  </button>
                </p>
              ))}
          </div>
        )}
        {hive && (
          <div className="text-sm">
            <p className="font-medium">{t("settings.blocked")}</p>
            {!blocked.length && <p className="text-xs text-muted-foreground">{t("settings.noBlocked")}</p>}
            {blocked.map((r) => (
              <p key={r.peerId} className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground" data-blocked>
                <span className="font-mono" dir="ltr">{r.peerId.slice(0, 12)}…{r.peerId.slice(-6)}</span>
                <button className="underline" data-unblock onClick={() => hivePost("unblock", { peerId: r.peerId })}>
                  {t("settings.unblock")}
                </button>
              </p>
            ))}
          </div>
        )}
      </Section>

      <Section id="maps" title={t("settings.maps")} note={t("settings.mapsNote")}>
        <Field label={t("settings.planetUrl")} id="planet-url">
          <Input id="planet-url" dir="ltr" value={form.planetUrl} onChange={set("planetUrl")} placeholder={t("settings.planetNewest")} />
        </Field>
        <Field label={t("settings.maxArea")} id="max-area">
          <Input id="max-area" type="number" min={1} max={500} value={form.maxAreaGb} onChange={set("maxAreaGb")} className="max-w-40" />
        </Field>
        <Button
          className="self-start"
          disabled={form.planetUrl === settings.mapsPlanetUrl && form.maxAreaGb === String(settings.mapsMaxAreaGb)}
          onClick={() => patch({ mapsPlanetUrl: form.planetUrl.trim(), mapsMaxAreaGb: Number(form.maxAreaGb) })}
        >
          {t("common.save")}
        </Button>
      </Section>

      <LearningLimits />

      <Section id="data" title={t("settings.data")} note={t("settings.dataNote")}>
        <Field label={t("settings.location")} id="data-dir">
          <CopyField id="data-dir" value={settings.dataDir} />
        </Field>
        <Button variant="destructive" className="self-start" data-delete-all onClick={deleteAll}>
          {t("settings.deleteAll")}
        </Button>
      </Section>

      <BuiltinContent emergencyCountry={settings.emergencyCountry} localLookupAuto={settings.localLookupAuto} />

      <Section id="about" title={t("settings.about")} note={t("settings.aboutNote")}>
        <DisclaimerAbout />
      </Section>

      {showSent && telemetry && (
        <Dialog open onOpenChange={(open) => !open && setShowSent(false)}>
          <DialogContent className="sm:max-w-xl" data-telemetry-dialog>
            <DialogHeader>
              <DialogTitle>{t("settings.sentTitle")}</DialogTitle>
              <DialogDescription>
                {!telemetry.enabled ? t("settings.telemetryOff") : telemetry.lastSentAt ? t("settings.lastSent", { time: formatTime(telemetry.lastSentAt) }) : t("settings.nextReport")}
              </DialogDescription>
            </DialogHeader>
            <pre className="max-h-[60vh] overflow-auto rounded-lg bg-muted p-3 font-mono text-xs" dir="ltr">
              {JSON.stringify((telemetry.enabled && telemetry.payload) || telemetry.preview, null, 2)}
            </pre>
          </DialogContent>
        </Dialog>
      )}
    </PageShell>
  );
}

type BuiltinPack = { id: string; name: string; version: string; language: string; installed: { collectionId: string; version: string; documents: number } | null };

/**
 * Advanced: built-in content (the emergency packs). Collapsed, and loaded only when opened: the
 * packs are not shown anywhere else in the interface (see lib/server/library.ts).
 */
function BuiltinContent({ emergencyCountry, localLookupAuto }: { emergencyCountry: string; localLookupAuto: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [packs, setPacks] = useState<BuiltinPack[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => setPacks((await api<{ packs: BuiltinPack[] }>("/api/knowledge/builtin")).packs), []);
  useEffect(() => {
    if (open && !packs) load().catch((err) => setError(err instanceof Error ? err.message : t("common.error")));
  }, [open, packs, load, t]);
  const run = async (fn: () => Promise<unknown>) => {
    setError("");
    try {
      await fn();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
    }
  };
  return (
    <details className="rounded-xl border px-4 py-3 text-sm" data-builtin-content onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary className="cursor-pointer font-medium">{t("builtin.title")}</summary>
      <div className="mt-3 flex flex-col gap-3">
        <p className="text-xs text-muted-foreground">{t("builtin.note")}</p>
        <ErrorNote text={error} />
        {/* The emergency numbers and the local lookup are shown here only, never elsewhere. */}
        {open && <EmergencyInfoPanel setting={emergencyCountry} auto={localLookupAuto} />}
        {packs && !packs.length && <p className="text-muted-foreground">{t("builtin.none")}</p>}
        {packs?.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center gap-3" data-builtin-pack={p.id}>
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {p.name} <span className="text-xs font-normal text-muted-foreground">({p.language})</span>
              </p>
              <p className="text-xs text-muted-foreground">
                {p.installed ? `${t("builtin.installed", { version: p.installed.version })} · ${t("knowledge.docCount", { count: p.installed.documents })}` : t("builtin.notInstalled")}
              </p>
            </div>
            {p.installed ? (
              <Button
                variant="outline"
                size="sm"
                data-builtin-remove
                onClick={() => window.confirm(t("builtin.confirmRemove", { name: p.name })) && run(() => api(`/api/knowledge/${p.installed!.collectionId}`, { method: "DELETE" }))}
              >
                {t("builtin.remove")}
              </Button>
            ) : (
              <Button variant="outline" size="sm" data-builtin-install onClick={() => run(() => api("/api/knowledge/builtin", { method: "POST", body: { install: p.id } }))}>
                {t("builtin.install")}
              </Button>
            )}
          </div>
        ))}
      </div>
    </details>
  );
}

type Limits = { max_minutes_per_day: number; max_disk_mb: number; keep_generations: number };

/** Time, disk and versions kept for learning on this computer (the engine's own settings). */
function LearningLimits() {
  const { t } = useI18n();
  const [limits, setLimits] = useState<Limits | null>(null);
  const [form, setForm] = useState({ minutes: "", disk: "", keep: "" });
  const [note, setNote] = useState("");
  const show = (l: Limits) => {
    setLimits(l);
    setForm({ minutes: String(l.max_minutes_per_day), disk: String(l.max_disk_mb), keep: String(l.keep_generations) });
  };
  useEffect(() => {
    api<{ available: boolean; limits?: Limits }>("/api/learn")
      .then((s) => s.limits && show(s.limits))
      .catch(() => {});
  }, []);
  const save = async () => {
    setNote("");
    try {
      await api("/api/learn/settings", {
        method: "PATCH",
        body: { max_minutes_per_day: Number(form.minutes), max_disk_mb: Number(form.disk), keep_generations: Number(form.keep) },
      });
      show({ max_minutes_per_day: Number(form.minutes), max_disk_mb: Number(form.disk), keep_generations: Number(form.keep) });
      setNote(t("common.saved"));
    } catch (err) {
      setNote(err instanceof Error ? err.message : t("common.error"));
    }
  };
  const field = (id: string, label: string, key: keyof typeof form) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" inputMode="numeric" className="w-40" value={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} />
    </div>
  );
  const changed = !!limits && (form.minutes !== String(limits.max_minutes_per_day) || form.disk !== String(limits.max_disk_mb) || form.keep !== String(limits.keep_generations));
  return (
    <Section id="learning" title={t("settings.learning")} note={t("settings.learningNote")}>
      {limits ? (
        <>
          <div className="flex flex-wrap gap-4">
            {field("learn-minutes", t("settings.learnMinutes"), "minutes")}
            {field("learn-disk", t("settings.learnDisk"), "disk")}
            {field("learn-keep", t("settings.learnKeep"), "keep")}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button className="self-start" data-learn-limits-save disabled={!changed} onClick={save}>
              {t("common.save")}
            </Button>
            {note && <span className="text-sm text-muted-foreground">{note}</span>}
          </div>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{t("learn.noPython")}</p>
      )}
      <Link href="/learn" className="self-start text-sm underline">
        {t("settings.openLearning")}
      </Link>
    </Section>
  );
}

function Section({ id, title, note, children }: { id: string; title: string; note: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t pt-6" data-section={id}>
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{note}</p>
      </div>
      {children}
    </section>
  );
}

function Field({ label, id, note, children }: { label: string; id: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

function SwitchRow(props: { id: string; label: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-center gap-3" data-switch={props.id} data-checked={props.checked}>
      <Switch id={props.id} checked={props.checked} disabled={props.disabled} onCheckedChange={props.onChange} />
      <Label htmlFor={props.id} className={cn(props.disabled && "text-muted-foreground")}>
        {props.label}
      </Label>
    </div>
  );
}

function CopyField({ id, value, secret = false }: { id: string; value: string; secret?: boolean }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [shown, setShown] = useState(!secret);
  return (
    <div className="flex gap-2">
      <Input id={id} readOnly dir="ltr" value={value} type={shown ? "text" : "password"} className="font-mono" />
      {secret && (
        <Button variant="outline" onClick={() => setShown(!shown)}>
          {shown ? t("common.hide") : t("common.show")}
        </Button>
      )}
      <Button
        variant="outline"
        size="icon"
        aria-label={t("common.copy")}
        title={t("common.copy")}
        onClick={async () => {
          await navigator.clipboard.writeText(value).catch(() => {});
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? <Check /> : <Copy />}
      </Button>
    </div>
  );
}
