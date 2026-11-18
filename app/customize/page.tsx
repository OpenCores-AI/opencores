"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronRight, Download, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { SourceNotice, type SourceNoticeInfo } from "@/components/disclaimer";
import { useT } from "@/components/i18n";
import { Markdown } from "@/components/markdown";
import { ErrorNote, PageShell } from "@/components/page-shell";
import { TextDialog, type TextDialogSpec } from "@/components/text-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { api, type Chat, type Collection, type MemoryNote, type Skill } from "@/lib/client";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "Skills", label: "chat.skills" },
  { id: "Memory", label: "customize.memory" },
  { id: "Knowledge", label: "chat.knowledge" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default function CustomizePage() {
  const t = useT();
  const [tab, setTab] = useState<Tab>("Skills");
  const [error, setError] = useState("");
  const run = useCallback(async (fn: () => Promise<unknown>) => {
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
    }
  }, [t]);
  return (
    <PageShell title={t("nav.customize")} note={t("customize.note")}>
      <div className="flex gap-1 border-b text-sm" role="tablist">
        {TABS.map((x) => (
          <button
            key={x.id}
            role="tab"
            data-tab={x.id}
            aria-selected={tab === x.id}
            onClick={() => setTab(x.id)}
            className={cn("-mb-px border-b-2 px-3 py-2", tab === x.id ? "border-foreground font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}
          >
            {t(x.label)}
          </button>
        ))}
      </div>
      <ErrorNote text={error} />
      {tab === "Skills" && <SkillsTab run={run} />}
      {tab === "Memory" && <MemoryTab run={run} />}
      {tab === "Knowledge" && <KnowledgeTab run={run} />}
    </PageShell>
  );
}

type Run = (fn: () => Promise<unknown>) => Promise<void>;

// ---- Skills -----------------------------------------------------------------
function SkillsTab({ run }: { run: Run }) {
  const t = useT();
  const router = useRouter();
  const [skills, setSkills] = useState<Skill[] | null>(null);
  const [editing, setEditing] = useState<Skill | "new" | null>(null);
  const upload = useRef<HTMLInputElement>(null);
  const load = useCallback(async () => setSkills(await api<Skill[]>("/api/skills")), []);
  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const importFile = (file: File) =>
    run(async () => {
      await api("/api/skills/import", { method: "POST", body: { markdown: await file.text() } });
      await load();
    });
  const createWithCore = () =>
    run(async () => {
      const chat = await api<Chat>("/api/chats", { method: "POST", body: { skillBuilder: true } });
      router.push(`/chat/${chat.id}`);
    });

  return (
    <section className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        {t("skills.intro")}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button data-write-skill onClick={() => setEditing("new")}>
          <Plus /> {t("skills.write")}
        </Button>
        <Button variant="outline" onClick={() => upload.current?.click()}>
          <Upload /> {t("skills.uploadMd")}
        </Button>
        <Button variant="outline" data-create-with-core onClick={createWithCore}>
          {t("skills.createWithCore")}
        </Button>
        <input
          ref={upload}
          type="file"
          accept=".md,.markdown,text/markdown,text/plain"
          className="hidden"
          data-skill-upload aria-label={t("skills.uploadAria")}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) importFile(file);
            e.target.value = "";
          }}
        />
      </div>
      {skills && !skills.length && <p className="text-sm text-muted-foreground">{t("skills.none")}</p>}
      {(skills || []).map((s) => (
        <div key={s.id} data-skill={s.name} className="flex items-start gap-3 rounded-xl border p-4">
          <Switch
            checked={!!s.enabled}
            aria-label={t(s.enabled ? "skills.disable" : "skills.enable", { name: s.name })}
            className="mt-0.5"
            onCheckedChange={(enabled) => run(async () => (await api(`/api/skills/${s.id}`, { method: "PATCH", body: { enabled } }), load()))}
          />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-medium">{s.name}</p>
            <p className="mt-0.5 text-muted-foreground">{s.description}</p>
            {s.files.length > 0 && <p className="mt-1 text-xs text-muted-foreground">{t("skills.files", { list: s.files.map((f) => f.name).join(", ") })}</p>}
            {s.pack && <p className="mt-1 text-xs text-muted-foreground" data-skill-pack>{t("skills.fromPack", { name: s.pack })}</p>}
          </div>
          <div className="flex shrink-0 gap-1">
            <Button variant="ghost" size="icon-sm" aria-label={t("common.edit")} title={t("common.edit")} onClick={() => setEditing(s)}>
              <Pencil />
            </Button>
            <a href={`/api/skills/${s.id}/export`} download aria-label={t("skills.export")} title={t("skills.export")} className="inline-flex size-7 items-center justify-center rounded-lg hover:bg-muted">
              <Download className="size-4" />
            </a>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("common.delete")}
              title={t("common.delete")}
              onClick={() => window.confirm(t("skills.confirmDelete", { name: s.name })) && run(async () => (await api(`/api/skills/${s.id}`, { method: "DELETE" }), load()))}
            >
              <Trash2 />
            </Button>
          </div>
        </div>
      ))}
      {editing && <SkillDialog skill={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={load} />}
    </section>
  );
}

