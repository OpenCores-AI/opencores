import Database from "better-sqlite3";
import crypto from "node:crypto";
import fs from "node:fs";
import { dbPath } from "./paths";

const g = globalThis as unknown as { __ocDb?: { path: string; db: Database.Database } };

export function db(): Database.Database {
  const file = dbPath();
  if (g.__ocDb && g.__ocDb.path === file) return g.__ocDb.db;
  const conn = new Database(file);
  try {
    fs.chmodSync(file, 0o600); // readable by the owner only
  } catch {}
  conn.pragma("journal_mode = WAL");
  conn.pragma("foreign_keys = ON");
  migrate(conn);
  g.__ocDb = { path: file, db: conn };
  return conn;
}

const FTS = "tokenize='porter unicode61 remove_diacritics 2'";

/** Schema versions are tracked in PRAGMA user_version. Each step runs once, in a transaction. */
function migrate(conn: Database.Database) {
  const version = conn.pragma("user_version", { simple: true }) as number;
  const steps: (() => void)[] = [() => v1(conn), () => v2(conn), () => v3(conn), () => v4(conn), () => v5(conn)];
  for (let i = version; i < steps.length; i++) {
    conn.transaction(() => {
      steps[i]();
      conn.pragma(`user_version = ${i + 1}`);
    })();
  }
}

