"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ContributeAsk } from "@/components/contribute-ask";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUp, BookOpen, Brain, Shapes, Check, ChevronDown, Clock, Copy, FileText, Globe, RefreshCw, Search, Sparkles, Square, Terminal, Users } from "lucide-react";
import { useApp } from "@/components/app-shell";
import { NoticeLine, SourceNotice, type SourceNoticeInfo } from "@/components/disclaimer";
import { useT } from "@/components/i18n";
import { Markdown } from "@/components/markdown";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Key } from "@/lib/i18n";
import {
  api, describeCron, formatDuration, formatTime, setPendingSend, takePendingSend,
  type Chat, type Collection, type Effort, type EffortSetting, type HiveNote, type Message, type Meta, type PageType, type SendOptions, type Skill,
  type MathsNote, type Settings, type Source, type Step, type Task,
} from "@/lib/client";
import { cn } from "@/lib/utils";

type Live = {
  content: string;
  steps: Step[];
  thinking: string;
  thinkStart: number | null;
  thinkMs: number;
  plan: string;
  effort?: Effort;
  effortReason?: string;
  hive: HiveNote[];
  context: Meta;
  maths?: MathsNote;
};
type ChatData = { chat: Chat; messages: Message[]; collectionIds: string[]; task: Task | null; answering?: boolean };
/** How a live answer is followed: a new message or a regeneration (POST), or one already running (attach). */
type Follow = (SendOptions & { attach?: false }) | { attach: true };

const EFFORTS: EffortSetting[] = ["auto", "quick", "think", "deep"];
// Notes the agent stores in English, shown in the interface language.
const NOTE_KEYS: Record<string, Key> = {
  "The code was not run successfully in this answer.": "note.codeNotRun",
  "The first answer did not pass its own check and was revised.": "note.revised",
  "Suggestions from the hive were not verified by a local run.": "note.hiveUnverified",
  "The reasoning reached its limit; this is the best answer from what was worked out. Check it before relying on it.": "note.landed",
  "This answer replaces an earlier one that was given when the reasoning reached its limit: the same reasoning was continued.": "note.continued",
};

