import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  getDb,
  toDocumentRow,
  toPageRow,
  transaction,
  type DocumentRow,
  type PageRow,
} from "./db";
import { convertPdf, ConversionError } from "./conversion";
import { saveExport, saveUpload } from "./storage";
import type { DocumentOptions, DocumentReport, DocumentStats, DocumentView, PageQuality, SourceMode } from "./types";

export type PublicDocument = DocumentView;

const parseJson = <T>(value: string, fallback: T): T => {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
};

const emptyStats: DocumentStats = { pages: 0, words: 0, characters: 0, lines: 0, tables: 0 };

export function toPublic(row: DocumentRow): PublicDocument {
  const parsedStats = parseJson<Partial<DocumentStats>>(row.stats, {});
  const parsedReport = parseJson<Partial<DocumentReport>>(row.report, {});
  const stats: DocumentStats = { ...emptyStats, ...parsedStats };
  const report: DocumentReport = {
    engine: parsedReport.engine ?? "",
    source: parsedReport.source ?? "unicode",
    pageCount: parsedReport.pageCount ?? 0,
    totals: { ...emptyStats, ...(parsedReport.totals ?? {}) },
    timings: { extractMs: 0, typesetMs: 0, totalMs: 0, ...(parsedReport.timings ?? {}) },
    warnings: Array.isArray(parsedReport.warnings) ? parsedReport.warnings : [],
    pages: Array.isArray(parsedReport.pages) ? parsedReport.pages : [],
  };

  return {
    id: row.id,
    filename: row.filename,
    bytes: row.bytes,
    pageCount: row.pageCount,
    source: row.source as PublicDocument["source"],
    status: row.status as PublicDocument["status"],
    stats,
    report,
    error: row.error,
    createdAt: row.createdAt,
    convertedAt: row.convertedAt,
    hasDocx: Boolean(row.docxPath),
  };
}

export async function createDocument(filename: string, bytes: Buffer): Promise<DocumentRow> {
  const id = randomUUID();
  const storedPath = saveUpload(id, bytes);
  const row: DocumentRow = {
    id,
    filename: filename.replace(/[\u0000-\u001F\u007F]/g, "").slice(0, 180) || "document.pdf",
    storedPath,
    docxPath: null,
    bytes: bytes.byteLength,
    pageCount: 0,
    source: "unknown",
    status: "uploaded",
    options: JSON.stringify({ source: "auto" } satisfies DocumentOptions),
    stats: "{}",
    report: "{}",
    error: null,
    createdAt: Date.now(),
    convertedAt: null,
  };

  getDb()
    .prepare(
      `INSERT INTO documents
        (id, filename, stored_path, docx_path, bytes, page_count, source, status, options, stats, report, error, created_at, converted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      row.id,
      row.filename,
      row.storedPath,
      row.docxPath,
      row.bytes,
      row.pageCount,
      row.source,
      row.status,
      row.options,
      row.stats,
      row.report,
      row.error,
      row.createdAt,
      row.convertedAt,
    );

  return row;
}

export function findDocument(id: string): DocumentRow | undefined {
  const row = getDb().prepare("SELECT * FROM documents WHERE id = ?").get(id);
  return row ? toDocumentRow(row as Parameters<typeof toDocumentRow>[0]) : undefined;
}

export function findPages(id: string): PageRow[] {
  const rows = getDb()
    .prepare("SELECT * FROM pages WHERE document_id = ? ORDER BY page_number ASC")
    .all(id);
  return rows.map((row) => toPageRow(row as Parameters<typeof toPageRow>[0]));
}

export function listDocuments(limit = 50): PublicDocument[] {
  const rows = getDb()
    .prepare("SELECT * FROM documents ORDER BY created_at DESC LIMIT ?")
    .all(limit);
  return rows.map((row) => toPublic(toDocumentRow(row as Parameters<typeof toDocumentRow>[0])));
}

export async function convertDocument(id: string, override?: SourceMode): Promise<PublicDocument> {
  const db = getDb();
  const row = findDocument(id);
  if (!row) throw new Error("NOT_FOUND");

  const stored = parseJson<DocumentOptions>(row.options, { source: "auto" });
  const options: DocumentOptions = override ? { source: override } : stored;

  db.prepare("UPDATE documents SET status = ?, error = NULL, docx_path = NULL, options = ? WHERE id = ?").run(
    "converting",
    JSON.stringify(options),
    id,
  );

  try {
    const bytes = readFileSync(row.storedPath);
    const result = await convertPdf(row.filename, bytes, options);
    const docxPath = saveExport(id, result.docx);
    const convertedAt = Date.now();

    transaction(() => {
      db.prepare("DELETE FROM pages WHERE document_id = ?").run(id);
      const insertPage = db.prepare(
        `INSERT INTO pages (document_id, page_number, text, source, lines, words, tables, quality, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const page of result.pages) {
        insertPage.run(
          id,
          page.pageNumber,
          page.text,
          page.source,
          page.lines,
          page.words,
          page.tables,
          page.quality as PageQuality,
          page.note ?? null,
        );
      }
      db.prepare(
        `UPDATE documents
            SET status = 'ready', docx_path = ?, page_count = ?, source = ?, stats = ?, report = ?, converted_at = ?, error = NULL
          WHERE id = ?`,
      ).run(
        docxPath,
        result.stats.pages,
        result.source,
        JSON.stringify(result.stats),
        JSON.stringify(result.report),
        convertedAt,
        id,
      );
    });

    return toPublic(findDocument(id)!);
  } catch (error) {
    const message =
      error instanceof ConversionError
        ? error.message
        : "রূপান্তর ব্যর্থ হয়েছে। ফাইলটি আবার চেষ্টা করুন বা অন্য PDF ব্যবহার করুন।";
    db.prepare("UPDATE documents SET status = 'failed', error = ?, docx_path = NULL WHERE id = ?").run(message, id);
    throw error;
  }
}

const DOCUMENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isDocumentId(id: string) {
  return DOCUMENT_ID.test(id);
}

export function documentExists(id: string) {
  if (!isDocumentId(id)) return false;
  return Boolean(getDb().prepare("SELECT 1 AS found FROM documents WHERE id = ?").get(id));
}
