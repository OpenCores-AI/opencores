"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, Copy, Send, UserX } from "lucide-react";
import { useApp } from "@/components/app-shell";
import { useT } from "@/components/i18n";
import { ErrorNote } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { api, formatTime, type Friend, type FriendMessage, type HiveStatus } from "@/lib/client";
import { cn } from "@/lib/utils";

/** Friends on the hive: invite codes, requests, a message thread per friend, and Buzz. */
export default function FriendsPage() {
  const t = useT();
  const { onHiveEvent, friendUnread, clearFriendUnread } = useApp();
  const [status, setStatus] = useState<HiveStatus | null | undefined>(undefined);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [messages, setMessages] = useState<FriendMessage[]>([]);
  const [name, setName] = useState("");
  const [invite, setInvite] = useState("");
  const [code, setCode] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [buzzUntil, setBuzzUntil] = useState<Record<string, number>>({});
  const [now, setNow] = useState(0);
  const bottom = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<string | null>(null);

  const hive = useCallback(async <T,>(path: string, body?: Record<string, unknown>): Promise<T> => api<T>(`/api/hive/${path}`, body ? { method: "POST", body } : {}), []);
  // Several loads can be in flight at once (after an action and after the event it causes), and
  // their answers can arrive out of order. Only the answer to the newest request is applied, so an
  // older list (a friend still "outgoing", a thread without the reply) never overwrites a newer one.
  const friendsSeq = useRef(0);
  const messagesSeq = useRef(0);
  const loadFriends = useCallback(async () => {
    const seq = ++friendsSeq.current;
    const list = await hive<Friend[]>("friends");
    if (seq === friendsSeq.current) setFriends(list);
  }, [hive]);
  const loadMessages = useCallback(
    async (peer: string) => {
      const seq = ++messagesSeq.current;
      const list = await hive<FriendMessage[]>(`messages?peer=${encodeURIComponent(peer)}`);
      if (seq === messagesSeq.current && selectedRef.current === peer) setMessages(list);
    },
    [hive]
  );

  useEffect(() => {
    hive<HiveStatus>("status")
      .then((s) => {
        setStatus(s);
        setName(s.name || "");
        return loadFriends();
      })
      .catch(() => setStatus(null));
  }, [hive, loadFriends]);

  // Live updates from the daemon.
  useEffect(
    () =>
      onHiveEvent((e) => {
        // On (re)connection, reload: events sent before the stream was connected are not replayed.
        if (e.type === "open") {
          loadFriends().catch(() => {});
          if (selectedRef.current) loadMessages(selectedRef.current).catch(() => {});
          return;
        }
        if (e.type.startsWith("friend-") || e.type === "peer-blocked") loadFriends().catch(() => {});
        if ((e.type === "message" || e.type === "message-status") && e.data.peer === selectedRef.current) loadMessages(String(e.data.peer)).catch(() => {});
      }),
    [onHiveEvent, loadFriends, loadMessages]
  );

  const select = (peer: string) => {
    selectedRef.current = peer;
    document.body.setAttribute("data-friend", peer); // lets the shell know this thread is on screen
    setSelected(peer);
    setMessages([]);
    clearFriendUnread(peer);
    loadMessages(peer).catch(() => {});
  };
  useEffect(
    () => () => {
      document.body.removeAttribute("data-friend");
    },
    []
  );
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages]);
  // The Buzz cooldown counts down once a second while one is active.
  const cooling = Object.values(buzzUntil).some((until) => until > now);
  useEffect(() => {
    if (!cooling) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [cooling]);

  const guard = async (fn: () => Promise<unknown>) => {
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
    }
  };
  const act = (peer: string, action: "accept" | "decline" | "remove" | "block") =>
    guard(async () => {
      await hive(`friends/${encodeURIComponent(peer)}/${action}`, {});
      if (action !== "accept" && selected === peer) setSelected((selectedRef.current = null));
      clearFriendUnread(peer);
      await loadFriends();
    });
  // Shared learning: a separate, explicit trust per friend, with a warning before it is given.
  const setLearnTrust = (f: Friend, trusted: boolean) =>
    guard(async () => {
      if (trusted && !window.confirm(t("friends.learnTrustConfirm", { name: f.name || t("friends.unnamed") }))) return;
      await hive(`friends/${encodeURIComponent(f.peerId)}/learning`, { trusted });
      await loadFriends();
    });
  const send = () =>
    guard(async () => {
      if (!selected || !text.trim()) return;
      const body = text.trim();
      setText("");
      await hive("messages", { peer: selected, text: body });
      await loadMessages(selected);
    });
  const buzz = (peer: string) =>
    guard(async () => {
      const res = await fetch("/api/hive/buzz", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ peer }) });
      const data = await res.json().catch(() => ({}));
      const start = Date.now();
      setNow(start);
      if (res.ok) setBuzzUntil((b) => ({ ...b, [peer]: start + 30_000 }));
      else if (res.status === 429) setBuzzUntil((b) => ({ ...b, [peer]: start + (Number(data.retryAfterMs) || 30_000) }));
      else if (data.code === "offline" || data.error === "offline") throw new Error(t("friends.buzzOffline"));
      else throw new Error(data.error || t("common.error"));
    });

  if (status === undefined) return <div className="p-8 text-sm text-muted-foreground">{t("common.loading")}</div>;
  if (status === null)
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="text-xl font-semibold tracking-tight">{t("nav.friends")}</h1>
        <p className="mt-3 rounded-lg border px-3 py-2 text-sm text-muted-foreground" data-friends-down>
          {t("friends.hiveDown")}
        </p>
      </div>
    );

  const display = (f: Friend) => f.name || t("friends.unnamed");
  const incoming = friends.filter((f) => f.state === "incoming");
  const outgoing = friends.filter((f) => f.state === "outgoing");
  const list = friends.filter((f) => f.state === "friend");
  const current = list.find((f) => f.peerId === selected);
  const wait = current ? Math.ceil(((buzzUntil[current.peerId] || 0) - now) / 1000) : 0;

  return (
    <div className="flex h-full flex-col md:flex-row">
      <div className="flex max-h-[50%] w-full shrink-0 flex-col gap-4 overflow-y-auto border-b p-4 md:max-h-none md:w-80 md:border-e md:border-b-0">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{t("nav.friends")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("friends.note")}</p>
        </div>
        <ErrorNote text={error} />

        <section className="grid gap-2 text-sm">
          <label htmlFor="my-name" className="font-medium">
            {t("friends.myName")}
          </label>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              guard(async () => setStatus(await hive<HiveStatus>("profile", { name: name.trim() })));
            }}
          >
            <Input id="my-name" value={name} maxLength={24} placeholder={t("friends.namePlaceholder")} onChange={(e) => setName(e.target.value)} />
            <Button type="submit" variant="outline" data-save-name disabled={name.trim() === (status.name || "")}>
              {t("common.save")}
            </Button>
          </form>
          <p className="font-medium">{t("friends.invite")}</p>
          {invite ? (
            <div className="flex gap-2">
              <Input readOnly dir="ltr" value={invite} className="font-mono text-xs" data-invite-code aria-label={t("friends.invite")} />
              <Button
                variant="outline"
                size="icon"
                aria-label={t("common.copy")}
                title={t("common.copy")}
                onClick={async () => {
                  await navigator.clipboard.writeText(invite).catch(() => {});
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                <Copy className={cn(copied && "text-emerald-600")} />
              </Button>
            </div>
          ) : (
            <Button variant="outline" className="justify-self-start" data-create-invite onClick={() => guard(async () => setInvite((await hive<{ code: string }>("friends/invite", {})).code))}>
              {t("friends.createInvite")}
            </Button>
          )}
          <p className="text-xs text-muted-foreground">{t("friends.inviteHint")}</p>
        </section>

        <section className="grid gap-2 text-sm">
          <p className="font-medium">{t("friends.addTitle")}</p>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              guard(async () => {
                await hive("friends/add", { code: code.trim() });
                setCode("");
                await loadFriends();
              });
            }}
          >
            <Input dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} placeholder={t("friends.addPlaceholder")} data-add-code aria-label={t("friends.addPlaceholder")} />
            <Button type="submit" data-add-friend disabled={code.trim().length < 6}>
              {t("common.add")}
            </Button>
          </form>
        </section>

        {(incoming.length > 0 || outgoing.length > 0) && (
          <section className="grid gap-2 text-sm">
            <p className="font-medium">{t("friends.requests")}</p>
            {incoming.map((f) => (
              <div key={f.peerId} className="rounded-lg border p-2" data-request={display(f)}>
                <p>{t("friends.wants", { name: display(f) })}</p>
                <div className="mt-2 flex gap-2">
                  <Button size="xs" data-accept onClick={() => act(f.peerId, "accept")}>
                    {t("friends.accept")}
                  </Button>
                  <Button size="xs" variant="outline" data-decline onClick={() => act(f.peerId, "decline")}>
                    {t("friends.decline")}
                  </Button>
                </div>
              </div>
            ))}
            {outgoing.map((f) => (
              <p key={f.peerId} className="flex items-center gap-2 text-xs text-muted-foreground" data-outgoing>
                <span className="flex-1">{t("friends.waiting", { name: display(f) })}</span>
                <button className="underline" onClick={() => act(f.peerId, "remove")}>
                  {t("common.cancel")}
                </button>
              </p>
            ))}
          </section>
        )}

        <section className="grid gap-1 text-sm">
          <p className="font-medium">{t("friends.list")}</p>
          {!list.length && <p className="text-muted-foreground">{t("friends.none")}</p>}
          {list.map((f) => (
            <button
              key={f.peerId}
              data-friend={display(f)}
              data-online={f.online}
              onClick={() => select(f.peerId)}
              className={cn("flex items-center gap-2 rounded-md px-2 py-1.5 text-start hover:bg-muted", selected === f.peerId && "bg-muted")}
            >
              <span className={cn("size-2 shrink-0 rounded-full", f.online ? "bg-emerald-500" : "bg-muted-foreground/40")} title={f.online ? t("friends.online") : t("friends.offline")} />
              <span className="min-w-0 flex-1 truncate">{display(f)}</span>
              {friendUnread[f.peerId] ? <span className="rounded-full bg-sky-500 px-1.5 text-xs text-white" data-friend-unread>{friendUnread[f.peerId]}</span> : null}
            </button>
          ))}
        </section>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        {!current ? (
          <p className="m-auto p-6 text-sm text-muted-foreground">{t("friends.select")}</p>
        ) : (
          <>
            <header className="flex min-h-12 shrink-0 flex-wrap items-center gap-2 border-b px-4 py-1.5 text-sm">
              <span className="font-medium">{display(current)}</span>
              <span className="text-xs text-muted-foreground">{current.online ? t("friends.online") : t("friends.offline")}</span>
              <div className="flex-1" />
              <Button variant="outline" size="sm" data-buzz disabled={wait > 0} onClick={() => buzz(current.peerId)}>
                <BellRing /> {wait > 0 ? t("friends.buzzWait", { seconds: wait }) : t("friends.buzz")}
              </Button>
              <Button variant="ghost" size="sm" data-remove-friend onClick={() => window.confirm(t("friends.confirmRemove", { name: display(current) })) && act(current.peerId, "remove")}>
                <UserX /> {t("friends.remove")}
              </Button>
              <Button variant="ghost" size="sm" data-block-friend onClick={() => window.confirm(t("friends.confirmBlock", { name: display(current) })) && act(current.peerId, "block")}>
                {t("friends.block")}
              </Button>
            </header>
            <div className="flex flex-col gap-1 border-b px-4 py-2 text-sm" data-learn-trust-row>
              <label className="flex items-center justify-between gap-3">
                {t("friends.learnTrust")}
                <Switch data-learn-trust checked={current.learnTrusted === true} onCheckedChange={(v) => setLearnTrust(current, v)} />
              </label>
              <p className="text-xs leading-relaxed text-muted-foreground">{t("friends.learnTrustNote", { name: display(current) })}</p>
            </div>
            <div className="flex-1 overflow-y-auto">
              <div className="mx-auto flex w-full max-w-2xl flex-col gap-2 px-4 py-4" data-thread>
                {!messages.length && <p className="text-sm text-muted-foreground">{t("friends.empty")}</p>}
                {messages.map((m) => (
                  <div key={m.id} data-message={m.dir} data-status={m.status} className={cn("max-w-[80%] rounded-2xl px-3 py-2 text-sm", m.dir === "out" ? "ms-auto bg-muted" : "me-auto border")}>
                    {/* Plain text only: rendered as text, never as HTML or markdown. */}
                    <p className="break-words whitespace-pre-wrap">{m.text}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {formatTime(m.ts)}
                      {m.dir === "out" && m.status === "queued" ? ` · ${t("friends.pending")}` : ""}
                      {m.status === "failed" ? ` · ${t("friends.failed")}` : ""}
                      {m.status === "expired" ? ` · ${t("friends.expired")}` : ""}
                    </p>
                  </div>
                ))}
                <div ref={bottom} />
              </div>
            </div>
            <form
              className="flex shrink-0 gap-2 border-t p-3"
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
            >
              <Input value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder={t("friends.messagePlaceholder")} data-message-input aria-label={t("friends.messagePlaceholder")} />
              <Button type="submit" size="icon" data-send-message aria-label={t("common.send")} disabled={!text.trim()}>
                <Send className="rtl:-scale-x-100" />
              </Button>
            </form>
            {!current.online && <p className="px-4 pb-2 text-xs text-muted-foreground">{t("friends.offlineNote")}</p>}
          </>
        )}
      </div>
    </div>
  );
}
