"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BatteryLow, Clock, FileText, Folder, GraduationCap, Lock, Map as MapIcon, Monitor, Moon, PanelLeftClose, PanelLeftOpen, Search, Settings, SlidersHorizontal, SquarePen, Sun, Users, X,
} from "lucide-react";
import { useApp, type Theme } from "@/components/app-shell";
import { ChatRow } from "@/components/chat-row";
import { useT } from "@/components/i18n";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const RECENT = 12;
const NEXT_THEME: Record<Theme, Theme> = { light: "dark", dark: "system", system: "light" };

export function Sidebar(props: { collapsed: boolean; onCollapse: (collapsed: boolean) => void; drawer: boolean; onCloseDrawer: () => void }) {
  const t = useT();
  const { projects, chats, tasks, lockEnabled, theme, setTheme, friendUnread, power, setLowPower } = useApp();
  const pathname = usePathname();
  // On a narrow screen the sidebar is a drawer and is never shown as an icon rail.
  const rail = props.collapsed && !props.drawer;

  const taskChats = chats.filter((c) => c.task_id && tasks.some((x) => x.id === c.task_id && !x.archived));
  const taskUnread = taskChats.filter((c) => c.unread).length;
  const friendsUnread = Object.values(friendUnread).reduce((a, b) => a + b, 0);
  const pinnedProjects = projects.filter((p) => p.pinned);
  const pinnedChats = chats.filter((c) => c.pinned);
  const recent = chats.filter((c) => !c.task_id && !c.pinned);

  const lockNow = async () => {
    await fetch("/api/unlock", { method: "DELETE" });
    window.location.reload();
  };

  const item = (href: string, label: string, icon: React.ReactNode, badge?: number) => {
    const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
    return (
      <Link
        href={href}
        data-nav={href}
        title={rail ? label : undefined}
        aria-label={label}
        className={cn("relative flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-sidebar-accent", active && "bg-sidebar-accent", rail && "justify-center")}
      >
        {icon}
        {!rail && <span className="flex-1">{label}</span>}
        {badge ? rail ? <span className="absolute end-1 top-1 size-1.5 rounded-full bg-sky-500" /> : <Badge variant="secondary" data-badge>{badge}</Badge> : null}
      </Link>
    );
  };
  const button = (id: string, label: string, icon: React.ReactNode, onClick: () => void, pressed?: boolean) => (
    <button
      onClick={onClick}
      data-action={id}
      aria-pressed={pressed}
      title={rail ? label : undefined}
      aria-label={label}
      className={cn("flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-sidebar-accent", rail && "justify-center", pressed && "bg-amber-500/15")}
    >
      {icon}
      {!rail && <span>{label}</span>}
    </button>
  );
  const ThemeIcon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  const heading = (text: string, extra?: React.ReactNode) => (
    <div className="mt-4 flex items-center justify-between px-2 py-1 text-xs font-medium text-muted-foreground">
      {text}
      {extra}
    </div>
  );

  return (
    <>
      {props.drawer && <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={props.onCloseDrawer} aria-hidden />}
      <aside
        className={cn(
          "flex h-full shrink-0 flex-col border-e border-sidebar-border bg-sidebar text-sidebar-foreground",
          "max-md:fixed max-md:inset-y-0 max-md:start-0 max-md:z-40 max-md:w-72 max-md:transition-transform",
          props.drawer ? "max-md:translate-x-0" : "max-md:-translate-x-full max-md:rtl:translate-x-full",
          rail ? "md:w-14" : "md:w-64"
        )}
      >
        <div className={cn("flex items-center px-3 pt-3 pb-2", rail ? "justify-center" : "justify-between")}>
          {!rail && (
            <Link href="/" className="px-1 text-sm font-semibold tracking-tight">
              OpenCores
            </Link>
          )}
          <button
            data-action="collapse"
            aria-label={rail ? t("nav.expand") : t("nav.collapse")}
            title={rail ? t("nav.expand") : t("nav.collapse")}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-sidebar-accent hover:text-foreground max-md:hidden"
            onClick={() => props.onCollapse(!props.collapsed)}
          >
            {rail ? <PanelLeftOpen className="size-4 rtl:-scale-x-100" /> : <PanelLeftClose className="size-4 rtl:-scale-x-100" />}
          </button>
          <button aria-label={t("nav.closeMenu")} className="rounded-md p-1.5 text-muted-foreground hover:bg-sidebar-accent md:hidden" onClick={props.onCloseDrawer}>
            <X className="size-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 pb-2">
          {item("/", t("nav.newChat"), <SquarePen className="size-4" />)}
          {item("/search", t("nav.search"), <Search className="size-4" />)}
          {item("/projects", t("nav.projects"), <Folder className="size-4" />)}
          {item("/pages", t("nav.pages"), <FileText className="size-4" />)}
          {item("/tasks", t("nav.tasks"), <Clock className="size-4" />, taskUnread)}
          {!rail && taskChats.length > 0 && (
            <div className="ms-4 border-s border-sidebar-border ps-1">
              {taskChats.map((c) => (
                <ChatRow key={c.id} chat={c} />
              ))}
            </div>
          )}
          {item("/map", t("nav.map"), <MapIcon className="size-4" />)}
          {item("/friends", t("nav.friends"), <Users className="size-4" />, friendsUnread)}
          {item("/customize", t("nav.customize"), <SlidersHorizontal className="size-4" />)}
          {item("/learn", t("nav.learning"), <GraduationCap className="size-4" />)}

          {!rail && (pinnedProjects.length > 0 || pinnedChats.length > 0) && (
            <>
              {heading(t("nav.pinned"))}
              {pinnedProjects.map((p) => (
                <Link
                  key={p.id}
                  href={`/projects/${p.id}`}
                  data-pinned-project={p.name}
                  className={cn("flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-sidebar-accent", pathname === `/projects/${p.id}` && "bg-sidebar-accent")}
                >
                  <Folder className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate">{p.name}</span>
                </Link>
              ))}
              {pinnedChats.map((c) => (
                <ChatRow key={c.id} chat={c} />
              ))}
            </>
          )}

          {!rail && (
            <>
              {heading(
                t("nav.chats"),
                recent.length > 0 && (
                  <Link href="/chats" className="hover:text-foreground">
                    {t("nav.seeAll")}
                  </Link>
                )
              )}
              {recent.length ? recent.slice(0, RECENT).map((c) => <ChatRow key={c.id} chat={c} />) : <p className="px-2 py-1.5 text-xs text-muted-foreground">{t("nav.noChats")}</p>}
            </>
          )}
        </nav>

        <div className="border-t border-sidebar-border p-2">
          {item("/settings", t("nav.settings"), <Settings className="size-4" />)}
          {button("theme", t("nav.theme", { theme: t(`theme.${theme}`) }), <ThemeIcon className="size-4" />, () => setTheme(NEXT_THEME[theme]))}
          {button("lowpower", t("lowpower.title"), <BatteryLow className="size-4" />, () => setLowPower(!power.lowPower), power.lowPower)}
          {lockEnabled && button("lock", t("nav.lockNow"), <Lock className="size-4" />, lockNow)}
        </div>
      </aside>
    </>
  );
}
