"use client";

import { useState } from "react";
import { useApp } from "@/components/app-shell";
import { ChatRow } from "@/components/chat-row";
import { useT } from "@/components/i18n";
import { PageShell } from "@/components/page-shell";
import { Input } from "@/components/ui/input";
import { formatTime } from "@/lib/client";

export default function ChatsPage() {
  const t = useT();
  const { chats, projects, loaded } = useApp();
  const [filter, setFilter] = useState("");
  const list = chats.filter((c) => !c.task_id && c.title.toLowerCase().includes(filter.trim().toLowerCase()));
  return (
    <PageShell title={t("nav.chats")} note={t("chats.note")}>
      <Input placeholder={t("chats.filter")} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={t("chats.filter")} />
      <div className="flex flex-col gap-0.5">
        {loaded && !list.length && <p className="text-sm text-muted-foreground">{t("chats.none")}</p>}
        {list.map((c) => (
          <ChatRow
            key={c.id}
            chat={c}
            detail={
              <span className="ms-auto shrink-0 ps-3 text-xs text-muted-foreground">
                {projects.find((p) => p.id === c.project_id)?.name ? `${projects.find((p) => p.id === c.project_id)!.name} · ` : ""}
                {formatTime(c.updated_at)}
              </span>
            }
          />
        ))}
      </div>
    </PageShell>
  );
}
