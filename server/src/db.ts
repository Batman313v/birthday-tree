import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { config } from "./config.js";

fs.mkdirSync(path.join(config.dataDir, "photos"), { recursive: true });

export const db = new Database(path.join(config.dataDir, "family.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS person (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  number      INTEGER,
  birth_date  TEXT,
  joined_family_date TEXT,
  is_deceased INTEGER NOT NULL DEFAULT 0,
  death_date  TEXT,
  phone       TEXT,
  email       TEXT,
  address     TEXT,
  legal_name  TEXT,
  photo_path  TEXT,
  notes       TEXT,
  is_root     INTEGER NOT NULL DEFAULT 0,
  deleted_at  TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS parent_child (
  parent_id INTEGER NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  child_id  INTEGER NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  PRIMARY KEY (parent_id, child_id)
);
CREATE INDEX IF NOT EXISTS idx_parent_child_child ON parent_child(child_id);

CREATE TABLE IF NOT EXISTS spouse (
  person_id INTEGER NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  spouse_id INTEGER NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  PRIMARY KEY (person_id, spouse_id)
);
CREATE INDEX IF NOT EXISTS idx_spouse_spouse ON spouse(spouse_id);

CREATE TABLE IF NOT EXISTS admin_user (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS session (
  token      TEXT PRIMARY KEY,
  role       TEXT NOT NULL CHECK (role IN ('admin', 'guest')),
  person_id  INTEGER REFERENCES person(id) ON DELETE CASCADE,
  admin_id   INTEGER REFERENCES admin_user(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS event (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT NOT NULL,
  date       TEXT NOT NULL,
  time       TEXT,
  address    TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

/* Migration: family numbers used to be UNIQUE; they can now be shared between
   people. Rebuild the table without the constraint on older databases. */
const personSql = (
  db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'person'").get() as
    | { sql: string }
    | undefined
)?.sql ?? "";
if (/\bnumber\s+INTEGER\s+UNIQUE\b/i.test(personSql)) {
  db.pragma("foreign_keys = OFF");
  const rebuild = db.transaction(() => {
    db.exec(`
      CREATE TABLE person_rebuild (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        name        TEXT NOT NULL,
        number      INTEGER,
        birth_date  TEXT,
        phone       TEXT,
        email       TEXT,
        photo_path  TEXT,
        notes       TEXT,
        is_root     INTEGER NOT NULL DEFAULT 0,
        deleted_at  TEXT,
        created_at  TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO person_rebuild
        (id, name, number, birth_date, phone, email, photo_path, notes, is_root, deleted_at, created_at, updated_at)
        SELECT id, name, number, birth_date, phone, email, photo_path, notes, is_root, deleted_at, created_at, updated_at
        FROM person;
      DROP TABLE person;
      ALTER TABLE person_rebuild RENAME TO person;
    `);
  });
  rebuild();
  db.pragma("foreign_keys = ON");
}

/* Migration: older databases lack the address, legal name, joined-family and
   deceased columns. */
const personCols = new Set(
  (db.prepare("PRAGMA table_info(person)").all() as Array<{ name: string }>).map((c) => c.name),
);
if (!personCols.has("address")) db.exec("ALTER TABLE person ADD COLUMN address TEXT");
if (!personCols.has("legal_name")) db.exec("ALTER TABLE person ADD COLUMN legal_name TEXT");
if (!personCols.has("joined_family_date")) db.exec("ALTER TABLE person ADD COLUMN joined_family_date TEXT");
if (!personCols.has("is_deceased")) db.exec("ALTER TABLE person ADD COLUMN is_deceased INTEGER NOT NULL DEFAULT 0");
if (!personCols.has("death_date")) db.exec("ALTER TABLE person ADD COLUMN death_date TEXT");

/* Auto numbers are now always "largest in use + 1"; drop the old stored counter. */
deleteSetting("next_number");

/** Read a setting (null when absent). */
export function getSetting(key: string): string | null {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as
    | { value: string }
    | undefined;
  return row?.value ?? null;
}

/** Write a setting. */
export function setSetting(key: string, value: string): void {
  db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}

/** Delete a setting. */
export function deleteSetting(key: string): void {
  db.prepare("DELETE FROM settings WHERE key = ?").run(key);
}