function SkillDialog({ skill, onClose, onSaved }: { skill: Skill | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const t = useT();
  const [name, setName] = useState(skill?.name || "");
  const [description, setDescription] = useState(skill?.description || "");
  const [body, setBody] = useState(skill?.body || "");
  const [files, setFiles] = useState(skill?.files || []);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = { name, description, body, files };
      if (skill) await api(`/api/skills/${skill.id}`, { method: "PATCH", body: payload });
      else await api("/api/skills", { method: "POST", body: payload });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("skills.saveError"));
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={submit} className="grid gap-3">
          <DialogHeader>
            <DialogTitle>{skill ? t("skills.editTitle") : t("skills.write")}</DialogTitle>
            <DialogDescription>{t("skills.dialogNote")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="skill-name">{t("common.name")}</Label>
            <Input id="skill-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="skill-description">{t("skills.when")}</Label>
            <Input id="skill-description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t("skills.whenPlaceholder")} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="skill-body">{t("skills.instructions")}</Label>
            <Textarea id="skill-body" rows={9} className="max-h-72 font-mono text-xs" value={body} onChange={(e) => setBody(e.target.value)} />
          </div>
          <div className="grid gap-1.5 text-sm">
            <Label htmlFor="skill-files">{t("skills.attached")}</Label>
            {files.map((f, i) => (
              <p key={i} className="flex items-center gap-2 text-xs text-muted-foreground">
                {f.name} ({t("skills.chars", { count: f.content.length })})
                <button type="button" className="underline" onClick={() => setFiles(files.filter((_, j) => j !== i))}>
                  {t("common.remove")}
                </button>
              </p>
            ))}
            <input
              id="skill-files"
              type="file"
              multiple
              accept=".md,.txt,.csv,.json,text/*"
              className="text-xs"
              onChange={async (e) => {
                const added = await Promise.all([...(e.target.files || [])].map(async (f) => ({ name: f.name, content: await f.text() })));
                setFiles((old) => [...old, ...added]);
                e.target.value = "";
              }}
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" data-save-skill disabled={busy || !name.trim() || !description.trim() || !body.trim()}>
              {t("skills.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---- Memory -----------------------------------------------------------------
function MemoryTab({ run }: { run: Run }) {
  const t = useT();
  const [data, setData] = useState<{ notes: MemoryNote[]; dropped: string[]; budgetChars: number } | null>(null);
  const [text, setText] = useState("");
  const [dialog, setDialog] = useState<TextDialogSpec | null>(null);
  const load = useCallback(async () => setData(await api("/api/memory")), []);
  useEffect(() => {
    load().catch(() => {});
  }, [load]);
  const add = () =>
    run(async () => {
      await api("/api/memory", { method: "POST", body: { text } });
      setText("");
      await load();
    });
  const used = (data?.notes || []).filter((n) => n.enabled).reduce((sum, n) => sum + n.text.length + 3, 0);

  return (
    <section className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        {t("memory.intro")}
      </p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) add();
        }}
      >
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("memory.placeholder")} data-memory-input aria-label={t("memory.newAria")} maxLength={1000} />
        <Button type="submit" data-memory-add disabled={!text.trim()}>
          {t("common.add")}
        </Button>
      </form>
      {data && (
        <p className="text-xs text-muted-foreground">
          {t("memory.used", { used, total: data.budgetChars })}
        </p>
      )}
      {data && data.dropped.length > 0 && (
        <p className="rounded-lg border border-amber-600/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300" data-memory-warning>
          {t("memory.warning", { count: data.dropped.length })}
        </p>
      )}
      {data && !data.notes.length && <p className="text-sm text-muted-foreground">{t("memory.none")}</p>}
      {(data?.notes || []).map((n) => (
        <div key={n.id} data-memory className="flex items-start gap-3 rounded-xl border p-3">
          <Switch
            checked={!!n.enabled}
            aria-label={n.enabled ? t("memory.switchOff") : t("memory.switchOn")}
            className="mt-0.5"
            onCheckedChange={(enabled) => run(async () => (await api(`/api/memory/${n.id}`, { method: "PATCH", body: { enabled } }), load()))}
          />
          <p className={cn("min-w-0 flex-1 text-sm", !n.enabled && "text-muted-foreground")}>
            {n.text}
            {data!.dropped.includes(n.id) && <span className="ms-2 text-xs text-amber-700 dark:text-amber-400">{t("memory.leftOut")}</span>}
          </p>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("common.edit")}
            title={t("common.edit")}
            onClick={() =>
              setDialog({
                title: t("memory.editTitle"),
                initial: n.text,
                multiline: true,
                onSubmit: async (value) => {
                  await api(`/api/memory/${n.id}`, { method: "PATCH", body: { text: value } });
                  await load();
                },
              })
            }
          >
            <Pencil />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={t("common.delete")} title={t("common.delete")} onClick={() => run(async () => (await api(`/api/memory/${n.id}`, { method: "DELETE" }), load()))}>
            <Trash2 />
          </Button>
        </div>
      ))}
      {dialog && <TextDialog spec={dialog} onClose={() => setDialog(null)} />}
    </section>
  );
}

