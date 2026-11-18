"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Ellipsis } from "lucide-react";
import { useApp } from "@/components/app-shell";
import { useT } from "@/components/i18n";
import { TextDialog } from "@/components/text-dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent,
  DropdownMenuSubTrigger, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api, type Chat } from "@/lib/client";
import { cn } from "@/lib/utils";

/** One chat in a list, with its menu: rename, pin, move to a project, delete. */
export function ChatRow({ chat, detail, onChanged }: { chat: Chat; detail?: React.ReactNode; onChanged?: () => void }) {
  const t = useT();
  const { projects, refresh } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const [renaming, setRenaming] = useState(false);
  const active = pathname === `/chat/${chat.id}`;
  const isTask = !!chat.task_id;

  const patch = async (body: Record<string, unknown>) => {
    await api(`/api/chats/${chat.id}`, { method: "PATCH", body });
    await refresh();
    onChanged?.();
  };
  const remove = async () => {
    if (!window.confirm(t(isTask ? "row.confirmDeleteTask" : "row.confirmDelete", { title: chat.title }))) return;
    await api(`/api/chats/${chat.id}`, { method: "DELETE" });
    if (active) router.push("/");
    await refresh();
    onChanged?.();
  };

  return (
    <div data-chat-row={chat.title} className={cn("group/row flex items-center rounded-md text-sm hover:bg-sidebar-accent", active && "bg-sidebar-accent")}>
      <Link href={`/chat/${chat.id}`} className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5">
        {chat.unread ? <span className="size-1.5 shrink-0 rounded-full bg-sky-500" data-unread aria-label={t("common.unread")} /> : null}
        <span className={cn("truncate", chat.unread && "font-medium")}>{chat.title}</span>
        {detail}
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <button
              data-row-menu
              aria-label={t("row.options", { title: chat.title })}
              className="me-1 rounded p-1 text-muted-foreground opacity-0 hover:text-foreground group-hover/row:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 max-md:opacity-100"
            />
          }
        >
          <Ellipsis className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-44">
          <DropdownMenuItem data-menu="rename" onClick={() => setRenaming(true)}>
            {t("common.rename")}
          </DropdownMenuItem>
          <DropdownMenuItem data-menu="pin" onClick={() => patch({ pinned: !chat.pinned })}>
            {chat.pinned ? t("row.unpin") : t("row.pin")}
          </DropdownMenuItem>
          {!isTask && (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger data-menu="move">{t("row.moveTo")}</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-44">
                {chat.project_id && <DropdownMenuItem onClick={() => patch({ projectId: null })}>{t("row.noProject")}</DropdownMenuItem>}
                {projects
                  .filter((p) => p.id !== chat.project_id)
                  .map((p) => (
                    <DropdownMenuItem key={p.id} data-move-to={p.name} onClick={() => patch({ projectId: p.id })}>
                      <span className="truncate">{p.name}</span>
                    </DropdownMenuItem>
                  ))}
                {!chat.project_id && !projects.length && <DropdownMenuItem disabled>{t("row.noProjects")}</DropdownMenuItem>}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" data-menu="delete" onClick={remove}>
            {t("common.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {renaming && (
        <TextDialog
          spec={{
            title: t(isTask ? "row.renameTask" : "row.renameChat"),
            initial: chat.title,
            onSubmit: async (title) => {
              if (isTask) await api(`/api/tasks/${chat.task_id}`, { method: "PATCH", body: { title } });
              else await api(`/api/chats/${chat.id}`, { method: "PATCH", body: { title } });
              await refresh();
              onChanged?.();
            },
          }}
          onClose={() => setRenaming(false)}
        />
      )}
    </div>
  );
}
