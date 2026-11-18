"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { BatteryLow, Menu, X } from "lucide-react";
import { useT } from "@/components/i18n";
import { DisclaimerDialog } from "@/components/disclaimer";
import { LearnAsk } from "@/components/learn-ask";
import { ContributeAsk } from "@/components/contribute-ask";
import { Sidebar } from "@/components/sidebar";
import { UpdatePopup } from "@/components/update-popup";
import { api, store, type Chat, type Project, type TaskBrief } from "@/lib/client";

export type Theme = "light" | "dark" | "system";
export type HiveEvent = { type: string; data: Record<string, unknown> };
type Power = {
  lowPower: boolean;
  battery: { percent: number; onBattery: boolean } | null;
  /** Set while the learning engine has the model server stopped (training or testing a new version). */
  learning?: { since: number; reason: string } | null;
};
type AppState = { projects: Project[]; chats: Chat[]; tasks: TaskBrief[]; lockEnabled: boolean; learnAsked: boolean; loaded: boolean };
type AppContext = AppState & {
  refresh: () => Promise<void>;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  /** The theme in effect after resolving "system". */
  dark: boolean;
  power: Power;
  setLowPower: (on: boolean) => Promise<void>;
  /** Unread friend messages and requests, by peer id. */
  friendUnread: Record<string, number>;
  clearFriendUnread: (peer: string) => void;
  /**
   * Events from the hive daemon (message, buzz, friend-request, ...), plus "open" each time the
   * event stream (re)connects. Returns an unsubscribe function.
   */
  onHiveEvent: (fn: (e: HiveEvent) => void) => () => void;
  /**
   * Checks with the server that the current Terms of Use, Usage Policy and disclaimer are
   * accepted; if not, shows the acceptance dialog again. Resolves to true when they are.
   */
  checkTerms: () => Promise<boolean>;
};

const Ctx = createContext<AppContext | null>(null);

export function useApp(): AppContext {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useApp must be used inside AppShell");
  return ctx;
}

const prefersDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;
const HIVE_EVENTS = ["message", "message-status", "buzz", "friend-request", "friend-accepted", "friend-declined", "friend-removed", "friend-online", "friend-offline", "update-available", "peer-blocked"];

/** A short two-tone sound made with WebAudio: no audio file is shipped. */
function buzzSound() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const gain = ctx.createGain();
    gain.gain.value = 0.08;
    gain.connect(ctx.destination);
    [0, 0.18].forEach((at, i) => {
      const osc = ctx.createOscillator();
      osc.type = "square";
      osc.frequency.value = i ? 180 : 220;
      osc.connect(gain);
      osc.start(ctx.currentTime + at);
      osc.stop(ctx.currentTime + at + 0.14);
    });
    setTimeout(() => ctx.close().catch(() => {}), 800);
  } catch {}
}