// ---- Knowledge --------------------------------------------------------------
type Pack = { id: string; name: string; version: string; description?: string; license?: string; notice?: SourceNoticeInfo };
type Doc = { id: string; title: string; chars: number };

function KnowledgeTab({ run }: { run: Run }) {
  const t = useT();
  const [editing, setEditing] = useState<string | null>(null);
  const [data, setData] = useState<{ collections: Collection[]; packs: Pack[] } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [dialog, setDialog] = useState<TextDialogSpec | null>(null);
  const [pasting, setPasting] = useState<string | null>(null);
  const zip = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => setData(await api("/api/knowledge")), []);
  const loadDocs = useCallback(async (id: string) => setDocs((await api<{ documents: Doc[] }>(`/api/knowledge/${id}`)).documents), []);
  useEffect(() => {
    load().catch(() => {});
  }, [load]);
  const toggle = (id: string) => {
    setDocs([]);
    setOpen(open === id ? null : id);
    if (open !== id) loadDocs(id).catch(() => {});
  };
  const after = async (id?: string) => {
    await load();
    if (id) await loadDocs(id);
  };
  const addFiles = (id: string, files: FileList) =>
    run(async () => {
      for (const file of files) {
        const format = /\.html?$/i.test(file.name) ? "html" : /\.txt$/i.test(file.name) ? "txt" : "md";
        await api(`/api/knowledge/${id}/documents`, { method: "POST", body: { title: file.name.replace(/\.[^.]+$/, ""), content: await file.text(), format } });
      }
      await after(id);
    });

  return (
    <section className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        {t("knowledge.intro")}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() =>
            setDialog({
              title: t("knowledge.newCollection"),
              submitLabel: t("common.create"),
              onSubmit: async (name) => {
                await api("/api/knowledge", { method: "POST", body: { name } });
                await load();
              },
            })
          }
        >
          <Plus /> {t("knowledge.newCollection")}
        </Button>
        <Button variant="outline" onClick={() => zip.current?.click()}>
          <Upload /> {t("knowledge.installZip")}
        </Button>
        <input
          ref={zip}
          type="file"
          accept=".zip,application/zip"
          className="hidden"
          data-pack-upload aria-label={t("knowledge.installAria")}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) run(async () => (await api("/api/knowledge/packs", { method: "POST", raw: file, type: "application/zip" }), load()));
            e.target.value = "";
          }}
        />
      </div>

      {data && !data.collections.length && <p className="text-sm text-muted-foreground">{t("knowledge.none")}</p>}
      {(data?.collections || []).map((c) => (
        <div key={c.id} data-collection={c.name} className="rounded-xl border">
          <div className="flex flex-wrap items-center gap-3 p-4">
            <button className="flex min-w-0 flex-1 basis-48 items-center gap-2 text-left text-sm" onClick={() => toggle(c.id)} aria-expanded={open === c.id}>
              {open === c.id ? <ChevronDown className="size-4 shrink-0" /> : <ChevronRight className="size-4 shrink-0" />}
              <span className="min-w-0">
                <span className="font-medium">{c.name}</span>
                {c.pack && <span className="ms-2 rounded-full border px-1.5 text-xs text-muted-foreground">{t("knowledge.packBadge", { version: c.pack.version })}</span>}
                <span className="block text-xs text-muted-foreground">
                  {t("knowledge.docCount", { count: c.documents })}, {t("knowledge.chunkCount", { count: c.chunks })}
                  {c.pack?.license ? ` · ${c.pack.license}` : ""}
                </span>
              </span>
            </button>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Switch
                checked={!!c.global}
                aria-label={t("knowledge.useEverywhereAria", { name: c.name })}
                onCheckedChange={(global) => run(async () => (await api(`/api/knowledge/${c.id}`, { method: "PATCH", body: { global } }), load()))}
              />
              {t("knowledge.useEverywhere")}
            </label>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("knowledge.deleteCollection")}
              title={t("knowledge.deleteCollection")}
              onClick={() => window.confirm(t("knowledge.confirmDelete", { name: c.name })) && run(async () => (await api(`/api/knowledge/${c.id}`, { method: "DELETE" }), load()))}
            >
              <Trash2 />
            </Button>
          </div>
          <SourceNotice notice={c.notice} className="-mt-2 px-4 pb-3" />
          {open === c.id && (
            <div className="flex flex-col gap-2 border-t p-4 text-sm">
              {c.description && <p className="text-muted-foreground">{c.description}</p>}
              {!docs.length && <p className="text-muted-foreground">{t("knowledge.noDocs")}</p>}
              {docs.map((d) => (
                <div key={d.id} className="flex items-center gap-2">
                  <button className="min-w-0 flex-1 truncate text-start hover:underline" data-doc={d.title} onClick={() => setEditing(d.id)}>
                    {d.title}
                  </button>
                  <span className="text-xs text-muted-foreground">{t("skills.chars", { count: d.chars })}</span>
                  {!c.readonly && (
                    <Button variant="ghost" size="icon-xs" aria-label={t("knowledge.deleteDocument")} title={t("knowledge.deleteDocument")} onClick={() => run(async () => (await api(`/api/knowledge/documents/${d.id}`, { method: "DELETE" }), after(c.id)))}>
                      <Trash2 />
                    </Button>
                  )}
                </div>
              ))}
              {!c.readonly && (
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <label className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[0.8rem] font-medium hover:bg-muted">
                    <Upload className="size-3.5" /> {t("knowledge.uploadFiles")}
                    <input
                      type="file"
                      multiple
                      accept=".md,.markdown,.txt,.html,.htm,text/*"
                      className="hidden"
                      data-doc-upload
                      onChange={(e) => {
                        if (e.target.files?.length) addFiles(c.id, e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <Button variant="outline" size="sm" onClick={() => setPasting(c.id)}>
                    {t("knowledge.pasteText")}
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      ))}

      {data && data.packs.length > 0 && (
        <div className="mt-2 flex flex-col gap-2">
          <h2 className="text-sm font-semibold">{t("knowledge.packs")}</h2>
          {data.packs.map((p) => (
            <div key={p.id} data-pack={p.id} className="flex items-center gap-3 rounded-xl border p-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {p.name} <span className="text-xs font-normal text-muted-foreground">{p.version}</span>
                </p>
                <p className="text-muted-foreground">{p.description}</p>
                <SourceNotice notice={p.notice} className="mt-1" />
              </div>
              <Button variant="outline" size="sm" onClick={() => run(async () => (await api("/api/knowledge/packs", { method: "POST", body: { builtin: p.id } }), load()))}>
                {data.collections.some((c) => c.pack?.name === p.name) ? t("common.reinstall") : t("common.install")}
              </Button>
            </div>
          ))}
        </div>
      )}

      {dialog && <TextDialog spec={dialog} onClose={() => setDialog(null)} />}
      {editing && <DocDialog id={editing} onClose={() => setEditing(null)} onSaved={() => after(open || undefined)} />}
      {pasting && <PasteDialog collectionId={pasting} onClose={() => setPasting(null)} onSaved={() => after(pasting)} />}
    </section>
  );
}

function PasteDialog({ collectionId, onClose, onSaved }: { collectionId: string; onClose: () => void; onSaved: () => Promise<void> }) {
  const t = useT();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [error, setError] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api(`/api/knowledge/${collectionId}/documents`, { method: "POST", body: { title, content, format: "md" } });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={submit} className="grid gap-3">
          <DialogHeader>
            <DialogTitle>{t("knowledge.pasteText")}</DialogTitle>
          </DialogHeader>
          <Input placeholder={t("knowledge.title")} aria-label={t("knowledge.docTitle")} value={title} onChange={(e) => setTitle(e.target.value)} />
          <Textarea rows={10} className="max-h-72" placeholder={t("knowledge.docText")} aria-label={t("knowledge.docText")} value={content} onChange={(e) => setContent(e.target.value)} />
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={!content.trim()}>
              {t("knowledge.addDocument")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A document's text: shown rendered, editable unless it belongs to an installed pack. */
function DocDialog({ id, onClose, onSaved }: { id: string; onClose: () => void; onSaved: () => Promise<void> }) {
  const t = useT();
  const [doc, setDoc] = useState<{ title: string; content: string; collection_id: string; notice?: SourceNoticeInfo } | null>(null);
  const [content, setContent] = useState("");
  const [edit, setEdit] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ title: string; content: string; collection_id: string; notice?: SourceNoticeInfo }>(`/api/knowledge/documents/${id}`)
      .then((d) => {
        setDoc(d);
        setContent(d.content);
      })
      .catch((err) => setError(err.message));
  }, [id]);
  const save = async () => {
    try {
      await api(`/api/knowledge/documents/${id}`, { method: "PATCH", body: { content } });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
    }
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl" data-doc-dialog>
        <DialogHeader>
          <DialogTitle>{doc?.title || t("common.loading")}</DialogTitle>
        </DialogHeader>
        <SourceNotice notice={doc?.notice} />
        {edit ? (
          <Textarea rows={16} className="max-h-[60vh] font-mono text-xs" value={content} onChange={(e) => setContent(e.target.value)} aria-label={t("knowledge.docText")} />
        ) : (
          <div className="max-h-[60vh] overflow-y-auto text-sm">{doc && <Markdown text={doc.content} />}</div>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          {edit ? (
            <Button onClick={save} data-doc-save disabled={!content.trim()}>
              {t("common.save")}
            </Button>
          ) : (
            <Button variant="outline" data-doc-edit onClick={() => setEdit(true)}>
              {t("knowledge.editDoc")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