export function ChatView({ chatId, projectId = null }: { chatId: string | null; projectId?: string | null }) {
  const t = useT();
  const router = useRouter();
  const { projects, refresh, power, checkTerms } = useApp();
  const [chat, setChat] = useState<Chat | null>(null);
  const [task, setTask] = useState<Task | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [live, setLive] = useState<Live | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<React.ReactNode>(null);
  const [mathsNoRoom, setMathsNoRoom] = useState(false);
  const [modelDown, setModelDown] = useState("");
  const [input, setInput] = useState("");
  const [research, setResearch] = useState(false);
  const [code, setCode] = useState(false);
  const [page, setPage] = useState(false);
  const [diagram, setDiagram] = useState(false);
  const [hive, setHive] = useState(false);
  const [hiveUp, setHiveUp] = useState(false);
  const [effort, setEffort] = useState<EffortSetting>("auto");
  const [skills, setSkills] = useState<Skill[]>([]);
  const [skillIds, setSkillIds] = useState<string[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [collectionIds, setCollectionIds] = useState<string[]>([]);
  const [chunk, setChunk] = useState<Source | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const busy = useRef(false);
  // The page is going away: the local stream is closed, the answer goes on on the server.
  const leaving = useRef(false);

  const applyData = useCallback((data: ChatData) => {
    setChat(data.chat);
    setTask(data.task);
    setMessages(data.messages);
    setCollectionIds(data.collectionIds);
  }, []);
  const load = useCallback(async () => {
    if (!chatId) return null;
    const data = await api<ChatData>(`/api/chats/${chatId}`);
    applyData(data);
    return data;
  }, [chatId, applyData]);

  // Answers run on the server whether or not this page stays open (lib/server/runs.ts). Sending
  // starts one and follows it; opening a chat that is still answering follows it again (attach),
  // replaying what was written so far. Leaving the page only stops following.
  const stream = useCallback(
    async (options: Follow): Promise<void> => {
      if (!chatId) return;
      setError("");
      setNotice(null);
      const state: Live = { content: "", steps: [], thinking: "", thinkStart: null, thinkMs: 0, plan: "", hive: [], context: {} };
      const stopThinking = () => {
        if (state.thinkStart) state.thinkMs += Date.now() - state.thinkStart;
        state.thinkStart = null;
      };
      setLive({ ...state });
      busy.current = true;
      const controller = new AbortController();
      abortRef.current = controller;
      let busyElsewhere = false;
      try {
        const res = options.attach
          ? await fetch(`/api/chats/${chatId}/run`, { signal: controller.signal })
          : await fetch(`/api/chats/${chatId}/messages`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify(options),
              signal: controller.signal,
            });
        if (res.status === 401) return window.location.reload();
        // Nothing running any more: the answer finished meanwhile and is in the chat.
        if (options.attach && !(res.headers.get("content-type") || "").includes("event-stream")) {
          await load().catch(() => {});
          return;
        }
        // Still answering an earlier message (another tab, or the page was reopened): follow that one.
        if (res.status === 409 && !options.attach) {
          if (options.content) setInput(options.content);
          busyElsewhere = true;
          return;
        }
        // Refused because the terms are not (or no longer) accepted: show the dialog again.
        if (res.status === 403 && !options.attach && !(await checkTerms())) {
          if (options.content) setInput(options.content);
          return;
        }
        if (!res.ok || !res.body) throw new Error((await res.json().catch(() => null))?.error || t("chat.requestFailed"));
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let end: number;
          while ((end = buffer.indexOf("\n\n")) >= 0) {
            const line = buffer.slice(0, end);
            buffer = buffer.slice(end + 2);
            if (!line.startsWith("data: ")) continue;
            const event = JSON.parse(line.slice(6));
            switch (event.type) {
              case "user":
                // When attaching, the question is already in the loaded messages.
                if (!options.attach && !options.regenerate && event.message) setMessages((m) => [...m, event.message]);
                state.context = event.context || {};
                break;
              case "effort":
                state.effort = event.effort;
                state.effortReason = event.reason;
                break;
              case "thinking":
                state.thinking += event.text;
                state.thinkStart ??= Date.now();
                break;
              case "plan":
                stopThinking();
                state.plan = event.text;
                break;
              case "maths":
                state.maths = event.note;
                break;
              case "delta":
                stopThinking();
                state.content += event.text;
                break;
              case "reset":
                state.content = "";
                break;
              case "step":
                stopThinking();
                state.steps[event.index] = event.step;
                break;
              case "hive":
                state.hive[event.index] = event.note;
                break;
              case "title":
                setChat((c) => (c ? { ...c, title: event.title } : c));
                refresh();
                continue;
              case "maths_no_room":
                setMathsNoRoom(true);
                break;
              case "done":
                // "Keep thinking" replaces the landed answer it continued.
                if (event.message)
                  setMessages((m) => (!options.attach && options.continueMaths && m[m.length - 1]?.role === "assistant" ? [...m.slice(0, -1), event.message] : [...m, event.message]));
                setLive(null);
                continue;
              case "error":
                setError(event.error);
                continue;
            }
            setLive({ ...state, steps: [...state.steps], hive: [...state.hive] });
          }
        }
      } catch (err) {
        if (leaving.current) return;
        if (controller.signal.aborted) {
          // The local stream was closed (Stop could not reach the server): reload what is stored.
          await new Promise((r) => setTimeout(r, 500));
          await load().catch(() => {});
        } else setError(err instanceof Error ? err.message : t("chat.requestFailed"));
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        busy.current = false;
        if (!leaving.current) {
          setLive(null);
          refresh();
        }
      }
      if (busyElsewhere && !leaving.current) return stream({ attach: true });
    },
    [chatId, load, refresh, t, checkTerms]
  );

  /** Stop: ends the answer on the server, which stores what was written and sends "done". */
  const stop = useCallback(async () => {
    if (!chatId) return;
    try {
      await api(`/api/chats/${chatId}/run`, { method: "DELETE" });
    } catch {
      abortRef.current?.abort();
    }
  }, [chatId]);

  useEffect(() => {
    leaving.current = false;
    return () => {
      leaving.current = true;
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api<Skill[]>("/api/skills").then((s) => setSkills(s.filter((x) => x.enabled))).catch(() => {});
    api<{ collections: Collection[] }>("/api/knowledge").then((k) => setCollections(k.collections)).catch(() => {});
    fetch("/api/hive/status")
      .then(async (r) => setHiveUp(r.ok && (await r.json()).enabled === true))
      .catch(() => {});
    if (!chatId) {
      api<{ model: boolean; modelBaseUrl: string }>("/api/health")
        .then((h) => setModelDown(h.model ? "" : h.modelBaseUrl))
        .catch(() => {});
      return;
    }
    load()
      .then((data) => {
        refresh(); // opening a chat clears its unread mark
        const pending = takePendingSend(chatId);
        if (pending) {
          setResearch(pending.research);
          setCode(pending.code);
          setEffort(pending.effort || "auto");
          stream(pending);
        } else if (data?.answering) stream({ attach: true }); // still answering: follow it again
      })
      .catch((err) => setError(err instanceof Error ? err.message : t("chat.loadError")));
  }, [chatId, load, refresh, stream, t]);

  // A task chat receives new messages from scheduled runs: poll while it is open.
  const isTask = !!chat?.task_id;
  useEffect(() => {
    if (!chatId || !isTask) return;
    const timer = setInterval(async () => {
      if (busy.current) return;
      try {
        const data = await api<ChatData>(`/api/chats/${chatId}`);
        if (busy.current) return;
        setTask(data.task);
        setMessages((old) => (old.length === data.messages.length ? old : data.messages));
      } catch {}
    }, 3000);
    return () => clearInterval(timer);
  }, [chatId, isTask]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages, live]);

  async function send() {
    const content = input.trim();
    if (!content || live) return;
    setInput("");
    const options: SendOptions = { content, research, code, page, diagram, hive, effort, skillIds };
    if (chatId) return stream(options);
    // A new chat is only created once the terms are accepted; otherwise an empty chat would be
    // left behind and the message lost.
    if (!(await checkTerms())) {
      setInput(content);
      return;
    }
    try {
      const created = await api<Chat>("/api/chats", { method: "POST", body: { projectId } });
      if (collectionIds.length) await api(`/api/chats/${created.id}`, { method: "PATCH", body: { collectionIds } });
      setPendingSend(created.id, options);
      await refresh();
      router.push(`/chat/${created.id}`);
    } catch (err) {
      setInput(content);
      setError(err instanceof Error ? err.message : t("common.error"));
    }
  }

  /** "Keep thinking": continue the landed reasoning of the last answer (app/api/chats/[id]/messages, continueMaths). */
  const keepThinking = () => {
    setMathsNoRoom(false);
    stream({ research: false, code: false, continueMaths: true });
  };

  /** No room to continue: switch the setting to Long (the model server restarts with a larger context), wait for it, retry. */
  const switchToLong = async () => {
    setMathsNoRoom(false);
    try {
      const s = await api<Settings>("/api/settings", { method: "PATCH", body: { mathsReasoning: "long" } });
      if (s.modelRestart) {
        setNotice(t("maths.restarting", { tokens: s.modelRestart.context.toLocaleString() }));
        await new Promise((r) => setTimeout(r, 3000));
        for (let i = 0; i < 90; i++) {
          const h = await fetch("/api/health").then((r) => r.json()).catch(() => null);
          if (h?.model) break;
          await new Promise((r) => setTimeout(r, 2000));
        }
        setNotice(null);
      }
      regenerate();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
    }
  };

  const regenerate = () => {
    setMessages((m) => {
      const copy = [...m];
      while (copy.length && copy[copy.length - 1].role === "assistant") copy.pop();
      return copy;
    });
    stream({ research, code, page, diagram, hive, effort, skillIds, regenerate: true });
  };

  const openPage = useCallback(
    async (type: PageType, content: string) => {
      try {
        const saved = await api<{ id: string }>("/api/pages", { method: "POST", body: { type, content, chatId } });
        router.push(`/pages/${saved.id}`);
      } catch (err) {
        setError(err instanceof Error ? err.message : t("pages.saveError"));
      }
    },
    [chatId, router, t]
  );
  const saveSkill = useCallback(async (markdown: string) => {
    try {
      const skill = await api<Skill>("/api/skills/import", { method: "POST", body: { markdown } });
      setNotice(
        <span data-skill-saved>
          {t("chat.skillSaved", { name: skill.name })}{" "}
          <Link href="/customize" className="underline">
            {t("chat.openCustomize")}
          </Link>
        </span>
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : t("skills.saveError"));
    }
  }, [t]);

  const toggleCollection = async (id: string, on: boolean) => {
    const next = on ? [...collectionIds, id] : collectionIds.filter((x) => x !== id);
    setCollectionIds(next);
    if (chatId) await api(`/api/chats/${chatId}`, { method: "PATCH", body: { collectionIds: next } }).catch(() => {});
  };

  const taskAction = async (action: "run" | "archive" | "unarchive") => {
    if (!task) return;
    try {
      if (action === "run") await api(`/api/tasks/${task.id}/run`, { method: "POST" });
      else await api(`/api/tasks/${task.id}`, { method: "PATCH", body: { archived: action === "archive" } });
      await load();
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
    }
  };

  const project = projects.find((p) => p.id === (chat?.project_id ?? projectId));
  const last = messages[messages.length - 1];
  const empty = !messages.length && !live;
  const usedCollections = collections.filter((c) => c.global || collectionIds.includes(c.id)).length;

  return (
    <div className="flex h-full flex-col">
      <ContributeAsk ready={!live && last?.role === "assistant" && messages.filter((m) => m.role === "user").length >= 2} />
      <header className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b px-4 py-1.5 text-sm">
        <span className="truncate font-medium" data-chat-title>{chat?.title || t("chat.new")}</span>
        {project && (
          <Link href={`/projects/${project.id}`} className="truncate text-muted-foreground hover:text-foreground">
            {t("chat.inProject", { project: project.name })}
          </Link>
        )}
        {task && (
          <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground" data-task-header>
            <Clock className="size-3.5" />
            <code className="rounded bg-muted px-1.5 py-0.5" title={task.cron}>{describeCron(task.cron, t) || task.cron}</code>
            {task.archived ? <span>{t("chat.archived")}</span> : <span>{t("chat.nextRun", { time: formatTime(task.next_run) })}</span>}
            {task.running && <span className="animate-pulse text-foreground">{t("chat.running")}</span>}
            <Button variant="outline" size="xs" data-task-run disabled={task.running} onClick={() => taskAction("run")}>
              {t("chat.runNow")}
            </Button>
            <Button variant="outline" size="xs" data-task-archive onClick={() => taskAction(task.archived ? "unarchive" : "archive")}>
              {task.archived ? t("chat.unarchive") : t("chat.archive")}
            </Button>
          </span>
        )}
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
          {/* The welcome also shows in a chat that has no messages yet (not a task or skill-builder chat). */}
          {empty && (!chatId || (chat && !chat.task_id && chat.kind !== "skill-builder")) && (
            <div className="pt-[14vh] text-center" data-chat-empty>
              <h1 className="text-2xl font-semibold tracking-tight">{t("chat.emptyTitle")}</h1>
              <p className="mt-2 text-sm text-muted-foreground">{t("chat.emptyHint")}</p>
            </div>
          )}
          {empty && chat?.kind === "skill-builder" && (
            <p className="text-sm text-muted-foreground">{t("chat.skillBuilderHint")}</p>
          )}
          {empty && task && (
            <div className="rounded-lg border p-3 text-sm text-muted-foreground">
              <p className="font-medium text-foreground">{t("chat.taskOwned")}</p>
              <p className="mt-1">{t("chat.taskOwnedHint", { prompt: task.prompt })}</p>
            </div>
          )}
          {messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} data-role="user" className="ml-auto max-w-[85%] rounded-2xl bg-muted px-4 py-2.5 text-sm whitespace-pre-wrap">
                {m.content}
              </div>
            ) : (
              <div key={m.id} data-role="assistant" className="group/msg text-sm">
                <Extras meta={m.meta} steps={m.steps} />
                {m.content ? <Markdown text={m.content} onOpenPage={openPage} onSaveSkill={saveSkill} /> : <p className="text-muted-foreground">{t("chat.stopped")}</p>}
                <Footer meta={m.meta} onSource={setChunk} />
                {m === last && !live && m.meta.maths?.landed && m.meta.maths.next ? (
                  <MathsMore note={m.meta.maths} noRoom={mathsNoRoom} onContinue={keepThinking} onLong={switchToLong} />
                ) : null}
                {pageBlock(m.content) && (
                  <Button variant="outline" size="sm" className="mt-3" data-save-page onClick={() => openPage("html", pageBlock(m.content)!)}>
                    <FileText /> {t("chat.saveAsPage")}
                  </Button>
                )}
                <div className={cn("mt-2 flex gap-1", m !== last && "opacity-0 group-hover/msg:opacity-100 focus-within:opacity-100")}>
                  <CopyButton text={m.meta.notice ? `${m.content}\n\n${m.meta.notice}` : m.content} />
                  {m === last && !live && !m.meta.run && (
                    <Button variant="ghost" size="icon-sm" data-regenerate aria-label={t("chat.regenerate")} title={t("chat.regenerate")} onClick={regenerate}>
                      <RefreshCw />
                    </Button>
                  )}
                </div>
              </div>
            )
          )}
          {live && (
            <div className="text-sm" data-role="live">
              <Extras
                meta={{ effort: live.effort, effortReason: live.effortReason, plan: live.plan, hive: live.hive, maths: live.maths }}
                steps={live.steps}
                active
                thinking={live.thinking ? { text: live.thinking, start: live.thinkStart, ms: live.thinkMs } : undefined}
              />
              {live.content ? <Markdown text={live.content} live /> : !live.thinkStart && <p className="animate-pulse text-muted-foreground">{t("chat.working")}</p>}
              <Footer meta={live.context} onSource={setChunk} />
            </div>
          )}
          {!live && last?.role === "user" && !error && chatId && (
            <Button variant="outline" size="sm" className="self-start" onClick={regenerate}>
              <RefreshCw /> {t("chat.generate")}
            </Button>
          )}
          {notice && <div className="rounded-lg border px-3 py-2 text-sm">{notice}</div>}
          {error && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
              {last?.role === "user" && chatId && (
                <button className="ms-2 underline" onClick={regenerate}>
                  {t("common.retry")}
                </button>
              )}
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      <div className="shrink-0 px-4 pb-4">
        <div className="mx-auto w-full max-w-3xl">
          {power.learning && (
            <p data-learning-paused className="mb-2 flex flex-wrap items-center gap-x-2 text-xs text-amber-700 dark:text-amber-400">
              <span>{t("chat.learningPaused")}</span>
              <button className="underline" data-learning-use-now onClick={() => api("/api/learn", { method: "POST", body: { action: "stop" } }).catch(() => {})}>
                {t("chat.useNow")}
              </button>
            </p>
          )}
          {modelDown && (
            <p className="mb-2 text-xs text-amber-700 dark:text-amber-400">
              {t("chat.modelDown", { url: modelDown })}
            </p>
          )}
          <div className="rounded-2xl border bg-card p-2 focus-within:border-ring">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  send();
                }
              }}
              rows={1}
              autoFocus
              placeholder={task ? t("chat.placeholderTask") : t("chat.placeholder")}
              aria-label={t("chat.message")}
              data-composer
              className="field-sizing-content max-h-60 min-h-10 w-full resize-none bg-transparent px-2 py-2 text-sm outline-none placeholder:text-muted-foreground"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              <Toggle id="research" on={research && !power.lowPower} onChange={setResearch} disabled={power.lowPower} label={t("chat.research")} hint={power.lowPower ? t("lowpower.off") : t("chat.researchHint")}>
                <Globe className="size-3.5" />
              </Toggle>
              <Toggle id="code" on={code} onChange={setCode} label={t("chat.code")} hint={t("chat.codeHint")}>
                <Terminal className="size-3.5" />
              </Toggle>
              <Toggle id="page" on={page} onChange={(on) => (setPage(on), on && setDiagram(false))} label={t("chat.page")} hint={t("chat.pageHint")}>
                <FileText className="size-3.5" />
              </Toggle>
              <Toggle id="diagram" on={diagram} onChange={(on) => (setDiagram(on), on && setPage(false))} label={t("chat.diagram")} hint={t("chat.diagramHint")}>
                <Shapes className="size-3.5" />
              </Toggle>
              <Toggle
                id="hive"
                on={hive && hiveUp && !power.lowPower}
                onChange={setHive}
                disabled={!hiveUp || power.lowPower}
                label={t("chat.askHive")}
                hint={power.lowPower ? t("lowpower.off") : hiveUp ? `${t("chat.askHiveHint")}. ${t("chat.hiveReadByOthers")}` : t("chat.hiveDown")}
              >
                <Users className="size-3.5" />
              </Toggle>
              <DropdownMenu>
                <DropdownMenuTrigger render={<button className={PILL} data-toggle="effort" aria-label={t("chat.effort")} title={t(`effort.${effort}Hint`)} />}>
                  <Brain className="size-3.5" />
                  {t(`effort.${effort}`)}
                  <ChevronDown className="size-3" />
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-72">
                  {EFFORTS.map((e) => (
                    <DropdownMenuItem key={e} data-effort={e} onClick={() => setEffort(e)} className="flex-col items-start gap-0">
                      <span className={cn(e === effort && "font-medium")}>{t(`effort.${e}`)}</span>
                      <span className="text-xs text-muted-foreground">{t(`effort.${e}Hint`)}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              {skills.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger render={<button className={cn(PILL, skillIds.length > 0 && PILL_ON)} data-toggle="skills" aria-label={t("chat.skills")} title={t("chat.skillsHint")} />}>
                    <Sparkles className="size-3.5" />
                    {t("chat.skills")}{skillIds.length ? ` (${skillIds.length})` : ""}
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-64">
                    {skills.map((s) => (
                      <DropdownMenuCheckboxItem
                        key={s.id}
                        checked={skillIds.includes(s.id)}
                        onCheckedChange={(on) => setSkillIds((ids) => (on ? [...ids, s.id] : ids.filter((x) => x !== s.id)))}
                      >
                        <span className="truncate">{s.name}</span>
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              {collections.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger render={<button className={cn(PILL, usedCollections > 0 && PILL_ON)} data-toggle="knowledge" aria-label={t("chat.knowledge")} title={t("chat.knowledgeHint")} />}>
                    <BookOpen className="size-3.5" />
                    {t("chat.knowledge")}{usedCollections ? ` (${usedCollections})` : ""}
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-64">
                    {collections.map((c) => (
                      <DropdownMenuCheckboxItem
                        key={c.id}
                        checked={!!c.global || collectionIds.includes(c.id)}
                        disabled={!!c.global}
                        onCheckedChange={(on) => toggleCollection(c.id, on)}
                      >
                        <span className="truncate">{c.global ? t("chat.everywhere", { name: c.name }) : c.name}</span>
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <div className="flex-1" />
              {live ? (
                <Button size="icon" data-stop aria-label={t("chat.stop")} title={t("chat.stop")} onClick={stop} className="rounded-full">
                  <Square className="fill-current" />
                </Button>
              ) : (
                <Button size="icon" data-send aria-label={t("common.send")} title={t("common.send")} disabled={!input.trim()} onClick={send} className="rounded-full">
                  <ArrowUp />
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      {chunk && <ChunkDialog source={chunk} onClose={() => setChunk(null)} />}
    </div>
  );
}

const PILL = "flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50 disabled:hover:bg-transparent";
const PILL_ON = "border-sky-600/60 bg-sky-500/15 text-sky-800 hover:text-sky-900 dark:text-sky-300 dark:hover:text-sky-200";

/** The complete HTML document in an answer, if there is one. */
function pageBlock(content: string): string | null {
  const m = content.match(/```html\n([\s\S]*?)\n```/);
  return m && /<!doctype html|<html[\s>]/i.test(m[1]) ? m[1] : null;
}

function Toggle(props: { id: string; on: boolean; onChange: (on: boolean) => void; label: string; hint: string; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" data-toggle={props.id} aria-pressed={props.on} title={props.hint} disabled={props.disabled} onClick={() => props.onChange(!props.on)} className={cn(PILL, props.on && PILL_ON)}>
      {props.children}
      {props.label}
    </button>
  );
}

function CopyButton({ text }: { text: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={t("common.copy")}
      title={t("common.copy")}
      onClick={async () => {
        await navigator.clipboard.writeText(text).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check /> : <Copy />}
    </Button>
  );
}

/** The maths reasoning budget: "thinking longer" with a clock while it runs, then the mode and tokens used. */
function MathsLine({ note, running }: { note: MathsNote; running: boolean }) {
  const t = useT();
  const mode = t(note.mode === "fast" ? "maths.fast" : note.mode === "long" ? "maths.long" : "maths.extended");
  if (running)
    return (
      <div className="flex items-center gap-2 text-xs text-muted-foreground" data-maths="running">
        <Brain className="size-3.5 shrink-0" />
        <span className="animate-pulse">{t("maths.thinking", { tokens: note.budget.toLocaleString() })}</span>
        {note.startedAt && <Elapsed since={note.startedAt} />}
      </div>
    );
  if (!note.tokens) return null;
  return (
    <div>
      <span className={CHIP} data-maths="done" data-landed={note.landed || undefined} title={t("maths.note")}>
        <Brain className="size-3" />
        {t("maths.done", { mode, tokens: note.tokens.toLocaleString() })}
      </span>
    </div>
  );
}

/**
 * Under a landed maths answer: "Keep thinking (up to N tokens)" continues the same reasoning. When the model
 * server's context has no room for that, it offers to switch to Long (a restart with a larger context) and try
 * again, where this computer can; otherwise it says why not.
 */
function MathsMore({ note, noRoom, onContinue, onLong }: { note: MathsNote; noRoom: boolean; onContinue: () => void; onLong: () => void }) {
  const t = useT();
  const [long, setLong] = useState<{ full: boolean; ram: number; fullFromGib: number } | null>(null);
  const stuck = noRoom || !note.canContinue;
  useEffect(() => {
    if (stuck) api<Settings>("/api/settings").then((s) => setLong(s.mathsLong)).catch(() => {});
  }, [stuck]);
  if (!stuck)
    return (
      <Button variant="outline" size="sm" className="mt-2" data-keep-thinking onClick={onContinue}>
        <Brain /> {t("maths.keepThinking", { tokens: note.next!.toLocaleString() })}
      </Button>
    );
  if (!long) return null;
  if (long.full && note.mode !== "long")
    return (
      <div className="mt-2 flex flex-col items-start gap-1" data-maths-no-room>
        <p className="text-xs text-muted-foreground">{t("maths.noRoom")}</p>
        <Button variant="outline" size="sm" data-switch-long onClick={onLong}>
          <Brain /> {t("maths.switchLong")}
        </Button>
      </div>
    );
  return (
    <p className="mt-2 text-xs text-muted-foreground" data-maths-no-room>
      {t("maths.noRoomSmall", { ram: long.ram, min: long.fullFromGib })}
    </p>
  );
}

/** A running clock, for a step or a thinking block that is still going. */
function Elapsed({ since, base = 0 }: { since: number; base?: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  return <span className="tabular-nums">{formatDuration(base + Math.max(0, now - since))}</span>;
}

const CHIP = "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs text-muted-foreground";

/** Everything shown above the answer text: run time, effort, thinking, plan, hive notes, tool steps. */
function Extras({ meta, steps, active = false, thinking }: { meta: Meta; steps: Step[]; active?: boolean; thinking?: { text: string; start: number | null; ms: number } }) {
  const t = useT();
  const showEffort = meta.effort && meta.effort !== "quick";
  return (
    <div className="flex flex-col gap-1.5 empty:hidden [&:not(:empty)]:mb-3">
      {meta.run && <p className="text-xs text-muted-foreground" data-run>{t("chat.runOf", { time: formatTime(meta.run) })}</p>}
      {showEffort && (
        <div>
          <span className={CHIP} data-effort-chip={meta.effort} title={meta.effortReason}>
            <Brain className="size-3" />
            {t(`effort.${meta.effort!}`)}
          </span>
        </div>
      )}
      {meta.maths && (
        <MathsLine note={meta.maths} running={active && meta.maths.tokens === undefined} />
      )}
      {thinking ? (
        <details className="rounded-lg border text-xs" data-thinking>
          <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 text-muted-foreground">
            <Brain className="size-3.5" />
            {thinking.start ? (
              <span className="animate-pulse">
                {t("chat.thinking")} <Elapsed since={thinking.start} base={thinking.ms} />
              </span>
            ) : (
              <span>{t("chat.thoughtFor", { time: formatDuration(thinking.ms) })}</span>
            )}
          </summary>
          <p className="border-t px-3 py-2 whitespace-pre-wrap text-muted-foreground">{thinking.text}</p>
        </details>
      ) : meta.thinkingMs ? (
        <div>
          <span className={CHIP} data-thought title={t("chat.reasoningNotKept")}>
            <Brain className="size-3" />
            {t("chat.thoughtFor", { time: formatDuration(meta.thinkingMs) })}
          </span>
        </div>
      ) : null}
      {meta.plan && (
        <details className="rounded-lg border text-xs" data-plan>
          <summary className="cursor-pointer px-3 py-2 text-muted-foreground">{t("chat.plan")}</summary>
          <p className="border-t px-3 py-2 whitespace-pre-wrap">{meta.plan}</p>
        </details>
      )}
      {(meta.hive || []).map((note, i) => (
        <HiveBlock key={i} note={note} />
      ))}
      {steps.map((s, i) => {
        const running = active && s.output === undefined;
        const Icon = s.type === "search" ? Search : s.type === "fetch" ? Globe : Terminal;
        const time = running && s.startedAt ? <Elapsed since={s.startedAt} /> : s.ms !== undefined && s.ms >= 1000 ? formatDuration(s.ms) : null;
        if (s.type === "python")
          return (
            <details key={i} open className="rounded-lg border text-xs" data-step="python" data-running={running || undefined}>
              <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 text-muted-foreground">
                <Icon className="size-3.5" />
                <span className={cn(running && "animate-pulse")}>{running ? t("chat.pythonRunning") : s.error ? t("chat.pythonFailed") : t("chat.pythonRun")}</span>
                {time && <span className="ms-auto tabular-nums" data-step-time>{time}</span>}
              </summary>
              <pre className="overflow-x-auto border-t px-3 py-2 font-mono">{s.input}</pre>
              {s.output !== undefined && (
                <pre className={cn("max-h-64 overflow-auto border-t bg-muted/40 px-3 py-2 font-mono", s.error && "text-destructive")}>{s.output}</pre>
              )}
            </details>
          );
        return (
          <div key={i} className="flex items-center gap-2 text-xs text-muted-foreground" title={s.output}>
            <Icon className="size-3.5 shrink-0" />
            <span className={cn("truncate", running && "animate-pulse", s.error && "text-destructive")}>
              {s.label}
              {s.error && s.output ? ` (${s.output})` : ""}
            </span>
          </div>
        );
      })}
    </div>
  );
}

const HIVE_REASON: Record<HiveNote["reason"], Key> = { user: "hive.reasonUser", stuck: "hive.reasonStuck", check: "hive.reasonCheck" };

/** One question that went out to the hive: a line saying so, what was sent, and the replies. */
function HiveBlock({ note }: { note: HiveNote }) {
  const t = useT();
  if (!note.sent)
    return (
      <p className="text-xs text-muted-foreground" data-hive="down">
        <Users className="me-1 inline size-3.5" />
        {t("hive.localOnly", { error: note.error || t("chat.hiveDown") })}
      </p>
    );
  return (
    <div className="rounded-lg border text-xs" data-hive="sent">
      <p className="flex items-center gap-2 px-3 py-2 text-muted-foreground">
        <Users className="size-3.5 shrink-0" />
        <span>
          {t("hive.sent", { reason: t(HIVE_REASON[note.reason]) })}
          {note.pending ? <span className="animate-pulse"> {t("hive.waiting")}</span> : note.error ? ` ${note.error}.` : ""}
        </span>
      </p>
      {note.timedOut && !note.pending ? (
        <p className="border-t px-3 py-1.5 text-amber-700 dark:text-amber-400" data-hive-timed-out>
          {t("hive.peersTimedOut", { count: note.timedOut })}
        </p>
      ) : null}
      <details className="border-t">
        <summary className="cursor-pointer px-3 py-1.5 text-muted-foreground">{t("hive.whatWasSent")}</summary>
        {note.redactions?.length ? (
          <p className="px-3 pb-1 text-amber-700 dark:text-amber-400" data-redactions>
            {t("hive.redacted", { list: note.redactions.map((r) => `${r.type} (${r.count})`).join(", ") })}
          </p>
        ) : null}
        <pre className="max-h-48 overflow-auto px-3 pb-2 font-mono whitespace-pre-wrap" dir="ltr">{note.sent}</pre>
      </details>
      <details className="border-t">
        <summary className="cursor-pointer px-3 py-1.5 text-muted-foreground">{t("hive.answers", { count: note.answers.length })}</summary>
        {note.answers.map((a, i) => (
          <div key={i} className="border-t px-3 py-2">
            <p className="mb-1 flex flex-wrap items-center gap-2 text-muted-foreground">
              <span className="font-mono">{a.peer.slice(-8)}</span>
              <span>{formatDuration(a.ms)}</span>
              <span className={cn("rounded-full border px-1.5", a.verified && "border-emerald-600/50 text-emerald-700 dark:text-emerald-400", a.rejected && "border-destructive/50 text-destructive")}>
                {!a.valid ? t("hive.invalid") : a.verified ? t("hive.ranLocally") : a.rejected ? t("hive.failedLocally") : t("hive.unverified")}
              </span>
            </p>
            <pre className="max-h-48 overflow-auto font-mono whitespace-pre-wrap">{a.text}</pre>
          </div>
        ))}
      </details>
    </div>
  );
}

/** Under the answer: notes from the agent, skills used, knowledge sources and their images. */
function Footer({ meta, onSource }: { meta: Meta; onSource: (s: Source) => void }) {
  const t = useT();
  if (!meta.notes?.length && !meta.skills?.length && !meta.sources?.length && !meta.notice) return null;
  const images = (meta.sources || []).flatMap((s) => (s.images || []).map((img) => ({ ...img, source: s })));
  return (
    <div className="mt-3 flex flex-col gap-1.5">
      {(meta.notes || []).map((n, i) => (
        <p key={i} className="text-xs text-amber-700 dark:text-amber-400">
          {NOTE_KEYS[n] ? t(NOTE_KEYS[n]) : n}
        </p>
      ))}
      {images.length > 0 && (
        <div className="flex flex-wrap gap-2" data-source-images>
          {images.map((img, i) => (
            <button key={i} className="max-w-48 text-start" onClick={() => onSource(img.source)} title={img.source.title}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.src} alt={img.alt} loading="lazy" className="max-h-32 rounded-lg border bg-white" />
              <span className="mt-0.5 block text-xs text-muted-foreground">{img.alt}</span>
              {img.credit && <span className="block text-[11px] text-muted-foreground opacity-80" data-credit>{img.credit}</span>}
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5 empty:hidden">
        {(meta.skills || []).map((s) => (
          <span key={s.id} className={CHIP} data-used-skill={s.name} title={s.auto ? t("chat.skillAuto") : t("chat.skillPicked")}>
            <Sparkles className="size-3" />
            {t("chat.usedSkill", { name: s.name })}
          </span>
        ))}
        {meta.sources?.length ? <span className="py-0.5 text-xs text-muted-foreground">{t("chat.sources")}</span> : null}
        {(meta.sources || []).map((s) => (
          <button key={s.chunkId} data-source className={cn(CHIP, "hover:bg-muted hover:text-foreground")} onClick={() => onSource(s)} title={`${s.collection}${s.heading ? " - " + s.heading : ""}`}>
            <BookOpen className="size-3" />
            {s.title}
          </button>
        ))}
      </div>
      {/* Added by the app (not the model) when the answer used emergency or other safety-related sources. */}
      {meta.notice && <NoticeLine text={meta.notice} data-answer-notice />}
    </div>
  );
}

function ChunkDialog({ source, onClose }: { source: Source; onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState<string | null>(null);
  const [notice, setNotice] = useState<SourceNoticeInfo | null>(null);
  useEffect(() => {
    api<{ text: string; notice?: SourceNoticeInfo }>(`/api/knowledge/chunks/${source.chunkId}`)
      .then((c) => {
        setText(c.text);
        setNotice(c.notice || null);
      })
      .catch((err) => setText(err instanceof Error ? err.message : t("common.error")));
  }, [source.chunkId, t]);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{source.title}</DialogTitle>
          <DialogDescription>
            {source.collection}
            {source.heading ? ` - ${source.heading}` : ""}
          </DialogDescription>
        </DialogHeader>
        <SourceNotice notice={notice} />
        <div className="max-h-[60vh] overflow-y-auto text-sm">{text === null ? t("common.loading") : <Markdown text={text} />}</div>
      </DialogContent>
    </Dialog>
  );
}
