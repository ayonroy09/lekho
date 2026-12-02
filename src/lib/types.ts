export type TextSource = "unicode" | "bijoy" | "empty";
export type PageQuality = "clean" | "repaired" | "empty";
export type DocumentStatus = "uploaded" | "converting" | "ready" | "failed";
export type SourceMode = "auto" | "unicode" | "bijoy";

export type PreviewBlock =
  | { kind: "heading"; text: string; level: 1 | 2; align: string; size: number }
  | { kind: "paragraph"; text: string; align: string; size: number; indent: number }
  | { kind: "table"; rows: string[][]; header: boolean; size: number };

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
};

export type DocumentStats = {
  pages: number;
  words: number;
  characters: number;
  lines: number;
  tables: number;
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

export type DocumentOptions = { source: SourceMode };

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
};
