import type {
  DocumentOptions,
  DocumentReport,
  DocumentStats,
  PageQuality,
  PageReport,
  PreviewBlock,
  TextSource,
} from "@/lib/types";
import { buildDocx, type PageImage } from "./docx";
import type { PageFigure } from "./figures";
import { extractPdf, type ExtractedDocument, type ExtractedPage, type TextLine } from "./extract";
import { buildBlocks } from "./layout";

export class ConversionError extends Error {
  code: "NO_TEXT" | "EMPTY_FILE" | "UNREADABLE";
  constructor(code: ConversionError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

export type Progress = (message: string, ratio?: number) => void;

export type ConvertOptions = DocumentOptions & {
  /** Read pages that have no usable text layer with in-browser OCR (Bengali + English). */
  ocr?: boolean;
  /** OCR passes per page: 1 is quick, 3 for a hard scan. Default 2. */
  ocrAttempts?: number;
  /** Put every original page beside the converted text in the Word file. */
  pageImages?: boolean;
  onProgress?: Progress;
};

export type ConversionResult = {
  docx: Blob;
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
    confidence?: number;
    attempts?: number;
  }>;
};

const qualityNote = (quality: PageQuality, source: TextSource): string | undefined => {
  if (quality === "empty") return "OCR দরকার — এই পাতায় লেখার স্তর নেই";
  if (source === "bijoy") return "ANSI গ্লিফ থেকে ইউনিকোডে মেরামত";
  return undefined;
};

function applyOcr(
  page: ExtractedPage,
  lines: TextLine[],
  text: string,
  width: number,
  confidence?: number,
  attempts?: number,
  tables: ExtractedPage["tables"] = [],
): ExtractedPage {
  return {
    ...page,
    lines,
    text,
    source: "ocr",
    quality: text.length > 0 ? "clean" : "empty",
    note: text.length > 0 ? "স্ক্যান করা পাতা — OCR দিয়ে পড়া হয়েছে" : "OCR কিছু পড়তে পারেনি",
    chars: text.length,
    words: text.split(/\s+/).filter(Boolean).length,
    left: 56,
    right: width - 56,
    confidence,
    attempts,
    tables: tables.length > 0 ? tables : page.tables,
  };
}

export async function convertPdf(
  filename: string,
  bytes: Uint8Array,
  options: ConvertOptions,
): Promise<ConversionResult> {
  if (bytes.byteLength === 0) throw new ConversionError("EMPTY_FILE", "The file is empty.");
  // Copy bytes once up front so pdf.js worker transfers cannot detach the caller buffer mid-pipeline.
  const safeBytes = Uint8Array.from(bytes);

  const progress = options.onProgress ?? (() => {});
  const extractStarted = Date.now();
  let extracted: ExtractedDocument;
  try {
    progress("PDF পড়া হচ্ছে", 0.05);
    extracted = await extractPdf(Uint8Array.from(safeBytes), options.source);
  } catch (error) {
    console.error("PDF extraction failed", error);
    throw new ConversionError("UNREADABLE", "This PDF could not be read. It may be encrypted or damaged.");
  }
  const extractMs = Date.now() - extractStarted;

  const scanned = extracted.pages.filter((page) => page.quality === "empty" || page.quality === "garbled");
  if (scanned.length > 0 && options.ocr) {
    try {
      const { ocrPages } = await import("./ocr");
      const copyableByPage = new Map(
        scanned
          .filter((page) => page.copyable && page.copyable.length > 0)
          .map((page) => [page.number, page.copyable!]),
      );
      const results = await ocrPages(
        Uint8Array.from(safeBytes),
        scanned.map((page) => page.number),
        {
          onProgress: (message, ratio) => progress(message, ratio === undefined ? undefined : 0.1 + ratio * 0.6),
          attempts: options.ocrAttempts,
          ...(copyableByPage.size > 0 ? { copyableByPage } : {}),
        },
      );
      const byNumber = new Map(results.map((result) => [result.pageNumber, result]));
      extracted = {
        ...extracted,
        pages: extracted.pages.map((page) => {
          const result = byNumber.get(page.number);
          if (!result) return page;
          return applyOcr(page, result.lines, result.text, page.width, result.confidence, result.attempts, result.tables);
        }),
      };
      const nonEmpty = extracted.pages.filter((page) => page.quality !== "empty");
      const ocrCount = nonEmpty.filter((page) => page.source === "ocr").length;
      const bijoyCount = nonEmpty.filter((page) => page.source === "bijoy").length;
      const resolvedSource: TextSource =
        nonEmpty.length === 0
          ? "empty"
          : ocrCount > 0 && ocrCount >= nonEmpty.length / 2
            ? "ocr"
            : bijoyCount > nonEmpty.length / 2
              ? "bijoy"
              : "unicode";
      extracted = {
        ...extracted,
        source: resolvedSource,
        warnings: scanned.some((page) => page.quality === "garbled")
          ? [...extracted.warnings, "কিছু পাতার লেখার স্তর অর্থহীন ছিল; সেগুলো OCR দিয়ে নতুন করে পড়া হয়েছে।"]
          : extracted.warnings,
      };
    } catch (error) {
      console.error("OCR failed", error);
      extracted = {
        ...extracted,
        warnings: [...extracted.warnings, "OCR ব্যর্থ হয়েছে — স্ক্যান করা পাতাগুলো ছবি হিসেবে রাখা হয়েছে।"],
      };
    }
  }

  if (extracted.pages.every((page) => page.quality === "empty" || page.quality === "garbled")) {
    throw new ConversionError(
      "NO_TEXT",
      scanned.length > 0
        ? "এই PDF-এ কোনো লেখার স্তর নেই এবং OCR কিছু পড়তে পারেনি। পাতাগুলো স্পষ্ট স্ক্যান করা হয়েছে কিনা দেখুন।"
        : "এই PDF-এ কোনো লেখা পাওয়া যায়নি।",
    );
  }
  const typesetStarted = Date.now();
  const layouts = extracted.pages.map((page) => buildBlocks(page));
  const blocksByPage = layouts.map((layout) => layout.blocks);
  const tableCount = layouts.reduce((sum, layout) => sum + layout.tables, 0);

  let pageImages: Array<PageImage | undefined> | undefined;
  if (options.pageImages) {
    progress("মূল পাতাগুলোর ছবি তৈরি হচ্ছে", 0.75);
    try {
      const { renderPageImages } = await import("./render");
      pageImages = await renderPageImages(Uint8Array.from(safeBytes));
    } catch (error) {
      console.error("Page rendering failed", error);
      extracted = { ...extracted, warnings: [...extracted.warnings, "মূল পাতার ছবি তৈরি করা যায়নি।"] };
    }
  }

  progress("ছবিগুলো তোলা হচ্ছে", 0.82);
  let figuresByPage: Array<PageFigure[] | undefined> | undefined;
  try {
    const { extractFigures } = await import("./figures");
    const found = await extractFigures(Uint8Array.from(safeBytes), extracted.pages.map((page) => page.number));
    if (found.size > 0) {
      figuresByPage = extracted.pages.map((page) => found.get(page.number));
    }
  } catch (error) {
    console.error("Figure extraction failed", error);
  }

  progress("Word ফাইল তৈরি হচ্ছে", 0.9);
  const built = await buildDocx({
    filename,
    pages: extracted.pages,
    blocksByPage,
    title: filename,
    pageImages,
    figuresByPage,
    font: options.font,
  });
  const typesetMs = Date.now() - typesetStarted;

  const previewBlocks = (blocks: ReturnType<typeof buildBlocks>["blocks"]): PreviewBlock[] =>
    blocks.slice(0, 220).map((block) => {
      if (block.kind === "table") {
        const rows = block.rows.slice(0, 60);
        const spans = block.spans
          ?.filter((cell) => cell.row < rows.length && (cell.rowSpan > 1 || cell.colSpan > 1))
          .map((cell) => ({
            row: cell.row,
            col: cell.col,
            rowSpan: Math.min(cell.rowSpan, rows.length - cell.row),
            colSpan: cell.colSpan,
          }));
        return {
          kind: "table",
          rows,
          header: block.header,
          size: block.size,
          ...(spans && spans.length > 0 ? { spans } : {}),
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
    confidence: page.confidence,
    attempts: page.attempts,
    figures: figuresByPage?.[index]?.length ?? 0,
  }));

  const ocrPages = pageReports.filter((page) => typeof page.confidence === "number");
  const stats: DocumentStats = {
    pages: extracted.pageCount,
    words: pageReports.reduce((sum, page) => sum + page.words, 0),
    characters: pageReports.reduce((sum, page) => sum + page.chars, 0),
    lines: pageReports.reduce((sum, page) => sum + page.lines, 0),
    tables: tableCount,
    figures: pageReports.reduce((sum, page) => sum + (page.figures ?? 0), 0),
    confidence:
      ocrPages.length === 0
        ? undefined
        : Math.round(ocrPages.reduce((sum, page) => sum + (page.confidence ?? 0), 0) / ocrPages.length),
  };

  const report: DocumentReport = {
    engine: "lekho-pdfjs-docx/0.2",
    source: extracted.source,
    pageCount: extracted.pageCount,
    totals: stats,
    timings: { extractMs, typesetMs, totalMs: extractMs + typesetMs },
    warnings: extracted.warnings.slice(0, 4),
    pages: pageReports,
  };

  progress("সম্পন্ন", 1);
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
      confidence: page.confidence,
      attempts: page.attempts,
    })),
  };
}
