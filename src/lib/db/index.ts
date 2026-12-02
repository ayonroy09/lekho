import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

export const dataDir = resolve(/* turbopackIgnore: true */ process.env.LEKHO_DATA_DIR ?? ".data");

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY NOT NULL,
  filename TEXT NOT NULL,
  stored_path TEXT NOT NULL,
  docx_path TEXT,
  bytes INTEGER NOT NULL,
  page_count INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'unknown',
  status TEXT NOT NULL DEFAULT 'uploaded',
  options TEXT NOT NULL DEFAULT '{}',
  stats TEXT NOT NULL DEFAULT '{}',
  report TEXT NOT NULL DEFAULT '{}',
  error TEXT,
  created_at INTEGER NOT NULL,
  converted_at INTEGER
);
CREATE INDEX IF NOT EXISTS documents_created_at_idx ON documents (created_at);
CREATE TABLE IF NOT EXISTS pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  page_number INTEGER NOT NULL,
  text TEXT NOT NULL,
  source TEXT NOT NULL,
  lines INTEGER NOT NULL DEFAULT 0,
  words INTEGER NOT NULL DEFAULT 0,
  tables INTEGER NOT NULL DEFAULT 0,
  quality TEXT NOT NULL DEFAULT 'clean',
  note TEXT
);
CREATE INDEX IF NOT EXISTS pages_document_id_idx ON pages (document_id);
`;

export type DocumentRow = {
  id: string;
  filename: string;
  storedPath: string;
  docxPath: string | null;
  bytes: number;
  pageCount: number;
  source: string;
  status: string;
  options: string;
  stats: string;
  report: string;
  error: string | null;
  createdAt: number;
  convertedAt: number | null;
};

export type PageRow = {
  id: number;
  documentId: string;
  pageNumber: number;
  text: string;
  source: string;
  lines: number;
  words: number;
  tables: number;
  quality: string;
  note: string | null;
};

type DocumentSelectRow = {
  id: string;
  filename: string;
  stored_path: string;
  docx_path: string | null;
  bytes: number;
  page_count: number;
  source: string;
  status: string;
  options: string;
  stats: string;
  report: string;
  error: string | null;
  created_at: number;
  converted_at: number | null;
};

type PageSelectRow = {
  id: number;
  document_id: string;
  page_number: number;
  text: string;
  source: string;
  lines: number;
  words: number;
  tables: number;
  quality: string;
  note: string | null;
};

export const toDocumentRow = (row: DocumentSelectRow): DocumentRow => ({
  id: row.id,
  filename: row.filename,
  storedPath: row.stored_path,
  docxPath: row.docx_path,
  bytes: row.bytes,
  pageCount: row.page_count,
  source: row.source,
  status: row.status,
  options: row.options,
  stats: row.stats,
  report: row.report,
  error: row.error,
  createdAt: row.created_at,
  convertedAt: row.converted_at,
});

export const toPageRow = (row: PageSelectRow): PageRow => ({
  id: row.id,
  documentId: row.document_id,
  pageNumber: row.page_number,
  text: row.text,
  source: row.source,
  lines: row.lines,
  words: row.words,
  tables: row.tables,
  quality: row.quality,
  note: row.note,
});

const globalForDb = globalThis as unknown as { __lekhoDb?: DatabaseSync };

export function getDb(): DatabaseSync {
  if (!globalForDb.__lekhoDb) {
    mkdirSync(dataDir, { recursive: true });
    const db = new DatabaseSync(join(dataDir, "lekho.db"));
    db.exec("PRAGMA journal_mode = WAL");
    db.exec("PRAGMA foreign_keys = ON");
    db.exec(SCHEMA_SQL);
    globalForDb.__lekhoDb = db;
  }
  return globalForDb.__lekhoDb;
}

export function transaction<T>(work: () => T): T {
  const db = getDb();
  db.exec("BEGIN");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
