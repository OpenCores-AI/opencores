"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pin, PinOff, SquarePen, Trash2 } from "lucide-react";
import { useApp } from "@/components/app-shell";
import { ChatRow } from "@/components/chat-row";
import { useT } from "@/components/i18n";
import { ErrorNote, PageShell } from "@/components/page-shell";
import { TextDialog } from "@/components/text-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api, type Collection, type Project } from "@/lib/client";

export default function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useT();
  const router = useRouter();
  const { chats, refresh } = useApp();
  const [project, setProject] = useState<Project | null>(null);
  const [prompt, setPrompt] = useState("");
  const [collections, setCollections] = useState<Collection[]>([]);
  const [renaming, setRenaming] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Project>(`/api/projects/${id}`)
      .then((p) => {
        setProject(p);
        setPrompt(p.system_prompt);
      })
      .catch((err) => setError(err.message));
    api<{ collections: Collection[] }>("/api/knowledge").then((k) => setCollections(k.collections)).catch(() => {});
  }, [id]);

  const patch = async (body: Record<string, unknown>) => {
    try {
      setProject(await api<Project>(`/api/projects/${id}`, { method: "PATCH", body }));
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
    }
  };
  const remove = async () => {
    if (!project || !window.confirm(t("projects.confirmDelete", { name: project.name }))) return;
    await api(`/api/projects/${id}`, { method: "DELETE" });
    await refresh();
    router.push("/projects");
  };

  if (!project) return <PageShell title={t("projects.project")}>{error ? <ErrorNote text={error} /> : <p className="text-sm text-muted-foreground">{t("common.loading")}</p>}</PageShell>;
  const own = chats.filter((c) => c.project_id === id);
  const linked = project.collectionIds || [];

  return (
    <PageShell
      title={project.name}
      note={
        <Link href="/projects" className="hover:text-foreground">
          {t("projects.all")}
        </Link>
      }
      actions={
        <>
          <Button onClick={() => router.push(`/?project=${id}`)}>
            <SquarePen /> {t("projects.newChatIn")}
          </Button>
          <Button variant="outline" onClick={() => patch({ pinned: !project.pinned })}>
            {project.pinned ? <PinOff /> : <Pin />} {project.pinned ? t("row.unpin") : t("row.pin")}
          </Button>
          <Button variant="outline" onClick={() => setRenaming(true)}>
            {t("common.rename")}
          </Button>
          <Button variant="ghost" size="icon" aria-label={t("projects.delete")} title={t("projects.delete")} onClick={remove}>
            <Trash2 />
          </Button>
        </>
      }
    >
      <ErrorNote text={error} />
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">{t("projects.instructions")}</h2>
        <p className="text-sm text-muted-foreground">{t("projects.instructionsNote")}</p>
        <Textarea rows={5} value={prompt} onChange={(e) => setPrompt(e.target.value)} aria-label={t("projects.instructions")} />
        <Button className="self-start" disabled={prompt === project.system_prompt} onClick={() => patch({ systemPrompt: prompt })}>
          {t("projects.saveInstructions")}
        </Button>
      </section>

      {collections.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">{t("chat.knowledge")}</h2>
          <p className="text-sm text-muted-foreground">{t("projects.knowledgeNote")}</p>
          {collections.map((c) => (
            <label key={c.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={!!c.global || linked.includes(c.id)}
                disabled={!!c.global}
                onChange={(e) => patch({ collectionIds: e.target.checked ? [...linked, c.id] : linked.filter((x) => x !== c.id) })}
              />
              {c.name}
              {c.global ? <span className="text-muted-foreground">{t("projects.onEverywhere")}</span> : null}
            </label>
          ))}
        </section>
      )}

      <section className="flex flex-col gap-1">
        <h2 className="mb-1 text-sm font-semibold">{t("nav.chats")}</h2>
        {own.length ? own.map((c) => <ChatRow key={c.id} chat={c} />) : <p className="text-sm text-muted-foreground">{t("projects.noChats")}</p>}
      </section>

      {renaming && (
        <TextDialog spec={{ title: t("projects.rename"), initial: project.name, onSubmit: (name) => patch({ name }) }} onClose={() => setRenaming(false)} />
      )}
    </PageShell>
  );
}
