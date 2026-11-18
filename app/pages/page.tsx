"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useT } from "@/components/i18n";
import { PageShell } from "@/components/page-shell";
import { Input } from "@/components/ui/input";
import { api, formatTime, type Page } from "@/lib/client";

export default function PagesPage() {
  const t = useT();
  const [query, setQuery] = useState("");
  const [pages, setPages] = useState<Page[] | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      api<Page[]>(`/api/pages?q=${encodeURIComponent(query)}`).then(setPages).catch(() => setPages([]));
    }, 150);
    return () => clearTimeout(timer);
  }, [query]);
  return (
    <PageShell
      wide
      title={t("nav.pages")}
      note={t("pages.note")}
    >
      <Input placeholder={t("pages.search")} value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t("pages.search")} />
      {pages && !pages.length && <p className="text-sm text-muted-foreground">{query ? t("search.nothing") : t("pages.none")}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(pages || []).map((p) => (
          <Link key={p.id} href={`/pages/${p.id}`} data-page-card className="rounded-xl border bg-card p-4 hover:border-ring">
            <p className="truncate font-medium">{p.title}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              {p.type} · {t("pages.versions", { count: p.versions })} · {formatTime(p.updated_at)}
            </p>
          </Link>
        ))}
      </div>
    </PageShell>
  );
}
