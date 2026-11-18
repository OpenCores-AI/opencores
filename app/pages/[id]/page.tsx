"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Code, Copy, Download, Eye, Trash2 } from "lucide-react";
import { useT } from "@/components/i18n";
import { Mermaid } from "@/components/mermaid";
import { Markdown } from "@/components/markdown";
import { PageFrame } from "@/components/page-frame";
import { TextDialog } from "@/components/text-dialog";
import { Button } from "@/components/ui/button";
import { api, formatTime, type Page, type PageVersion } from "@/lib/client";

export default function PageViewer({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useT();
  const router = useRouter();
  const [page, setPage] = useState<Page | null>(null);
  const [versions, setVersions] = useState<PageVersion[]>([]);
  const [version, setVersion] = useState(0);
  const [showCode, setShowCode] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ page: Page; versions: PageVersion[] }>(`/api/pages/${id}`)
      .then((d) => {
        setPage(d.page);
        setVersions(d.versions);
        setVersion(d.versions[d.versions.length - 1].version);
      })
      .catch((err) => setError(err.message));
  }, [id]);

  if (!page) return <div className="p-8 text-sm text-muted-foreground">{error || t("common.loading")}</div>;
  const current = versions.find((v) => v.version === version) || versions[versions.length - 1];
  const remove = async () => {
    if (!window.confirm(t("pages.confirmDelete", { title: page.title }))) return;
    await api(`/api/pages/${id}`, { method: "DELETE" });
    router.push("/pages");
  };

  return (
    <div className="flex h-full flex-col">
      <header className="flex min-h-12 shrink-0 flex-wrap items-center gap-2 border-b px-4 py-1.5 text-sm">
        <button className="truncate font-medium hover:underline" onClick={() => setRenaming(true)} title={t("common.rename")}>
          {page.title}
        </button>
        <span className="text-xs text-muted-foreground">{page.type}</span>
        {page.chat_id && (
          <Link href={`/chat/${page.chat_id}`} className="text-xs text-muted-foreground underline">
            {t("pages.sourceChat")}
          </Link>
        )}
        <div className="flex-1" />
        <select
          aria-label={t("pages.versionLabel")}
          className="h-8 rounded-lg border bg-background px-2 text-xs"
          value={version}
          onChange={(e) => setVersion(Number(e.target.value))}
        >
          {versions.map((v) => (
            <option key={v.id} value={v.version}>
              {t("pages.version", { n: v.version, date: formatTime(v.created_at) })}
            </option>
          ))}
        </select>
        <Button variant="outline" size="sm" data-toggle-code onClick={() => setShowCode(!showCode)}>
          {showCode ? <Eye /> : <Code />} {showCode ? t("pages.view") : t("pages.code")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={async () => {
            await navigator.clipboard.writeText(current.content).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          <Copy /> {copied ? t("common.copied") : t("common.copy")}
        </Button>
        <a href={`/api/pages/${id}/download?version=${current.version}`} download className="inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-[0.8rem] font-medium hover:bg-muted">
          <Download className="size-3.5" /> {t("common.download")}
        </a>
        <Button variant="ghost" size="icon-sm" aria-label={t("pages.delete")} title={t("pages.delete")} onClick={remove}>
          <Trash2 />
        </Button>
      </header>
      <div className="min-h-0 flex-1">
        {showCode ? (
          <pre data-page-code className="h-full overflow-auto p-4 font-mono text-xs whitespace-pre-wrap">{current.content}</pre>
        ) : page.type === "mermaid" ? (
          <div className="h-full overflow-auto">
            <Mermaid code={current.content} />
          </div>
        ) : page.type === "markdown" ? (
          <div className="h-full overflow-y-auto">
            <div className="mx-auto max-w-3xl px-4 py-6 text-sm">
              <Markdown text={current.content} />
            </div>
          </div>
        ) : (
          <PageFrame key={current.id} type={page.type} content={current.content} title={page.title} />
        )}
      </div>
      {renaming && (
        <TextDialog
          spec={{
            title: t("pages.rename"),
            initial: page.title,
            onSubmit: async (title) => setPage(await api<Page>(`/api/pages/${id}`, { method: "PATCH", body: { title } })),
          }}
          onClose={() => setRenaming(false)}
        />
      )}
    </div>
  );
}
