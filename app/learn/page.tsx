"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useApp } from "@/components/app-shell";
import { useT } from "@/components/i18n";
import { LearnShare } from "@/components/learn-share";
import { LearnContribute } from "@/components/learn-contribute";
import { LearnChecks } from "@/components/learn-checks";
import { ErrorNote, PageShell } from "@/components/page-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { Key } from "@/lib/i18n";
import { api, formatTime } from "@/lib/client";

type Score = { before: number; after: number; wins?: number; losses?: number; role?: string };
type Report = {
  generation: string;
  outcome: string | null;
  practice?: { practised?: number; accepted?: number; exercises?: number };
  sources?: { user: number; self: number };
  topics?: Record<string, number>;
  data?: { own_examples?: number; replay_examples?: number } | null;
};
type Status = {
  available: boolean;
  reason?: string;
  enabled: boolean;
  paused: boolean;
  use_my_code_runs: boolean;
  running_pid: number | null;
  handover: { reason: string } | null;
  progress: {
    phase: string;
    generation?: string;
    last_outcome?: string | null;
    practice?: { done: number; total: number; accepted: number };
    train?: { done: number; total: number };
    eval?: { candidate_items: number };
  };
  active: { generation: string | null; updated_at?: number };
  generations: { generation: string; created_at: number; scores: Record<string, Score> | null }[];
  last_report: Report | null;
  conditions: { ok: boolean; reasons: { code: string; text: string }[] };
  model: { file: string | null; name: string | null };
  pack: { error?: string; placeholder?: boolean; model?: string };
  backend: string | null;
  setup: { ready: boolean; state?: string; step?: number; steps?: number; download_gb?: number; minutes?: string };
  experience?: { available?: number } | null;
};
type Entry = { seq: number; time: number; kind: string; generation: string | null; scores?: Record<string, Score>; decision?: { reasons?: string[] }; received?: { name?: string | null } };
type History = { entries: Entry[]; verify: { ok: boolean; problems: string[] } | null };

const AREAS = ["coding", "math", "instruction", "test_writing", "own_heldout", "probe"];
const pts = (x: number) => `${x >= 0 ? "+" : ""}${Math.round(x * 100)}`;

