export type TextSource = "unicode" | "bijoy" | "ocr" | "empty";
export type PageQuality = "clean" | "repaired" | "empty" | "garbled";
export type DocumentStatus = "uploaded" | "converting" | "ready" | "failed";
export type SourceMode = "auto" | "unicode" | "bijoy";

export type PreviewBlock =
  | { kind: "heading"; text: string; level: 1 | 2; align: string; size: number }
  | { kind: "paragraph"; text: string; align: string; size: number; indent: number }
  | {
      kind: "table";
      rows: string[][];
      header: boolean;
      size: number;
      spans?: Array<{ row: number; col: number; rowSpan: number; colSpan: number }>;
    };

export type PageReport = {
  page: number;
  blocks?: PreviewBlock[];
  source: TextSource;
  quality: PageQuality;
  lines: number;
  words: number;
  tables: number;
  chars: number;
  note?: string;
  /** OCR mean confidence for the page, 0-100, when the page was read by Tesseract. */
  confidence?: number;
  /** How many OCR passes that page needed. */
  attempts?: number;
  figures?: number;
};

export type DocumentStats = {
  pages: number;
  words: number;
  characters: number;
  lines: number;
  tables: number;
  figures?: number;
  /** Document-wide mean OCR confidence over the pages that needed OCR. */
  confidence?: number;
};

export type DocumentReport = {
  engine: string;
  source: TextSource;
  pageCount: number;
  totals: DocumentStats;
  timings: { extractMs: number; typesetMs: number; totalMs: number };
  warnings: string[];
  pages: PageReport[];
};

import type { BengaliFontId } from "./conversion/fonts";

export type DocumentOptions = { source: SourceMode; font?: BengaliFontId };

export type DocumentView = {
  id: string;
  filename: string;
  bytes: number;
  pageCount: number;
  source: TextSource | "unknown";
  status: DocumentStatus;
  stats: DocumentStats;
  report: DocumentReport;
  error: string | null;
  createdAt: number;
  convertedAt: number | null;
  hasDocx: boolean;
};

export type PageView = {
  pageNumber: number;
  text: string;
  source: string;
  quality: string;
  lines: number;
  words: number;
  tables: number;
  note: string | null;
  confidence?: number;
  attempts?: number;
};
