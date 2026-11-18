import fs from "node:fs";
import path from "node:path";
import { HttpError } from "./api";
import { loadConfig } from "./config";
import { db } from "./db";
import { emergencySearchText, emergencyTopics } from "./emergency-topics";
import { emergencyCountry } from "./geo";
import { packImagesDir } from "./paths";
import { newId } from "./store";
import { chunkText, ftsAll, ftsAny, overlap, readZip, skillFromMarkdown, terms } from "./text";
import { htmlToText } from "./tools/web";

// Pages, skills, memory notes and knowledge collections.

// ---- Pages ------------------------------------------------------------------
export type PageType = "html" | "markdown" | "svg" | "mermaid";
export type Page = { id: string; title: string; type: PageType; chat_id: string | null; created_at: number; updated_at: number; versions: number };
export type PageVersion = { id: string; version: number; content: string; created_at: number };

const PAGE_SELECT = "SELECT p.*, (SELECT COUNT(*) FROM page_versions v WHERE v.page_id = p.id) AS versions FROM pages p";
export function listPages(query = ""): Page[] {
  const q = query.trim();
  if (!q) return db().prepare(`${PAGE_SELECT} ORDER BY updated_at DESC`).all() as Page[];
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  return db()
    .prepare(
      `${PAGE_SELECT} WHERE p.title LIKE ? ESCAPE '\\' OR EXISTS (SELECT 1 FROM page_versions v WHERE v.page_id = p.id AND v.content LIKE ? ESCAPE '\\') ORDER BY updated_at DESC`
    )
    .all(like, like) as Page[];
}
export const getPage = (id: string) => db().prepare(`${PAGE_SELECT} WHERE p.id = ?`).get(id) as Page | undefined;
export const pageVersions = (id: string) =>
  db().prepare("SELECT id, version, content, created_at FROM page_versions WHERE page_id = ? ORDER BY version ASC").all(id) as PageVersion[];

