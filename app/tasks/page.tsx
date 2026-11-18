"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { useApp } from "@/components/app-shell";
import { useT } from "@/components/i18n";
import { ErrorNote, PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, describeCron, formatTime, type Task } from "@/lib/client";
import { cn } from "@/lib/utils";

type Draft = { id?: string; title: string; cron: string; prompt: string; note?: string };

const TEMPLATES = [
  { id: "daily", name: "tasks.tplDaily", text: "tasks.tplDailyText" },
  { id: "weekly", name: "tasks.tplWeekly", text: "tasks.tplWeeklyText" },
  { id: "watch", name: "tasks.tplWatch", text: "tasks.tplWatchText" },
] as const;

export default function TasksPage() {
  const t = useT();
  const { refresh } = useApp();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [filter, setFilter] = useState<"active" | "archived">("active");
  const [composing, setComposing] = useState(false);
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => setTasks(await api<Task[]>("/api/tasks")), []);
  useEffect(() => {
    load().catch(() => {});
  }, [load]);
  // While a run is in progress, poll for its end.
  const anyRunning = !!tasks?.some((x) => x.running);
  useEffect(() => {
    if (!anyRunning) return;
    const timer = setInterval(() => load().then(refresh).catch(() => {}), 2000);
    return () => clearInterval(timer);
  }, [anyRunning, load, refresh]);

  const guard = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
    } finally {
      setBusy("");
    }
  };

  const parse = () =>
    guard("parse", async () => {
      try {
        const p = await api<Draft & { source: string }>("/api/tasks/parse", { method: "POST", body: { text } });
        setDraft({
          title: p.title,
          cron: p.cron,
          prompt: p.prompt,
          note: p.source === "fallback" ? t("tasks.fallbackNote") : undefined,
        });
      } catch (err) {
        setDraft({ title: "", cron: "0 9 * * *", prompt: text }); // let the user fill in the fields by hand
        throw err;
      }
    });

  const save = () =>
    guard("save", async () => {
      if (!draft) return;
      const body = { title: draft.title, cron: draft.cron, prompt: draft.prompt };
      if (draft.id) await api(`/api/tasks/${draft.id}`, { method: "PATCH", body });
      else await api("/api/tasks", { method: "POST", body });
      setDraft(null);
      setText("");
      setComposing(false);
      await Promise.all([load(), refresh()]);
    });

  const act = (task: Task, label: string, fn: () => Promise<unknown>) =>
    guard(`${label}:${task.id}`, async () => {
      await fn();
      await Promise.all([load(), refresh()]);
    });
  const remove = (task: Task) => {
    if (window.confirm(t("tasks.confirmDelete", { title: task.title }))) act(task, "delete", () => api(`/api/tasks/${task.id}`, { method: "DELETE" }));
  };

  const shown = (tasks || []).filter((x) => (filter === "archived" ? x.archived : !x.archived));
  const archivedCount = (tasks || []).filter((x) => x.archived).length;

  return (
    <PageShell
      title={t("nav.tasks")}
      note={t("tasks.note")}
      actions={
        <Button data-new-task onClick={() => setComposing(true)}>
          <Plus /> {t("tasks.new")}
        </Button>
      }
    >
      <ErrorNote text={error} />

      {composing && !draft && (
        <div className="grid gap-3 rounded-xl border bg-card p-4">
          <p className="text-sm font-medium">{t("tasks.describe")}</p>
          <div className="flex flex-wrap gap-1.5">
            {TEMPLATES.map((tpl) => (
              <Button key={tpl.id} variant="outline" size="sm" data-template={tpl.id} onClick={() => setText(t(tpl.text))}>
                {t(tpl.name)}
              </Button>
            ))}
            {/* No "refresh local emergency info" template: nothing about emergencies is shown in the
                interface. Typing "Refresh my local emergency info" as a task still works (lib/server/tasks.ts). */}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) parse();
            }}
          >
            <Input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={t("tasks.placeholder")} data-task-text aria-label={t("tasks.describeAria")} />
            <Button type="submit" disabled={!text.trim() || busy === "parse"}>
              {busy === "parse" ? t("tasks.reading") : t("common.continue")}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setComposing(false)}>
              {t("common.cancel")}
            </Button>
          </form>
        </div>
      )}

      {draft && (
        <div className="grid gap-3 rounded-xl border bg-card p-4" data-task-draft>
          <p className="text-sm font-medium">{draft.id ? t("tasks.edit") : t("tasks.check")}</p>
          {draft.note && <p className="text-xs text-muted-foreground">{draft.note}</p>}
          <div className="grid gap-1.5">
            <Label htmlFor="task-title">{t("tasks.fieldTitle")}</Label>
            <Input id="task-title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="task-cron">{t("tasks.fieldCron")}</Label>
            <Input id="task-cron" className="font-mono" value={draft.cron} onChange={(e) => setDraft({ ...draft, cron: e.target.value })} dir="ltr" />
            {describeCron(draft.cron, t) && <p className="text-xs text-muted-foreground" data-cron-words>{describeCron(draft.cron, t)}</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="task-prompt">{t("tasks.fieldPrompt")}</Label>
            <Textarea id="task-prompt" rows={3} value={draft.prompt} onChange={(e) => setDraft({ ...draft, prompt: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDraft(null)}>
              {t("common.cancel")}
            </Button>
            <Button data-save-task onClick={save} disabled={busy === "save" || !draft.title.trim() || !draft.cron.trim() || !draft.prompt.trim()}>
              {t("tasks.save")}
            </Button>
          </div>
        </div>
      )}

      <div className="flex gap-1 text-sm">
        {(["active", "archived"] as const).map((f) => (
          <button key={f} data-filter={f} onClick={() => setFilter(f)} className={cn("rounded-md px-3 py-1", filter === f ? "bg-muted font-medium" : "text-muted-foreground hover:text-foreground")}>
            {f === "active" ? t("tasks.active") : archivedCount ? t("tasks.archivedCount", { count: archivedCount }) : t("tasks.archived")}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2">
        {tasks && !shown.length && <p className="text-sm text-muted-foreground">{filter === "active" ? t("tasks.noActive") : t("tasks.noArchived")}</p>}
        {shown.map((task) => (
          <div key={task.id} data-task={task.title} className="flex flex-wrap items-start gap-3 rounded-xl border p-4">
            <div className="min-w-0 flex-1 basis-64 text-sm">
              <div className="flex items-center gap-2">
                {task.unread ? <span className="size-1.5 shrink-0 rounded-full bg-sky-500" aria-label={t("common.unread")} /> : null}
                <Link href={`/chat/${task.chat_id}`} className="truncate font-medium hover:underline">
                  {task.title}
                </Link>
                <code className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs" title={task.cron}>{describeCron(task.cron, t) || task.cron}</code>
              </div>
              <p className="mt-1 line-clamp-2 text-muted-foreground">{task.prompt}</p>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {task.running ? <span className="animate-pulse text-foreground">{t("tasks.runningNow")} </span> : null}
                {task.archived ? t("tasks.notScheduled") : t("chat.nextRun", { time: formatTime(task.next_run) })}
                {task.last_run_at ? <span data-last-run>{" | "}{t("tasks.lastRun", { time: formatTime(task.last_run_at), status: task.last_status === "ok" ? t("tasks.done") : t("tasks.failed") })}</span> : null}
              </p>
            </div>
            <div className="flex shrink-0 gap-1">
              <Button variant="outline" size="sm" data-run disabled={task.running} onClick={() => act(task, "run", () => api(`/api/tasks/${task.id}/run`, { method: "POST" }))}>
                <Play /> {task.running ? t("chat.running") : t("chat.runNow")}
              </Button>
              <Button variant="ghost" size="icon-sm" data-edit aria-label={t("common.edit")} title={t("common.edit")} onClick={() => setDraft({ id: task.id, title: task.title, cron: task.cron, prompt: task.prompt })}>
                <Pencil />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                data-archive
                aria-label={task.archived ? t("chat.unarchive") : t("chat.archive")}
                title={task.archived ? t("tasks.unarchiveHint") : t("tasks.archiveHint")}
                onClick={() => act(task, "archive", () => api(`/api/tasks/${task.id}`, { method: "PATCH", body: { archived: !task.archived } }))}
              >
                {task.archived ? <ArchiveRestore /> : <Archive />}
              </Button>
              <Button variant="ghost" size="icon-sm" data-delete aria-label={t("common.delete")} title={t("common.delete")} onClick={() => remove(task)}>
                <Trash2 />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </PageShell>
  );
}