function v1(conn: Database.Database) {
  conn.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      system_prompt TEXT NOT NULL DEFAULT '',
      builtin INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS chats (
      id TEXT PRIMARY KEY,
      project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      unread INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      steps TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS messages_chat ON messages(chat_id, created_at);
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      cron TEXT NOT NULL,
      prompt TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      last_run_at INTEGER,
      last_status TEXT,
      last_chat_id TEXT,
      created_at INTEGER NOT NULL
    );
  `);
}

/**
 * Version 2: pins, one chat per task (the built-in "Scheduled" project goes away),
 * message metadata, full-text search, pages, skills, memory and knowledge collections.
 */
function v2(conn: Database.Database) {
  conn.exec(`
    ALTER TABLE projects ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE chats ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE chats ADD COLUMN task_id TEXT;
    ALTER TABLE chats ADD COLUMN kind TEXT NOT NULL DEFAULT 'chat';
    ALTER TABLE chats ADD COLUMN system_prompt TEXT NOT NULL DEFAULT '';
    ALTER TABLE messages ADD COLUMN meta TEXT NOT NULL DEFAULT '{}';
    ALTER TABLE tasks ADD COLUMN chat_id TEXT;
    ALTER TABLE tasks ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE tasks ADD COLUMN resumed_at INTEGER;
    UPDATE tasks SET archived = 1 - enabled;

    CREATE VIRTUAL TABLE search_fts USING fts5(text, kind UNINDEXED, chat_id UNINDEXED, ref_id UNINDEXED, ${FTS});
    INSERT INTO search_fts (text, kind, chat_id, ref_id) SELECT content, 'message', chat_id, id FROM messages;
    CREATE TRIGGER messages_ai AFTER INSERT ON messages BEGIN
      INSERT INTO search_fts (text, kind, chat_id, ref_id) VALUES (new.content, 'message', new.chat_id, new.id);
    END;
    CREATE TRIGGER messages_ad AFTER DELETE ON messages BEGIN
      DELETE FROM search_fts WHERE ref_id = old.id AND kind = 'message';
    END;
    CREATE TRIGGER chats_ai AFTER INSERT ON chats BEGIN
      INSERT INTO search_fts (text, kind, chat_id, ref_id) VALUES (new.title, 'title', new.id, new.id);
    END;
    CREATE TRIGGER chats_au AFTER UPDATE OF title ON chats BEGIN
      DELETE FROM search_fts WHERE ref_id = old.id AND kind = 'title';
      INSERT INTO search_fts (text, kind, chat_id, ref_id) VALUES (new.title, 'title', new.id, new.id);
    END;
    CREATE TRIGGER chats_ad AFTER DELETE ON chats BEGIN
      DELETE FROM search_fts WHERE chat_id = old.id;
    END;

    CREATE TABLE pages (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      type TEXT NOT NULL,
      chat_id TEXT REFERENCES chats(id) ON DELETE SET NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE page_versions (
      id TEXT PRIMARY KEY,
      page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
      version INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE skills (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      body TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE skill_files (
      id TEXT PRIMARY KEY,
      skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      content TEXT NOT NULL
    );
    CREATE VIRTUAL TABLE skills_fts USING fts5(name, description, skill_id UNINDEXED, ${FTS});

    CREATE TABLE memory (
      id TEXT PRIMARY KEY,
      text TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE collections (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      global INTEGER NOT NULL DEFAULT 0,
      readonly INTEGER NOT NULL DEFAULT 0,
      pack TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE documents (
      id TEXT PRIMARY KEY,
      collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      chars INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE chunks (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      collection_id TEXT NOT NULL,
      idx INTEGER NOT NULL,
      heading TEXT NOT NULL DEFAULT '',
      text TEXT NOT NULL
    );
    CREATE VIRTUAL TABLE chunks_fts USING fts5(text, heading, title, chunk_id UNINDEXED, collection_id UNINDEXED, ${FTS});
    CREATE TRIGGER chunks_ad AFTER DELETE ON chunks BEGIN
      DELETE FROM chunks_fts WHERE chunk_id = old.id;
    END;
    -- A collection can be switched on for one chat or one project (or globally, on the collection).
    CREATE TABLE collection_links (
      collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      scope TEXT NOT NULL,
      target_id TEXT NOT NULL,
      PRIMARY KEY (collection_id, scope, target_id)
    );
  `);
  // Chat titles are indexed after any title changes made by the task migration below.
  migrateScheduledProject(conn);
  conn.exec("INSERT INTO search_fts (text, kind, chat_id, ref_id) SELECT title, 'title', id, id FROM chats");
}

/** Version 5: skills can come from a knowledge pack and are removed with it; documents keep their text so they can be edited. */
function v5(conn: Database.Database) {
  conn.exec("ALTER TABLE skills ADD COLUMN pack TEXT; ALTER TABLE documents ADD COLUMN content TEXT;");
}

/** Version 4: maps can be marked "Keep", which protects them from every kind of deletion. */
function v4(conn: Database.Database) {
  conn.exec("ALTER TABLE map_areas ADD COLUMN kept INTEGER NOT NULL DEFAULT 0");
}

/** Version 3: offline map areas and pins. */
function v3(conn: Database.Database) {
  conn.exec(`
    CREATE TABLE map_areas (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      west REAL NOT NULL, south REAL NOT NULL, east REAL NOT NULL, north REAL NOT NULL,
      maxzoom INTEGER NOT NULL,
      bytes INTEGER NOT NULL DEFAULT 0,
      expected_bytes INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      progress INTEGER NOT NULL DEFAULT 0,
      error TEXT,
      source TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );
    CREATE TABLE map_pins (
      id TEXT PRIMARY KEY,
      lng REAL NOT NULL,
      lat REAL NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );
  `);
}

/**
 * Before version 2 every run of a task made a new chat in a built-in "Scheduled" project.
 * Now a task owns one chat: fold the old run chats into it and remove the project.
 */
function migrateScheduledProject(conn: Database.Database) {
  type TaskRow = { id: string; title: string; created_at: number };
  const tasks = conn.prepare("SELECT id, title, created_at FROM tasks").all() as TaskRow[];
  for (const task of tasks) {
    const chatId = crypto.randomUUID();
    conn
      .prepare(
        "INSERT INTO chats (id, project_id, title, unread, created_at, updated_at, task_id, kind) VALUES (?, NULL, ?, 0, ?, ?, ?, 'task')"
      )
      .run(chatId, task.title, task.created_at, Date.now(), task.id);
    conn.prepare("UPDATE tasks SET chat_id = ? WHERE id = ?").run(chatId, task.id);
    const runs = conn
      .prepare("SELECT id, unread FROM chats WHERE project_id = 'scheduled' AND title LIKE ? ESCAPE '\\'")
      .all(task.title.replace(/[\\%_]/g, "\\$&") + " - %") as { id: string; unread: number }[];
    for (const run of runs) {
      conn
        .prepare(
          "UPDATE messages SET chat_id = ?, meta = json_object('run', created_at) WHERE chat_id = ? AND role = 'assistant'"
        )
        .run(chatId, run.id);
      conn
        .prepare("UPDATE search_fts SET chat_id = ? WHERE kind = 'message' AND ref_id IN (SELECT id FROM messages WHERE chat_id = ?)")
        .run(chatId, chatId);
      if (run.unread) conn.prepare("UPDATE chats SET unread = 1 WHERE id = ?").run(chatId);
      conn.prepare("DELETE FROM chats WHERE id = ?").run(run.id);
    }
  }
  conn.exec(`
    DELETE FROM search_fts WHERE kind = 'title';
    UPDATE chats SET project_id = NULL WHERE project_id = 'scheduled';
    DELETE FROM projects WHERE id = 'scheduled';
  `);
}