export function pageTitle(type: PageType, content: string): string {
  if (type === "mermaid") return "Diagram";
  const m =
    type === "markdown"
      ? content.match(/^#\s+(.+)$/m)
      : content.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || content.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const title = m ? m[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim() : "";
  return title.slice(0, 120) || "Untitled page";
}

/** Saves content as a page. A later save of the same type from the same chat becomes a new version. */
export function savePage(input: { type: PageType; content: string; title?: string; chatId?: string | null }): Page {
  const now = Date.now();
  const existing = input.chatId
    ? (db().prepare("SELECT id FROM pages WHERE chat_id = ? AND type = ? ORDER BY updated_at DESC").get(input.chatId, input.type) as
        | { id: string }
        | undefined)
    : undefined;
  let id = existing?.id;
  db().transaction(() => {
    if (id) {
      const last = db().prepare("SELECT content, version FROM page_versions WHERE page_id = ? ORDER BY version DESC").get(id) as {
        content: string;
        version: number;
      };
      if (last.content !== input.content)
        db()
          .prepare("INSERT INTO page_versions (id, page_id, version, content, created_at) VALUES (?, ?, ?, ?, ?)")
          .run(newId(), id, last.version + 1, input.content, now);
      db().prepare("UPDATE pages SET updated_at = ? WHERE id = ?").run(now, id);
    } else {
      id = newId();
      db()
        .prepare("INSERT INTO pages (id, title, type, chat_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
        .run(id, input.title?.trim() || pageTitle(input.type, input.content), input.type, input.chatId ?? null, now, now);
      db()
        .prepare("INSERT INTO page_versions (id, page_id, version, content, created_at) VALUES (?, ?, 1, ?, ?)")
        .run(newId(), id, input.content, now);
    }
  })();
  return getPage(id!)!;
}
export const renamePage = (id: string, title: string) => db().prepare("UPDATE pages SET title = ? WHERE id = ?").run(title, id);
export const deletePage = (id: string) => db().prepare("DELETE FROM pages WHERE id = ?").run(id);

// ---- Skills -----------------------------------------------------------------
export type SkillFile = { name: string; content: string };
export type Skill = {
  id: string;
  name: string;
  description: string;
  body: string;
  enabled: number;
  created_at: number;
  /** Name of the knowledge pack this skill came with, if any. */
  pack: string | null;
  files: SkillFile[];
};
type SkillInput = { name: string; description: string; body: string; files?: SkillFile[]; enabled?: boolean; pack?: string };

/** Validates the `files` field of a skill request. */
export function filesFrom(value: unknown): SkillFile[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new HttpError(400, "files must be a list");
  return value.slice(0, 20).map((f) => {
    if (!f || typeof f.name !== "string" || typeof f.content !== "string") throw new HttpError(400, "Each file needs a name and text content");
    return { name: f.name.slice(0, 200), content: f.content.slice(0, 200_000) };
  });
}

const skillFiles = (id: string) => db().prepare("SELECT name, content FROM skill_files WHERE skill_id = ? ORDER BY name").all(id) as SkillFile[];
export const listSkills = () =>
  (db().prepare("SELECT * FROM skills ORDER BY name COLLATE NOCASE").all() as Omit<Skill, "files">[]).map((s) => ({ ...s, files: skillFiles(s.id) }));
export function getSkill(id: string): Skill | undefined {
  const s = db().prepare("SELECT * FROM skills WHERE id = ?").get(id) as Omit<Skill, "files"> | undefined;
  return s ? { ...s, files: skillFiles(id) } : undefined;
}
function indexSkill(id: string) {
  db().prepare("DELETE FROM skills_fts WHERE skill_id = ?").run(id);
  const s = getSkill(id);
  if (s) db().prepare("INSERT INTO skills_fts (name, description, skill_id) VALUES (?, ?, ?)").run(s.name, s.description, id);
}
function setFiles(id: string, files: SkillFile[]) {
  db().prepare("DELETE FROM skill_files WHERE skill_id = ?").run(id);
  for (const f of files.slice(0, 20))
    db().prepare("INSERT INTO skill_files (id, skill_id, name, content) VALUES (?, ?, ?, ?)").run(newId(), id, f.name, f.content);
}
export function createSkill(input: SkillInput): Skill {
  const id = newId();
  db().transaction(() => {
    db()
      .prepare("INSERT INTO skills (id, name, description, body, enabled, created_at, pack) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(id, input.name, input.description, input.body, input.enabled === false ? 0 : 1, Date.now(), input.pack ?? null);
    setFiles(id, input.files || []);
    indexSkill(id);
  })();
  return getSkill(id)!;
}
export function updateSkill(id: string, patch: Partial<SkillInput>) {
  db().transaction(() => {
    if (patch.name !== undefined) db().prepare("UPDATE skills SET name = ? WHERE id = ?").run(patch.name, id);
    if (patch.description !== undefined) db().prepare("UPDATE skills SET description = ? WHERE id = ?").run(patch.description, id);
    if (patch.body !== undefined) db().prepare("UPDATE skills SET body = ? WHERE id = ?").run(patch.body, id);
    if (patch.enabled !== undefined) db().prepare("UPDATE skills SET enabled = ? WHERE id = ?").run(patch.enabled ? 1 : 0, id);
    if (patch.files !== undefined) setFiles(id, patch.files);
    indexSkill(id);
  })();
  return getSkill(id);
}
export function deleteSkill(id: string) {
  db().prepare("DELETE FROM skills WHERE id = ?").run(id);
  db().prepare("DELETE FROM skills_fts WHERE skill_id = ?").run(id);
}

export const SKILL_BUDGET_CHARS = 10_000; // about 2,500 tokens
const MAX_AUTO_SKILLS = 2;

/**
 * Chooses the skills for one message: the ones the user picked, plus at most two enabled
 * skills that match the message. BM25 over name and description gives the order. The cut-off
 * is a word count rather than a BM25 score, because BM25 values mean little with a handful
 * of skills: a skill qualifies when two of the message's words occur in its name or
 * description, or one occurs in its name.
 */
export function selectSkills(message: string, pickedIds: string[]): { skill: Skill; auto: boolean; text: string }[] {
  const chosen: { skill: Skill; auto: boolean }[] = [];
  for (const id of pickedIds) {
    const s = getSkill(id);
    if (s && !chosen.some((c) => c.skill.id === id)) chosen.push({ skill: s, auto: false });
  }
  const words = terms(message);
  if (words.length) {
    const ranked = db()
      .prepare(
        `SELECT skill_id FROM skills_fts WHERE skills_fts MATCH ? AND skill_id IN (SELECT id FROM skills WHERE enabled = 1)
         ORDER BY bm25(skills_fts, 4.0, 1.0) LIMIT 8`
      )
      .all(ftsAny(words)) as { skill_id: string }[];
    let auto = 0;
    for (const row of ranked) {
      if (auto >= MAX_AUTO_SKILLS) break;
      if (chosen.some((c) => c.skill.id === row.skill_id)) continue;
      const s = getSkill(row.skill_id)!;
      if (overlap(words, s.name) >= 1 || overlap(words, `${s.name} ${s.description}`) >= 2) {
        chosen.push({ skill: s, auto: true });
        auto++;
      }
    }
  }
  // Fit everything into the budget: bodies first, attached files while room remains.
  let left = SKILL_BUDGET_CHARS;
  const out: { skill: Skill; auto: boolean; text: string }[] = [];
  for (const c of chosen) {
    if (left < 200) break;
    let text = c.skill.body.slice(0, left);
    left -= text.length;
    for (const f of c.skill.files) {
      if (left < 200) break;
      const part = `\n\nFile ${f.name}:\n${f.content}`.slice(0, left);
      text += part;
      left -= part.length;
    }
    out.push({ ...c, text });
  }
  return out;
}

// ---- Memory -----------------------------------------------------------------
export type MemoryNote = { id: string; text: string; enabled: number; created_at: number };
export const MEMORY_BUDGET_CHARS = 2000; // about 500 tokens

export const listMemory = () => db().prepare("SELECT * FROM memory ORDER BY created_at ASC, rowid ASC").all() as MemoryNote[];
export function addMemory(text: string): MemoryNote {
  const id = newId();
  db().prepare("INSERT INTO memory (id, text, enabled, created_at) VALUES (?, ?, 1, ?)").run(id, text, Date.now());
  return db().prepare("SELECT * FROM memory WHERE id = ?").get(id) as MemoryNote;
}
export function updateMemory(id: string, patch: { text?: string; enabled?: boolean }) {
  if (patch.text !== undefined) db().prepare("UPDATE memory SET text = ? WHERE id = ?").run(patch.text, id);
  if (patch.enabled !== undefined) db().prepare("UPDATE memory SET enabled = ? WHERE id = ?").run(patch.enabled ? 1 : 0, id);
}
export const deleteMemory = (id: string) => db().prepare("DELETE FROM memory WHERE id = ?").run(id);

/** The notes that fit the budget, newest kept first; `dropped` lists the ids left out. */
export function activeMemory(): { notes: MemoryNote[]; dropped: string[] } {
  const enabled = listMemory().filter((n) => n.enabled);
  const kept: MemoryNote[] = [];
  const dropped: string[] = [];
  let used = 0;
  let full = false;
  for (const note of [...enabled].reverse()) {
    // Once one note does not fit, every older note is left out too: the cut is by age.
    if (!full && used + note.text.length + 3 <= MEMORY_BUDGET_CHARS) {
      kept.unshift(note);
      used += note.text.length + 3;
    } else {
      full = true;
      dropped.push(note.id);
    }
  }
  return { notes: kept, dropped };
}

// ---- Knowledge --------------------------------------------------------------
export type PackInfo = {
  id?: string;
  name: string;
  version: string;
  description?: string;
  license?: string;
  sources?: unknown;
  exclude?: unknown;
  /** Optional, from pack.json: a short notice and a disclaimer, each a string or { "<lang>": string }. */
  notice?: unknown;
  disclaimer?: unknown;
};
export type Collection = {
  id: string;
  name: string;
  description: string;
  global: number;
  readonly: number;
  pack: PackInfo | null;
  created_at: number;
  documents: number;
  chunks: number;
};
export type KnowledgeDoc = { id: string; collection_id: string; title: string; chars: number; created_at: number };
/** An image from a pack: alt text is the caption; the markdown title ("...") is the credit. */
export type SourceImage = { src: string; alt: string; credit?: string };
export type Source = { chunkId: string; title: string; heading: string; collection: string; images?: SourceImage[] };

const COLLECTION_SELECT = `SELECT c.*, (SELECT COUNT(*) FROM documents d WHERE d.collection_id = c.id) AS documents,
  (SELECT COUNT(*) FROM chunks k WHERE k.collection_id = c.id) AS chunks FROM collections c`;
type CollectionRow = Omit<Collection, "pack"> & { pack: string | null };
const toCollection = (r: CollectionRow): Collection => ({ ...r, pack: r.pack ? JSON.parse(r.pack) : null });

export const listCollections = () => (db().prepare(`${COLLECTION_SELECT} ORDER BY name COLLATE NOCASE`).all() as CollectionRow[]).map(toCollection);

// ---- Built-in content (the emergency packs) ---------------------------------
// The emergency packs ship with the app and are installed at the first start. They are kept out
// of the interface: not in the Knowledge list, the pack offers, the chat and project pickers or
// any count. They are consulted only for messages about an emergency topic (see retrieve() and
// emergency-topics.ts), and then shown as the source like any other excerpt. Settings > Advanced
// > Built-in content lists them for someone who looks for them, with Remove and Install.
const HIDDEN_PACK = /^emergency(-|$)/;
/** True for a pack id (folder name) of built-in content. */
export const isHiddenPackId = (id: string | undefined) => HIDDEN_PACK.test(id || "");
// The automatic local emergency lookup's collection (LOCAL_COLLECTION in safety.ts, repeated here
// to avoid an import cycle) is kept out of the interface and gated the same way.
const LOCAL_INFO_COLLECTION = "Local emergency info";
/** True for an installed collection that is built-in content, or the local emergency lookup. */
export const isHiddenCollection = (c: Pick<Collection, "readonly" | "pack" | "name"> | undefined) =>
  !!c && ((!!c.readonly && isHiddenPackId(c.pack?.id)) || (!c.readonly && c.name === LOCAL_INFO_COLLECTION));
/** The collections the interface shows (everything except built-in content). */
export const visibleCollections = () => listCollections().filter((c) => !isHiddenCollection(c));
/** Installed built-in content. */
export const hiddenCollections = () => listCollections().filter(isHiddenCollection);
/** The skills the interface lists: not the ones that came with built-in content (they still apply in chats). */
export function visibleSkills() {
  const hidden = new Set(hiddenCollections().map((c) => c.pack?.name).filter(Boolean));
  return listSkills().filter((s) => !s.pack || !hidden.has(s.pack));
}
export function getCollection(id: string) {
  const r = db().prepare(`${COLLECTION_SELECT} WHERE c.id = ?`).get(id) as CollectionRow | undefined;
  return r ? toCollection(r) : undefined;
}
export function createCollection(name: string, description = "", opts: { readonly?: boolean; pack?: PackInfo; global?: boolean } = {}) {
  const id = newId();
  db()
    .prepare("INSERT INTO collections (id, name, description, global, readonly, pack, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(id, name, description, opts.global ? 1 : 0, opts.readonly ? 1 : 0, opts.pack ? JSON.stringify(opts.pack) : null, Date.now());
  return getCollection(id)!;
}
export function updateCollection(id: string, patch: { name?: string; description?: string; global?: boolean }) {
  if (patch.name !== undefined) db().prepare("UPDATE collections SET name = ? WHERE id = ?").run(patch.name, id);
  if (patch.description !== undefined) db().prepare("UPDATE collections SET description = ? WHERE id = ?").run(patch.description, id);
  if (patch.global !== undefined) db().prepare("UPDATE collections SET global = ? WHERE id = ?").run(patch.global ? 1 : 0, id);
  return getCollection(id);
}
/** Deletes a collection. If it is an installed pack, the skills that came with it go too. */
export function deleteCollection(id: string) {
  const pack = getCollection(id)?.pack?.name;
  db().transaction(() => {
    fs.rmSync(path.join(packImagesDir(), id), { recursive: true, force: true });
    if (pack) for (const s of db().prepare("SELECT id FROM skills WHERE pack = ?").all(pack) as { id: string }[]) deleteSkill(s.id);
    db().prepare("DELETE FROM documents WHERE collection_id = ?").run(id); // chunks cascade, the trigger clears the index
    db().prepare("DELETE FROM collections WHERE id = ?").run(id);
  })();
}
export const listDocuments = (collectionId: string) =>
  db().prepare("SELECT * FROM documents WHERE collection_id = ? ORDER BY title COLLATE NOCASE").all(collectionId) as KnowledgeDoc[];
export const getDocument = (id: string) => db().prepare("SELECT * FROM documents WHERE id = ?").get(id) as KnowledgeDoc | undefined;
export const deleteDocument = (id: string) => db().prepare("DELETE FROM documents WHERE id = ?").run(id);
export const documentContent = (id: string) => (db().prepare("SELECT content FROM documents WHERE id = ?").get(id) as { content: string | null } | undefined)?.content ?? "";
/** Replaces a document's text (and title): the old chunks go, the new text is indexed. */
export function replaceDocument(id: string, title: string, content: string): KnowledgeDoc | undefined {
  const doc = getDocument(id);
  if (!doc) return undefined;
  let next: KnowledgeDoc | undefined;
  db().transaction(() => {
    deleteDocument(id);
    next = addDocument(doc.collection_id, title, content);
  })();
  return next;
}
/** Markdown images in a chunk that point at pack images. */
export function chunkImages(text: string): SourceImage[] {
  return [...text.matchAll(/!\[([^\]]*)\]\((\/api\/knowledge\/images\/[\w-]+\/[\w.-]+)(?:\s+"([^"]*)")?\)/g)]
    .map((m) => ({ alt: m[1], src: m[2], ...(m[3] ? { credit: m[3] } : {}) }))
    .slice(0, 3);
}

/** Adds a document: converts HTML to text, chunks it and indexes the chunks. */
export function addDocument(collectionId: string, title: string, content: string, format: "md" | "txt" | "html" = "md"): KnowledgeDoc {
  let text = content;
  if (format === "html") {
    const parsed = htmlToText(content);
    text = parsed.text;
    if (!title.trim()) title = parsed.title;
  }
  title = title.trim() || text.match(/^#\s+(.+)$/m)?.[1]?.trim() || "Untitled document";
  // Image links to files inside the pack point at the local, locked image route.
  text = text.replace(/(!\[[^\]]*\]\()(?:\.\/)?images\/([\w.-]+\.(?:svg|png|jpe?g|webp))/gi, (_m, pre: string, file: string) => `${pre}/api/knowledge/images/${collectionId}/${file}`);
  const id = newId();
  db().transaction(() => {
    db()
      .prepare("INSERT INTO documents (id, collection_id, title, chars, created_at, content) VALUES (?, ?, ?, ?, ?, ?)")
      .run(id, collectionId, title, text.length, Date.now(), text);
    chunkText(text).forEach((chunk, idx) => {
      const chunkId = newId();
      db()
        .prepare("INSERT INTO chunks (id, document_id, collection_id, idx, heading, text) VALUES (?, ?, ?, ?, ?, ?)")
        .run(chunkId, id, collectionId, idx, chunk.heading, chunk.text);
      db()
        .prepare("INSERT INTO chunks_fts (text, heading, title, chunk_id, collection_id) VALUES (?, ?, ?, ?, ?)")
        .run(chunk.text, chunk.heading, title, chunkId, collectionId);
    });
  })();
  return getDocument(id)!;
}

export function getChunk(id: string) {
  return db()
    .prepare(
      `SELECT k.id, k.heading, k.text, k.idx, d.title, c.name AS collection, c.id AS collection_id FROM chunks k
       JOIN documents d ON d.id = k.document_id JOIN collections c ON c.id = k.collection_id WHERE k.id = ?`
    )
    .get(id) as { id: string; heading: string; text: string; idx: number; title: string; collection: string; collection_id: string } | undefined;
}

// Which collections apply to a chat: global ones, the project's, and the chat's own.
export const linkedCollections = (scope: "chat" | "project", targetId: string) =>
  (db().prepare("SELECT collection_id FROM collection_links WHERE scope = ? AND target_id = ?").all(scope, targetId) as { collection_id: string }[]).map(
    (r) => r.collection_id
  );
export function setLinkedCollections(scope: "chat" | "project", targetId: string, ids: string[]) {
  db().transaction(() => {
    db().prepare("DELETE FROM collection_links WHERE scope = ? AND target_id = ?").run(scope, targetId);
    for (const id of new Set(ids))
      if (getCollection(id)) db().prepare("INSERT INTO collection_links (collection_id, scope, target_id) VALUES (?, ?, ?)").run(id, scope, targetId);
  })();
}
export function collectionsForChat(chatId: string, projectId: string | null): string[] {
  const ids = new Set<string>((db().prepare("SELECT id FROM collections WHERE global = 1").all() as { id: string }[]).map((r) => r.id));
  for (const id of linkedCollections("chat", chatId)) ids.add(id);
  if (projectId) for (const id of linkedCollections("project", projectId)) ids.add(id);
  return [...ids];
}

type Retrieved = Source & { text: string; collectionId: string };
function search(words: string[], collectionIds: string[]): Retrieved[] {
  if (!words.length || !collectionIds.length) return [];
  const marks = collectionIds.map(() => "?").join(",");
  return db()
    .prepare(
      `SELECT f.chunk_id AS chunkId, f.title, f.heading, f.text, c.name AS collection, c.id AS collectionId FROM chunks_fts f
       JOIN collections c ON c.id = f.collection_id
       WHERE chunks_fts MATCH ? AND f.collection_id IN (${marks}) ORDER BY bm25(chunks_fts, 1.0, 2.0, 2.0) LIMIT 12`
    )
    .all(ftsAny(words), ...collectionIds) as Retrieved[];
}

/** A question about how to do something, or whether something can be used for it (English and Spanish). */
export const asksHowTo = (message: string) =>
  /\b(how|can i|could i|should i|what amount|steps?|procedure|dose|dosage)\b|(^|[^\p{L}])(c[oó]mo|puedo|debo|cu[aá]nt[oa]s?|qu[eé] cantidad|pasos|dosis)(?![\p{L}])/iu.test(message);

/** Text that states amounts: a number with a unit of volume, mass, drops or time ("8 drops", "1/8 teaspoon", "30 minutos"). */
export const hasAmounts = (text: string) =>
  /\d\s*(?:%\s*)?(?:drops?|gotas?|teaspoons?|tsp|tablespoons?|cucharadas?|cucharaditas?|ml|millilit(?:re|er)s?|mililitros?|lit(?:re|er)s?|litros?|gallons?|gal[oó]n|galones|quarts?|cups?|tazas?|minutes?|minutos?|hours?|horas?|mg|grams?|gramos?)\b/i.test(
    text
  );

/** Joins a chunk with the next one of the same document section, dropping the text the two share at the cut. */
function withAmountsFromNextChunk(r: Retrieved): Retrieved {
  if (hasAmounts(r.text)) return r;
  const next = db()
    .prepare(
      `SELECT n.heading, n.text FROM chunks k JOIN chunks n ON n.document_id = k.document_id AND n.idx = k.idx + 1 WHERE k.id = ?`
    )
    .get(r.chunkId) as { heading: string; text: string } | undefined;
  if (!next || next.heading !== r.heading || !hasAmounts(next.text)) return r;
  let shared = Math.min(r.text.length, next.text.length);
  while (shared > 0 && !r.text.endsWith(next.text.slice(0, shared))) shared--;
  if (shared < 20) shared = 0; // a chance match of a few characters is not the carried-over text
  return { ...r, text: `${r.text}${shared ? "" : "\n\n"}${next.text.slice(shared)}` };
}

/**
 * The best four chunks for a message from the given collections (FTS5, BM25 order). Built-in
 * content (the emergency packs) is searched only when the message is about an emergency topic,
 * in any interface language, with the topic's English and Spanish words added; its excerpts
 * come first.
 */
export function retrieve(message: string, collectionIds: string[], limit = 4): Retrieved[] {
  const hidden = new Set(hiddenCollections().map((c) => c.id));
  const own = collectionIds.filter((id) => !hidden.has(id));
  const builtin = collectionIds.filter((id) => hidden.has(id));
  const words = terms(message);
  // With a longer question, one shared word is not enough to count as relevant.
  const need = words.length >= 3 ? 2 : 1;
  const found = search(words, own).filter((r) => overlap(words, `${r.title} ${r.heading} ${r.text}`) >= need);

  const topics = builtin.length ? emergencyTopics(message) : [];
  let emergency: Retrieved[] = [];
  if (topics.length) {
    const topicWords = terms(emergencySearchText(topics), 60);
    const all = [...new Set([...words, ...topicWords])];
    // Relevant when it shares two of the topic's words (one when the topic has few), or the
    // usual number of the message's own words.
    const needTopic = Math.min(2, topicWords.length);
    emergency = search(all, builtin)
      .filter((r) => {
        const text = `${r.title} ${r.heading} ${r.text}`;
        return overlap(topicWords, text) >= needTopic || (words.length > 0 && overlap(words, text) >= need);
      })
      .slice(0, limit - 1 > 0 && found.length ? limit - 1 : limit);
    // A how-to question ("can I use bleach to make water safe?", "¿cuántas gotas...?"): the
    // answer should give the procedure and amounts from the pack. A chunk that only opens a
    // section ("Yes. Bleach can be used...") gets the rest of that section when the amounts are
    // there, and among the chosen excerpts those with amounts come first. Nothing new is chosen.
    if (asksHowTo(message)) {
      emergency = emergency.map(withAmountsFromNextChunk);
      emergency = [...emergency.filter((r) => hasAmounts(r.text)), ...emergency.filter((r) => !hasAmounts(r.text))];
    }
    // Asked for the emergency number: the table row for the user's country comes first, so the
    // answer can cite it (the number itself is also given to the model, see emergencyLine()).
    for (const country of topics.includes("numbers") ? countryNames() : []) {
      const row = search(terms(`emergency numbers numeros de emergencia ${country}`), builtin).find((r) => r.text.includes(`| ${country} |`));
      if (row) {
        emergency = [row, ...emergency.filter((r) => r.chunkId !== row.chunkId)].slice(0, Math.max(emergency.length, 1));
        break;
      }
    }
  }
  return [...emergency, ...found]
    .slice(0, limit)
    .map((r) => {
      const images = chunkImages(r.text);
      return images.length ? { ...r, images } : r;
    });
}

/** The country used for emergency numbers, named as in the English and Spanish packs ("Germany", "Alemania"). */
function countryNames(): string[] {
  const out: string[] = [];
  for (const lang of ["en", "es"])
    try {
      const name = new Intl.DisplayNames([lang], { type: "region" }).of(emergencyCountry());
      if (name && !out.includes(name)) out.push(name);
    } catch {}
  return out;
}

export function searchChunks(query: string, collectionId: string) {
  const match = ftsAll(query);
  if (!match) return [];
  return db()
    .prepare("SELECT chunk_id AS chunkId, title, heading, snippet(chunks_fts, 0, '', '', ' ... ', 24) AS snippet FROM chunks_fts WHERE chunks_fts MATCH ? AND collection_id = ? ORDER BY bm25(chunks_fts) LIMIT 20")
    .all(match, collectionId);
}

// ---- Knowledge packs --------------------------------------------------------
const PACKS_DIR = () => path.join(/*turbopackIgnore: true*/ process.cwd(), "packs");

/** Packs shipped in the repository's packs/ folder. */
export function builtinPacks(): (PackInfo & { id: string })[] {
  let names: string[] = [];
  try {
    names = fs.readdirSync(PACKS_DIR());
  } catch {}
  const out: (PackInfo & { id: string })[] = [];
  for (const id of names) {
    try {
      const info = JSON.parse(fs.readFileSync(path.join(PACKS_DIR(), id, "pack.json"), "utf8"));
      if (typeof info.name === "string") out.push({ ...info, id });
    } catch {}
  }
  return out;
}

function readFolder(dir: string, base = ""): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) for (const [k, v] of readFolder(path.join(dir, entry.name), rel)) files.set(k, v);
    else if (entry.isFile() && /\.(md|json|svg|png|jpe?g|webp)$/i.test(entry.name)) files.set(rel, fs.readFileSync(path.join(dir, entry.name)));
  }
  return files;
}

/**
 * Installs a pack as a read-only collection. A pack is a folder or zip with a pack.json
 * (name, version, description, license, sources, optional exclude) and markdown files. Installing a pack with
 * the same name again replaces the earlier copy.
 */
export function installPack(files: Map<string, Buffer>, folder?: string): Collection {
  const manifest = [...files.keys()].filter((k) => /(^|\/)pack\.json$/.test(k)).sort((a, b) => a.length - b.length)[0];
  if (!manifest) throw new Error("The pack has no pack.json");
  let info: PackInfo;
  try {
    info = JSON.parse(files.get(manifest)!.toString("utf8"));
  } catch {
    throw new Error("pack.json is not valid JSON");
  }
  if (typeof info.name !== "string" || !info.name.trim()) throw new Error('pack.json needs a "name"');
  if (typeof info.version !== "string" && typeof info.version !== "number") throw new Error('pack.json needs a "version"');
  const root = manifest.slice(0, -"pack.json".length);
  // Every markdown file is a document, except a README and anything pack.json lists under "exclude".
  const exclude = new Set(["readme.md", ...(Array.isArray(info.exclude) ? info.exclude.map((x) => String(x).toLowerCase()) : [])]);
  const docs = [...files.entries()]
    .filter(([k]) => k.startsWith(root) && /\.md$/i.test(k) && !k.slice(root.length).startsWith("skills/") && !exclude.has(k.slice(root.length).toLowerCase()))
    .sort(([a], [b]) => a.localeCompare(b));
  if (!docs.length) throw new Error("The pack has no markdown files");
  const pack: PackInfo = {
    // The folder name for packs from packs/, otherwise the id the pack gives itself.
    id: (folder || (typeof info.id === "string" ? info.id : "")).slice(0, 60) || undefined,
    name: info.name.trim().slice(0, 100),
    version: String(info.version).slice(0, 40),
    description: typeof info.description === "string" ? info.description.slice(0, 500) : "",
    license: typeof info.license === "string" ? info.license.slice(0, 200) : "",
    sources: info.sources,
    // Kept as given (a string, or an object of language -> string); shown next to the pack's content.
    ...(info.notice !== undefined ? { notice: info.notice } : {}),
    ...(info.disclaimer !== undefined ? { disclaimer: info.disclaimer } : {}),
  };
  let id = "";
  db().transaction(() => {
    for (const old of listCollections()) if (old.pack && old.pack.name === pack.name) deleteCollection(old.id);
    id = createCollection(pack.name, pack.description || "", { readonly: true, pack }).id;
    for (const [name, data] of docs) {
      const text = data.toString("utf8");
      addDocument(id, text.match(/^#\s+(.+)$/m)?.[1]?.trim() || name.slice(root.length).replace(/\.md$/i, ""), text);
    }
    // images/* are copied next to the data and served by /api/knowledge/images.
    for (const [name, data] of files) {
      const m = name.startsWith(root + "images/") && name.slice(root.length + 7).match(/^[\w.-]+\.(svg|png|jpe?g|webp)$/i);
      if (!m || data.length > 5_000_000) continue;
      const dir = path.join(packImagesDir(), id);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, m[0]), data);
    }
    // skills/*.md in the pack are installed as skills that belong to it.
    for (const [name, data] of files) {
      if (!name.startsWith(root + "skills/") || !/\.md$/i.test(name)) continue;
      const skill = skillFromMarkdown(data.toString("utf8"));
      if (skill.name && skill.description && skill.body) createSkill({ ...skill, name: skill.name.slice(0, 100), description: skill.description.slice(0, 500), pack: pack.name });
    }
  })();
  return getCollection(id)!;
}

export function installBuiltinPack(id: string): Collection {
  if (!/^[\w-]+$/.test(id) || !builtinPacks().some((p) => p.id === id)) throw new Error("Unknown pack");
  return installPack(readFolder(path.join(PACKS_DIR(), id)), id);
}
export const installZipPack = (zip: Buffer) => installPack(readZip(zip));

/** The packs from packs/ that the Knowledge tab offers: built-in content is not offered there. */
export const offeredPacks = () => builtinPacks().filter((p) => !isHiddenPackId(p.id));
/** Built-in content that ships in packs/, for Settings > Advanced > Built-in content. */
export const builtinContentPacks = () => builtinPacks().filter((p) => isHiddenPackId(p.id));

/** Installs the packs the installer asked for (config.pendingPacks). Unknown names are skipped. */
export function installPendingPacks(names: string[]): string[] {
  const done: string[] = [];
  const installed: { id: string; lang: string }[] = [];
  for (const name of names) {
    try {
      const col = installBuiltinPack(name);
      let lang = "en";
      try {
        lang = String(JSON.parse(fs.readFileSync(path.join(PACKS_DIR(), name, "pack.json"), "utf8")).language || "en");
      } catch {}
      installed.push({ id: col.id, lang });
      done.push(name);
    } catch {}
  }
  // The packs that ship with the app are consulted in every chat without being picked, in one
  // language only: the interface language when a pack has it, English otherwise.
  const base = (l: string) => l.split("-")[0].toLowerCase();
  const ui = base(loadConfig().lang || "en");
  const mine = installed.filter((x) => base(x.lang) === ui);
  for (const x of mine.length ? mine : installed.filter((x) => base(x.lang) === "en")) updateCollection(x.id, { global: true });
  return done;
}
