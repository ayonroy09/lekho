import type {
  DocumentOptions,
  DocumentReport,
  DocumentStats,
  PageQuality,
  PageReport,
  PreviewBlock,
  TextSource,
} from "@/lib/types";
import { buildDocx } from "./docx";
import { extractPdf, type ExtractedDocument } from "./extract";
import { buildBlocks } from "./layout";

export class ConversionError extends Error {
  code: "NO_TEXT" | "EMPTY_FILE" | "UNREADABLE";
  constructor(code: ConversionError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

export type ConversionResult = {
  docx: Buffer;
  source: TextSource;
  stats: DocumentStats;
  report: DocumentReport;
  pages: Array<{
    pageNumber: number;
    text: string;
    source: TextSource;
    lines: number;
    words: number;
    tables: number;
    quality: PageQuality;
    note?: string;
  }>;
};

const qualityNote = (quality: PageQuality, source: TextSource): string | undefined => {
  if (quality === "empty") return "OCR দরকার — এই পাতায় লেখার স্তর নেই";
  if (source === "bijoy") return "ANSI গ্লিফ থেকে ইউনিকোডে মেরামত";
  return undefined;
};

export async function convertPdf(
  filename: string,
  bytes: Uint8Array,
  options: DocumentOptions,
): Promise<ConversionResult> {
  if (bytes.byteLength === 0) throw new ConversionError("EMPTY_FILE", "The uploaded file is empty.");

  const extractStarted = Date.now();
  let extracted: ExtractedDocument;
  try {
    extracted = await extractPdf(bytes, options.source);
  } catch (error) {
    console.error("PDF extraction failed", error);
    throw new ConversionError("UNREADABLE", "This PDF could not be read. It may be encrypted or damaged.");
  }
  const extractMs = Date.now() - extractStarted;

  if (extracted.source === "empty" || extracted.pages.every((page) => page.quality === "empty")) {
    throw new ConversionError(
      "NO_TEXT",
      "এই PDF-এ কোনো লেখার স্তর নেই — সম্ভবত স্ক্যান করা কপি। OCR পরবর্তী ধাপে আসছে।",
    );
  }

  const typesetStarted = Date.now();
  const layouts = extracted.pages.map((page) => buildBlocks(page));
  const blocksByPage = layouts.map((layout) => layout.blocks);
  const tableCount = layouts.reduce((sum, layout) => sum + layout.tables, 0);
  const built = await buildDocx({ filename, pages: extracted.pages, blocksByPage, title: filename });
  const typesetMs = Date.now() - typesetStarted;

  const previewBlocks = (blocks: ReturnType<typeof buildBlocks>["blocks"]): PreviewBlock[] =>
    blocks.slice(0, 220).map((block) => {
      if (block.kind === "table") {
        return {
          kind: "table",
          rows: block.rows.slice(0, 60),
          header: block.header,
          size: block.size,
        };
      }
      if (block.kind === "heading") {
        return {
          kind: "heading",
          text: block.text,
          level: block.level,
          align: block.align,
          size: block.size,
        };
      }
      return {
        kind: "paragraph",
        text: block.text,
        align: block.align,
        size: block.size,
        indent: block.indent,
      };
    });

  const pageReports: PageReport[] = extracted.pages.map((page, index) => ({
    page: page.number,
    blocks: previewBlocks(layouts[index].blocks),
    source: page.source,
    quality: page.quality,
    lines: page.lines.length,
    words: page.words,
    tables: layouts[index].tables,
    chars: page.chars,
    note: page.note ?? qualityNote(page.quality, page.source),
  }));

  const stats: DocumentStats = {
    pages: extracted.pageCount,
    words: pageReports.reduce((sum, page) => sum + page.words, 0),
    characters: pageReports.reduce((sum, page) => sum + page.chars, 0),
    lines: pageReports.reduce((sum, page) => sum + page.lines, 0),
    tables: tableCount,
  };

  const report: DocumentReport = {
    engine: "lekho-pdfjs-docx/0.1",
    source: extracted.source,
    pageCount: extracted.pageCount,
    totals: stats,
    timings: { extractMs, typesetMs, totalMs: extractMs + typesetMs },
    warnings: extracted.warnings.slice(0, 4),
    pages: pageReports,
  };

  return {
    docx: built.buffer,
    source: extracted.source,
    stats,
    report,
    pages: extracted.pages.map((page, index) => ({
      pageNumber: page.number,
      text: page.text,
      source: page.source,
      lines: pageReports[index].lines,
      words: page.words,
      tables: pageReports[index].tables,
      quality: page.quality,
      note: pageReports[index].note,
    })),
  };
}