export function AppShell({ children, disclaimerNeeded = false }: { children: React.ReactNode; disclaimerNeeded?: boolean }) {
  const t = useT();
  // First use, or a new disclaimer version: a dialog that cannot be closed until accepted.
  const [needDisclaimer, setNeedDisclaimer] = useState(disclaimerNeeded);
  const pathname = usePathname();
  const [state, setState] = useState<AppState>({ projects: [], chats: [], tasks: [], lockEnabled: false, learnAsked: true, loaded: false });
  const [theme, setThemeState] = useState<Theme>("system");
  const [dark, setDark] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [power, setPower] = useState<Power>({ lowPower: false, battery: null, learning: null });
  const [offline, setOffline] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [friendUnread, setFriendUnread] = useState<Record<string, number>>({});
  const [toast, setToast] = useState("");
  const [buzzing, setBuzzing] = useState(false);
  const listeners = useRef(new Set<(e: HiveEvent) => void>());
  const buzzTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const path = useRef(pathname);
  useEffect(() => {
    path.current = pathname;
  }, [pathname]);

  const refresh = useCallback(async () => {
    try {
      const data = await api<Omit<AppState, "loaded">>("/api/state");
      setState({ ...data, loaded: true });
    } catch {
      // Keep the last known state; the next refresh will try again.
    }
  }, []);
  const refreshPower = useCallback(async () => {
    try {
      setPower(await api<Power>("/api/power"));
      // The automatic local emergency lookup runs silently: nothing about emergencies is shown
      // outside Settings > Advanced: built-in content (and answers that ask about one).
    } catch {}
  }, []);

  // Task runs finish in the background: poll so their unread badge shows up. Less often in low power mode.
  const every = power.lowPower ? 120_000 : 20_000;
  useEffect(() => {
    refresh();
    refreshPower();
    const timer = setInterval(() => {
      refresh();
      refreshPower();
    }, every);
    return () => clearInterval(timer);
  }, [refresh, refreshPower, every]);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  // Theme: the inline script in the layout already applied it before paint; mirror it in state.
  const apply = useCallback((th: Theme) => {
    const isDark = th === "dark" || (th === "system" && prefersDark());
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.style.colorScheme = isDark ? "dark" : "light";
    setDark(isDark);
  }, []);
  useEffect(() => {
    const saved = (store.get("oc-theme") as Theme) || "system";
    setThemeState(saved);
    apply(saved);
    setCollapsed(store.get("oc-sidebar") === "collapsed");
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply((store.get("oc-theme") as Theme) || "system");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [apply]);
  const setTheme = useCallback(
    (th: Theme) => {
      store.set("oc-theme", th);
      setThemeState(th);
      apply(th);
    },
    [apply]
  );

  useEffect(() => setDrawer(false), [pathname]);

  // Events from the hive daemon, through the app's own route. Reconnects by itself. The stream
  // is opened once: it does not depend on the translator, so a re-render that gives a new `t`
  // does not close it (events sent while it reconnects would be lost).
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);
  useEffect(() => {
    const t = (...args: Parameters<typeof tRef.current>) => tRef.current(...args);
    const source = new EventSource("/api/hive/events");
    const notify = (e: HiveEvent) => {
      for (const fn of listeners.current) {
        // One listener's error must not stop the others or the shell's own handling (buzz, toasts).
        try {
          fn(e);
        } catch (err) {
          console.error(err);
        }
      }
    };
    const handle = (type: string) => (ev: MessageEvent) => {
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(ev.data);
      } catch {}
      notify({ type, data });
      const name = String(data.name || "") || t("friends.unnamed");
      const viewing = (peer: unknown) => path.current === "/friends" && document.body.dataset.friend === peer;
      if (type === "message" && !viewing(data.peer)) {
        setFriendUnread((u) => ({ ...u, [String(data.peer)]: (u[String(data.peer)] || 0) + 1 }));
        setToast(t("friends.newMessage", { name }));
      } else if (type === "friend-request") {
        setFriendUnread((u) => ({ ...u, [String(data.peerId)]: (u[String(data.peerId)] || 0) + 1 }));
        setToast(t("friends.request", { name }));
      } else if (type === "buzz") {
        setToast(t("friends.buzzed", { name }));
        // A new buzz restarts the shake: the timer of an earlier one must not end it early.
        clearTimeout(buzzTimer.current);
        setBuzzing(true);
        buzzTimer.current = setTimeout(() => setBuzzing(false), 1100);
        if (store.get("oc-mute-buzz") !== "1") buzzSound();
      }
    };
    for (const type of HIVE_EVENTS) source.addEventListener(type, handle(type));
    // Events sent while the stream was not connected (page load, a reconnect) are not replayed:
    // listeners get "open" on every (re)connection so they can reload what they show.
    source.onopen = () => {
      document.body.dataset.hiveStream = "open";
      notify({ type: "open", data: {} });
    };
    source.onerror = () => {
      document.body.dataset.hiveStream = "closed";
    };
    return () => {
      source.close();
      delete document.body.dataset.hiveStream;
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  const setLowPower = useCallback(async (on: boolean) => {
    try {
      setPower(await api<Power>("/api/power", { method: "POST", body: { lowPower: on } }));
    } catch {}
  }, []);
  const clearFriendUnread = useCallback((peer: string) => setFriendUnread((u) => (u[peer] ? { ...u, [peer]: 0 } : u)), []);
  const checkTerms = useCallback(async () => {
    try {
      const legal = await api<{ accepted: boolean }>("/api/legal");
      if (!legal.accepted) setNeedDisclaimer(true);
      return legal.accepted;
    } catch {
      return true; // the request itself will report the problem
    }
  }, []);
  const onHiveEvent = useCallback((fn: (e: HiveEvent) => void) => {
    listeners.current.add(fn);
    return () => void listeners.current.delete(fn);
  }, []);

  const lowBattery = power.battery && power.battery.onBattery && power.battery.percent < 30;
  const suggest = !power.lowPower && !dismissed && (offline || lowBattery);

  return (
    <Ctx.Provider value={{ ...state, refresh, theme, setTheme, dark, power, setLowPower, friendUnread, clearFriendUnread, onHiveEvent, checkTerms }}>
      <div className={`flex h-full ${buzzing ? "oc-buzzing" : ""}`} data-buzzing={buzzing || undefined}>
        <Sidebar
          collapsed={collapsed}
          onCollapse={(c) => {
            setCollapsed(c);
            store.set("oc-sidebar", c ? "collapsed" : "open");
          }}
          drawer={drawer}
          onCloseDrawer={() => setDrawer(false)}
        />
        <div className="flex h-full min-w-0 flex-1 flex-col">
          <div className="flex h-11 shrink-0 items-center gap-2 border-b px-2 md:hidden">
            <button aria-label={t("nav.openMenu")} data-open-menu className="rounded-md p-2 hover:bg-muted" onClick={() => setDrawer(true)}>
              <Menu className="size-4" />
            </button>
            <span className="text-sm font-semibold tracking-tight">OpenCores</span>
          </div>
          {power.lowPower && (
            <div data-lowpower-banner className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b bg-amber-500/15 px-4 py-1.5 text-xs">
              <BatteryLow className="size-4 shrink-0" />
              <span className="min-w-0 flex-1">
                {t("lowpower.banner")}
                {power.battery ? ` ${t("lowpower.battery", { percent: power.battery.percent })}` : ""}
              </span>
              <button className="underline" onClick={() => setLowPower(false)}>
                {t("lowpower.turnOff")}
              </button>
            </div>
          )}
          {suggest && (
            <div data-lowpower-suggest className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-1.5 text-xs text-muted-foreground">
              <span className="min-w-0 flex-1">{lowBattery ? t("lowpower.suggestBattery", { percent: power.battery!.percent }) : t("lowpower.suggestOffline")}</span>
              <button className="underline" onClick={() => setLowPower(true)}>
                {t("lowpower.turnOn")}
              </button>
              <button aria-label={t("common.hide")} onClick={() => setDismissed(true)}>
                <X className="size-3.5" />
              </button>
            </div>
          )}
          <main className="min-h-0 flex-1">{children}</main>
        </div>
        {/* Notices sit at the top centre, clear of the buttons in page headers. */}
        <div className="pointer-events-none fixed top-3 left-1/2 z-50 flex w-max max-w-[min(20rem,calc(100vw-2rem))] -translate-x-1/2 flex-col gap-2">
          {toast && (
            <div role="status" data-toast className="pointer-events-auto rounded-lg border bg-popover px-3 py-2 text-sm shadow-md">
              {toast}
            </div>
          )}
        </div>
        <UpdatePopup onHiveEvent={onHiveEvent} />
        {needDisclaimer && <DisclaimerDialog onAccepted={() => setNeedDisclaimer(false)} />}
        {!needDisclaimer && state.loaded && !state.learnAsked && <LearnAsk onAnswered={refresh} />}
        {!needDisclaimer && state.loaded && state.learnAsked && <ContributeAsk />}
      </div>
    </Ctx.Provider>
  );
}