export default function LearningPage() {
  const t = useT();
  const { power } = useApp();
  const [status, setStatus] = useState<Status | null>(null);
  const [history, setHistory] = useState<History>({ entries: [], verify: null });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, h] = await Promise.all([api<Status>("/api/learn"), api<History>("/api/learn/history")]);
      setStatus(s);
      setHistory(h);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
    }
  }, [t]);
  useEffect(() => {
    load();
    const timer = setInterval(load, power.lowPower ? 60_000 : 5000);
    return () => clearInterval(timer);
  }, [load, power.lowPower]);

  const act = async (body: Record<string, unknown>, done = "") => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api("/api/learn", { method: "POST", body });
      setMessage(done);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  };
  const setOwnRuns = async (on: boolean) => {
    try {
      await api("/api/learn/settings", { method: "PATCH", body: { use_my_code_runs: on } });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
    }
  };

  if (!status) return <div className="p-8 text-sm text-muted-foreground">{t("common.loading")}</div>;
  if (!status.available)
    return (
      <PageShell title={t("learn.title")} note={t("learn.note")}>
        <Notice id="no-python" text={t("learn.noPython")} />
        <LearnChecks />
        <About t={t} />
      </PageShell>
    );

  const reason = (code: string, text: string) => {
    const key = `learn.reason.${code}` as Key;
    const out = t(key);
    return out === key ? text : out;
  };
  const p = status.progress;
  const waiting = !status.conditions.ok && status.conditions.reasons.length ? reason(status.conditions.reasons[0].code, status.conditions.reasons[0].text) : "";
  let line: string;
  if (!status.enabled) line = t("learn.stateOff");
  else if (status.paused) line = t("learn.stateWaiting", { reason: t("learn.reason.paused") });
  else if (p.phase === "practice" && p.practice && (status.running_pid || !waiting))
    line = t("learn.statePractising", { done: p.practice.done, total: p.practice.total, accepted: p.practice.accepted });
  else if (p.phase === "train" && p.train && (status.running_pid || !waiting)) line = t("learn.stateTraining", { done: p.train.done ?? 0, total: p.train.total ?? 0 });
  else if (p.phase === "eval" && (status.running_pid || !waiting)) line = t("learn.stateTesting", { done: p.eval?.candidate_items ?? 0 });
  else if (status.running_pid) line = p.generation ? t("learn.stateWorking", { generation: p.generation }) : t("learn.stateRunning");
  else if (waiting) line = t("learn.stateWaiting", { reason: waiting });
  else line = t("learn.stateIdle");
  const last = status.last_report;
  const outcomeText = last?.outcome ? t(`learn.outcome.${last.outcome}` as Key) : "";

  const packMissing = !!status.pack.error;
  const active = status.active.generation;
  const activeScores = status.generations.find((g) => g.generation === active)?.scores || null;
  const adoptedAt = (gen: string) => history.entries.filter((e) => e.kind === "adopt" && e.generation === gen).pop()?.time;
  const rollback = (target: string, label: string) => {
    if (!window.confirm(t("learn.confirmRollback", { version: label }))) return;
    act({ action: "rollback", target });
  };

  return (
    <PageShell
      title={t("learn.title")}
      note={t("learn.note")}
      actions={
        <>
          <Button size="sm" data-learn-now disabled={busy || !status.enabled || packMissing || power.lowPower} onClick={() => act({ action: "run" }, t("learn.started"))}>
            {t("learn.learnNow")}
          </Button>
          {status.enabled && (
            <Button size="sm" variant="outline" data-learn-pause disabled={busy} onClick={() => act({ action: status.paused ? "resume" : "pause" })}>
              {status.paused ? t("learn.resume") : t("learn.pause")}
            </Button>
          )}
        </>
      }
    >
      {packMissing && (
        <Notice id="no-pack" text={status.model.name ? t("learn.noPack", { model: status.model.name }) : t("learn.noPackNoModel")} />
      )}
      {status.pack.placeholder && <Notice id="placeholder-pack" text={t("learn.placeholderPack")} />}
      {status.enabled && !status.setup.ready && (
        <div data-learn-setup className="flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2 text-sm">
          <span className="min-w-0 flex-1">
            {status.setup.state === "unsupported"
              ? t("learn.setupUnsupported")
              : status.setup.state === "running"
                ? t("learn.setupRunning", { step: status.setup.step ?? 1, steps: status.setup.steps ?? 3 })
                : status.setup.state === "failed"
                  ? t("learn.setupFailed")
                  : t("learn.setupNeeded", { gb: status.setup.download_gb ?? 1, minutes: status.setup.minutes ?? "10" })}
          </span>
          {status.setup.state !== "running" && status.setup.state !== "unsupported" && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => act({ action: "setup" })}>
              {t("learn.prepare")}
            </Button>
          )}
        </div>
      )}

      <section className="flex flex-col gap-3 rounded-xl border p-4">
        <label className="flex items-center justify-between gap-3 text-sm font-medium">
          {t("learn.switch")}
          <Switch data-learn-switch checked={status.enabled} disabled={busy} onCheckedChange={(on) => act({ action: on ? "on" : "off" })} />
        </label>
        <p className="text-sm" data-learn-state>
          {line}
        </p>
        {status.handover && <p className="text-sm text-amber-700 dark:text-amber-400">{t("chat.learningPaused")}</p>}
        {outcomeText && (
          <p className="text-sm text-muted-foreground" data-learn-last>
            {t("learn.lastResult", { result: outcomeText })}
          </p>
        )}
        {message && <p className="text-sm text-muted-foreground">{message}</p>}
        <ErrorNote text={error} />
      </section>

      <LearnChecks />

      <Section id="model" title={t("learn.modelInUse")}>
        <p className="text-sm" data-learn-active>
          {active ? t("learn.version", { generation: active, date: formatTime((adoptedAt(active) || status.active.updated_at || 0) * 1000) }) : t("learn.shipped")}
        </p>
        {activeScores ? <Scores t={t} scores={activeScores} /> : <p className="text-sm text-muted-foreground">{t("learn.noScores")}</p>}
        <div className="flex flex-col divide-y rounded-lg border" data-learn-versions>
          <VersionRow label={t("learn.shipped")} inUse={!active} useLabel={t("learn.useVersion")} inUseLabel={t("learn.inUse")} disabled={busy} onUse={() => rollback("base", t("learn.shipped"))} id="base" />
          {[...status.generations].reverse().map((g) => (
            <VersionRow
              key={g.generation}
              id={g.generation}
              label={`${g.generation} · ${formatTime(g.created_at * 1000)}`}
              inUse={g.generation === active}
              useLabel={t("learn.useVersion")}
              inUseLabel={t("learn.inUse")}
              disabled={busy}
              onUse={() => rollback(g.generation, g.generation)}
            />
          ))}
        </div>
      </Section>

      <Section id="practised" title={t("learn.practised")}>
        {last ? (
          <div className="flex flex-col gap-1 text-sm" data-learn-report>
            <p>{t("learn.practisedLine", { generation: last.generation, practised: last.practice?.practised ?? 0, accepted: last.practice?.accepted ?? 0 })}</p>
            {last.sources && <p className="text-muted-foreground">{t("learn.sources", { user: last.sources.user, self: last.sources.self })}</p>}
            {last.topics && Object.keys(last.topics).length > 0 && <p className="text-muted-foreground">{t("learn.topics", { topics: Object.keys(last.topics).join(", ") })}</p>}
            {last.data && <p className="text-muted-foreground">{t("learn.examples", { own: last.data.own_examples ?? 0, replay: last.data.replay_examples ?? 0 })}</p>}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t("learn.nothingYet")}</p>
        )}
      </Section>

      <Section id="history" title={t("learn.history")}>
        {history.verify && (
          <p className={`text-xs ${history.verify.ok ? "text-muted-foreground" : "text-destructive"}`} data-learn-verify>
            {history.verify.ok ? t("learn.historyOk") : t("learn.historyBad", { problem: history.verify.problems[0] || "" })}
          </p>
        )}
        {history.entries.length ? (
          <ul className="flex flex-col divide-y rounded-lg border" data-learn-history>
            {[...history.entries].reverse().map((e) => (
              <li key={e.seq} className="flex flex-col gap-1 px-3 py-2 text-sm" data-kind={e.kind}>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={e.kind === "adopt" ? "default" : "secondary"}>{t(`learn.kind.${e.kind}` as Key)}</Badge>
                  <span>{e.generation || t("learn.shipped")}</span>
                  {e.received && (
                    <Badge variant="outline" data-received-badge>
                      {t("learn.share.received")}
                      {e.received.name ? ` · ${e.received.name}` : ""}
                    </Badge>
                  )}
                  <span className="text-xs text-muted-foreground">{formatTime(e.time * 1000)}</span>
                </div>
                {e.scores && Object.keys(e.scores).length > 0 && <Scores t={t} scores={e.scores} compact />}
                {e.decision?.reasons?.length ? (
                  <p className="text-xs text-muted-foreground" dir="ltr">
                    {e.decision.reasons.join("; ")}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t("learn.nothingYet")}</p>
        )}
      </Section>

      <Section id="choices" title={t("nav.settings")}>
        <label className="flex items-center justify-between gap-3 text-sm">
          {t("learn.ownRuns")}
          <Switch data-learn-own-runs checked={status.use_my_code_runs} onCheckedChange={setOwnRuns} />
        </label>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t("learn.ownRunsExplain")}
          {status.use_my_code_runs && status.experience?.available !== undefined ? ` ${t("learn.ownRunsCount", { count: status.experience.available })}` : ""}
        </p>
        <p className="text-xs text-muted-foreground">
          <Link href="/settings#learning" className="underline">
            {t("learn.limits")}
          </Link>
        </p>
      </Section>

      <LearnShare busy={busy} onChanged={load} />

      <LearnContribute busy={busy} />

      <About t={t} />
    </PageShell>
  );
}

function Notice({ id, text }: { id: string; text: string }) {
  return (
    <p data-learn-notice={id} className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
      {text}
    </p>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section data-section={id} className="flex flex-col gap-3 rounded-xl border p-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function VersionRow(props: { id: string; label: string; inUse: boolean; useLabel: string; inUseLabel: string; disabled: boolean; onUse: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2 px-3 py-2 text-sm" data-version={props.id}>
      <span>{props.label}</span>
      {props.inUse ? (
        <Badge>{props.inUseLabel}</Badge>
      ) : (
        <Button size="sm" variant="outline" disabled={props.disabled} data-use-version={props.id} onClick={props.onUse}>
          {props.useLabel}
        </Button>
      )}
    </div>
  );
}

function Scores({ t, scores, compact }: { t: ReturnType<typeof useT>; scores: Record<string, Score>; compact?: boolean }) {
  const rows = AREAS.filter((a) => scores[a]);
  return (
    <table className={`w-full text-start ${compact ? "text-xs" : "text-sm"}`} data-learn-scores>
      <thead className="text-xs text-muted-foreground">
          <tr>
            <th className="py-1 text-start font-normal">{t("learn.area")}</th>
            <th className="py-1 text-end font-normal">{t("learn.before")}</th>
            <th className="py-1 text-end font-normal">{t("learn.after")}</th>
            <th className="py-1 text-end font-normal">{t("learn.change")}</th>
          </tr>
      </thead>
      <tbody>
        {rows.map((a) => {
          const s = scores[a];
          const diff = s.after - s.before;
          return (
            <tr key={a} data-area={a}>
              <td className="py-0.5">{t(`learn.area.${a}` as Key)}</td>
              <td className="py-0.5 text-end tabular-nums">{Math.round(s.before * 100)}</td>
              <td className="py-0.5 text-end tabular-nums">{Math.round(s.after * 100)}</td>
              <td className={`py-0.5 text-end tabular-nums ${diff > 0 ? "text-emerald-600" : diff < 0 ? "text-destructive" : ""}`}>{pts(diff)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function About({ t }: { t: ReturnType<typeof useT> }) {
  return (
    <Section id="about" title={t("learn.about")}>
      <p className="text-sm leading-relaxed whitespace-pre-line">{t("learn.explain")}</p>
      <p className="text-xs leading-relaxed text-muted-foreground" data-learn-disclaimer>
        {t("learn.disclaimer")}
      </p>
    </Section>
  );
}
