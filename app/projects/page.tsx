"use client";

import { useState } from "react";
import Link from "next/link";
import { Folder, Pin, PinOff, Plus } from "lucide-react";
import { useApp } from "@/components/app-shell";
import { useT } from "@/components/i18n";
import { PageShell } from "@/components/page-shell";
import { TextDialog } from "@/components/text-dialog";
import { Button } from "@/components/ui/button";
import { api, type Project } from "@/lib/client";

export default function ProjectsPage() {
  const t = useT();
  const { projects, chats, refresh, loaded } = useApp();
  const [creating, setCreating] = useState(false);
  const sorted = [...projects].sort((a, b) => b.pinned - a.pinned);
  const pin = async (p: Project) => {
    await api(`/api/projects/${p.id}`, { method: "PATCH", body: { pinned: !p.pinned } });
    await refresh();
  };
  return (
    <PageShell
      wide
      title={t("projects.title")}
      note={t("projects.note")}
      actions={
        <Button data-new-project onClick={() => setCreating(true)}>
          <Plus /> {t("projects.new")}
        </Button>
      }
    >
      {loaded && !projects.length && <p className="text-sm text-muted-foreground">{t("projects.none")}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {sorted.map((p) => {
          const count = chats.filter((c) => c.project_id === p.id).length;
          return (
            <div key={p.id} data-project={p.name} className="relative rounded-xl border bg-card p-4 hover:border-ring">
              <Link href={`/projects/${p.id}`} className="block after:absolute after:inset-0">
                <span className="flex items-center gap-2 font-medium">
                  <Folder className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{p.name}</span>
                </span>
                <span className="mt-2 line-clamp-2 block min-h-10 text-sm text-muted-foreground">{p.system_prompt || t("projects.noInstructions")}</span>
                <span className="mt-2 block text-xs text-muted-foreground">
                  {t("projects.chatCount", { count })}
                </span>
              </Link>
              <Button variant="ghost" size="icon-sm" className="absolute end-2 top-2 z-10" data-pin-project aria-label={t(p.pinned ? "projects.unpin" : "projects.pin", { name: p.name })} title={t(p.pinned ? "row.unpin" : "row.pin")} onClick={() => pin(p)}>
                {p.pinned ? <PinOff /> : <Pin />}
              </Button>
            </div>
          );
        })}
      </div>
      {creating && (
        <TextDialog
          spec={{
            title: t("projects.new"),
            submitLabel: t("common.create"),
            onSubmit: async (name) => {
              await api("/api/projects", { method: "POST", body: { name } });
              await refresh();
            },
          }}
          onClose={() => setCreating(false)}
        />
      )}
    </PageShell>
  );
}
