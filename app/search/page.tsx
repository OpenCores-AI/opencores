"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useT } from "@/components/i18n";
import { PageShell } from "@/components/page-shell";
import { Input } from "@/components/ui/input";
import { api, type Chat } from "@/lib/client";

type Hit = { chat: Chat; titleMatch: boolean; snippets: { messageId: string; role: string; snippet: string }[] };

/** The server marks matches with the control characters \u0002 and \u0003. */
function Highlight({ text }: { text: string }) {
  return (
    <>
      {text.split(/\u0002([^\u0003]*)\u0003/).map((part, i) => (i % 2 ? <mark key={i} className="hit">{part}</mark> : part))}
    </>
  );
}

export default function SearchPage() {
  const t = useT();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (!q) return setHits(null);
    let current = true;
    const timer = setTimeout(() => {
      api<Hit[]>(`/api/search?q=${encodeURIComponent(q)}`)
        .then((h) => current && setHits(h))
        .catch(() => current && setHits([]));
    }, 200);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <PageShell title={t("nav.search")} note={t("search.note")}>
      <Input autoFocus placeholder={t("search.placeholder")} value={query} onChange={(e) => setQuery(e.target.value)} data-search aria-label={t("search.placeholder")} />
      <div className="flex flex-col gap-2">
        {hits && !hits.length && <p className="text-sm text-muted-foreground">{t("search.nothing")}</p>}
        {(hits || []).map((h) => (
          <Link key={h.chat.id} href={`/chat/${h.chat.id}`} data-hit className="rounded-xl border p-3 hover:border-ring">
            <p className="text-sm font-medium">
              {h.chat.title}
              {h.chat.task_id ? <span className="ms-2 text-xs font-normal text-muted-foreground">{t("search.task")}</span> : null}
            </p>
            {h.snippets.map((s) => (
              <p key={s.messageId} className="mt-1 text-sm text-muted-foreground">
                <span className="text-xs">{s.role === "user" ? t("search.you") : t("search.core")}{" "}</span>
                <Highlight text={s.snippet} />
              </p>
            ))}
          </Link>
        ))}
      </div>
    </PageShell>
  );
}
