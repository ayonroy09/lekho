import type { PageQuality, TextSource } from "@/lib/types";
import { analyzeText, normalizeUnicodeText } from "./text";
import { scoreBengali } from "./bengali";
import { convertBijoy } from "./bijoy";
import { loadPdfjs } from "./pdfjs";
import type { DetectedTable } from "./rules";

export type Align = "left" | "center" | "right" | "justify";

export type TextSpan = {
  text: string;
  x: number;
  width: number;
  y: number;
  size: number;
  bold: boolean;
};

export type Cell = { text: string; x0: number; x1: number };

export type TextLine = {
  spans: TextSpan[];
  cells: Cell[];
  text: string;
  x0: number;
  x1: number;
  y: number;
  size: number;
  bold: boolean;
  align: Align;
};

export type ExtractedPage = {
  number: number;
  width: number;
  height: number;
  lines: TextLine[];
  text: string;
  source: TextSource;
  quality: PageQuality;
  note?: string;
  chars: number;
  words: number;
  left: number;
  right: number;
  confidence?: number;
  attempts?: number;
  /** Tables the paper drew, used instead of guessing columns from word spacing. */
  tables?: DetectedTable[];
};

export type ExtractedDocument = {
  pageCount: number;
  pages: ExtractedPage[];
  source: TextSource;
  pageWidth: number;
  pageHeight: number;
  warnings: string[];
};

type PdfItem = {
  str: string;
  transform: number[];
  width: number;
  height: number;
  fontName: string;
};

type PdfTextContent = {
  items: PdfItem[];
  styles: Record<string, { fontFamily?: string } | undefined>;
};

const BENGALI_WORD = /\s+/;

export function countWords(text: string): number {
  return text.trim().length === 0 ? 0 : text.trim().split(BENGALI_WORD).length;
}

/** Legacy Bijoy runs arrive one glyph per item, so a plausible advance is needed when widths are missing. */
function advance(span: TextSpan): number {
  const glyphs = Math.max(1, span.text.length);
  const floor = glyphs * span.size * 0.4;
  return Number.isFinite(span.width) && span.width > floor ? span.width : floor;
}

/**
 * Bijoy/SutonnyMJ PDFs are written glyph by glyph, so the gap between two items inside a word is
 * ordinary kerning. Joining them with a space (the default for Unicode text) is what turned whole
 * Bangla words into single letters.
 */
export function joinSpans(spans: TextSpan[], legacy = false): string {
  const sorted = [...spans].sort((a, b) => a.x - b.x);
  const wordGap = legacy ? 0.62 : 0.22;
  let text = "";
  let end: number | null = null;
  let previousSize = 0;
  for (const span of sorted) {
    if (!span.text) continue;
    if (end !== null && !/\s$/.test(text) && !/^\s/.test(span.text)) {
      const size = Math.min(span.size, previousSize || span.size) || span.size;
      if (span.x - end > size * wordGap) text += " ";
    }
    text += span.text;
    end = span.x + advance(span);
    previousSize = span.size;
  }
  return text.replace(/\s+/g, " ").trim();
}

const looksLegacy = (text: string) => /[¡¢£¤¥¦§¨©ª«¬®¯°±²³´µ¶¸¹º»¼½¾¿]/.test(text);

function splitCells(spans: TextSpan[], size: number, legacy = false): Cell[] {
  const sorted = [...spans].sort((a, b) => a.x - b.x);
  const groups: TextSpan[][] = [];
  let current: TextSpan[] = [];
  let lastEnd = -Infinity;
  for (const span of sorted) {
    if (!span.text.trim()) continue;
    if (current.length > 0 && span.x - lastEnd > Math.max(18, size * 1.7)) {
      groups.push(current);
      current = [];
    }
    current.push(span);
    lastEnd = span.x + advance(span);
  }
  if (current.length) groups.push(current);
  return groups
    .map((group) => {
      const x0 = Math.min(...group.map((span) => span.x));
      const x1 = Math.max(...group.map((span) => span.x + advance(span)));
      return { text: joinSpans(group, legacy), x0, x1 };
    })
    .filter((cell) => cell.text.length > 0);
}

export function toSpans(items: PdfItem[], styles: PdfTextContent["styles"]): TextSpan[] {
  const spans: TextSpan[] = [];
  for (const item of items) {
    if (!item.str || !item.str.trim()) continue;
    const [, b, c, d, e, f] = item.transform;
    if (Math.abs(b) > 0.01 || Math.abs(c) > 0.01) continue;
    const size = Math.hypot(c, d) || item.height || 10;
    const family = styles[item.fontName]?.fontFamily ?? "";
    spans.push({
      text: item.str,
      x: e,
      width: Math.abs(item.width ?? 0),
      y: f,
      size,
      bold: /bold|black|heavy|semibold/i.test(family),
    });
  }
  return spans;
}

/** A legacy page must be recognised before any word gaps are invented, or every glyph converts alone. */
export function pageIsLegacy(spans: TextSpan[], sourceMode: "auto" | "unicode" | "bijoy"): boolean {
  if (sourceMode === "bijoy") return true;
  if (sourceMode === "unicode") return false;
  const probe = [...spans].sort((left, right) => right.y - left.y || left.x - right.x).map((span) => span.text).join("");
  if (looksLegacy(probe)) return true;
  return analyzeText(probe).source === "bijoy";
}

export function groupRows(input: TextSpan[], legacy: boolean): TextLine[] {
  const spans = [...input].sort((left, right) => right.y - left.y || left.x - right.x);

  const rows: TextSpan[][] = [];
  let current: TextSpan[] = [];
  let baseline = 0;
  for (const span of spans) {
    const tolerance = Math.max(2, Math.min(span.size, current[0]?.size ?? span.size) * 0.45);
    if (current.length === 0) {
      current = [span];
      baseline = span.y;
    } else if (Math.abs(span.y - baseline) <= tolerance) {
      current.push(span);
    } else {
      rows.push(current);
      current = [span];
      baseline = span.y;
    }
  }
  if (current.length) rows.push(current);

  return rows.map((row) => {
    row.sort((left, right) => left.x - right.x);
    const size = row.reduce((sum, span) => sum + span.size, 0) / row.length;
    const x0 = Math.min(...row.map((span) => span.x));
    const x1 = Math.max(...row.map((span) => span.x + advance(span)));
    return {
      spans: row,
      cells: splitCells(row, size, legacy),
      text: joinSpans(row, legacy),
      x0,
      x1,
      y: row[0].y,
      size,
      bold: row.some((span) => span.bold),
      align: "left" as Align,
    };
  });
}

export async function extractPdf(
  bytes: Uint8Array,
  sourceMode: "auto" | "unicode" | "bijoy" = "auto",
): Promise<ExtractedDocument> {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    useSystemFonts: true,
    disableFontFace: true,
  });
  const pdf = await task.promise;
  const pages: ExtractedPage[] = [];
  const warnings: string[] = [];
  const pageWidth = 595;
  const pageHeight = 842;

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const view = page.view as number[];
    const width = view[2] - view[0] || pageWidth;
    const height = view[3] - view[1] || pageHeight;
    const content = (await page.getTextContent()) as unknown as PdfTextContent;
    const spans = toSpans(content.items, content.styles);
    const legacy = pageIsLegacy(spans, sourceMode);
    const lines = groupRows(spans, legacy);
    const rawText = lines.map((line) => line.text).join("\n");
    const analyzed = analyzeText(rawText);
    const repair = legacy;
    const convert = (text: string) => (repair ? convertBijoy(text) : text);

    const cleaned = lines
      .map((line) => {
        const text = normalizeUnicodeText(convert(line.text));
        const cells = line.cells.map((cell) => ({ ...cell, text: normalizeUnicodeText(convert(cell.text)) }));
        return { ...line, text, cells };
      })
      .filter((line) => line.text.length > 0);

    const longLines = cleaned.filter((line) => line.text.length >= 24);
    const standardLeft = 56;
    const standardRight = width - 56;
    const useColumn = longLines.length >= 1;
    const left = useColumn ? Math.min(...longLines.map((line) => line.x0)) : standardLeft;
    const right = useColumn ? Math.max(...longLines.map((line) => line.x1)) : standardRight;
    const alignLeft = useColumn ? left : standardLeft;
    const alignRight = useColumn ? right : standardRight;
    const contentWidth = Math.max(1, alignRight - alignLeft);

    const finalLines = cleaned.filter((line) => {
      const digitsOnly = /^[০-৯0-9পৃষ্ঠাঃ:\s.-]{1,16}$/.test(line.text);
      const nearEdge = line.y < height * 0.08 || line.y > height * 0.92;
      return !(digitsOnly && nearEdge && /\d|[০-৯]/.test(line.text));
    });

    for (const line of finalLines) {
      const lineWidth = line.x1 - line.x0;
      const leftGap = line.x0 - alignLeft;
      const rightGap = alignRight - line.x1;
      const centered = Math.abs(leftGap - rightGap) <= Math.max(6, contentWidth * 0.035);
      if (centered && leftGap > 10 && lineWidth < contentWidth * 0.92) {
        line.align = "center";
      } else if (!centered && rightGap <= 4 && rightGap > -12 && leftGap > 24) {
        line.align = "right";
      } else if (leftGap <= 6 && rightGap <= 6 && lineWidth > contentWidth * 0.75) {
        line.align = "justify";
      }
    }

    const text = normalizeUnicodeText(finalLines.map((line) => line.text).join("\n"));
    const garbled = analyzed.quality === "garbled" || scoreBengali(text).garbled;
    const words = countWords(text);
    if (analyzed.source === "empty") {
      warnings.push(`Page ${pageNumber} has no text layer; OCR is needed.`);
    }

    pages.push({
      number: pageNumber,
      width,
      height,
      lines: garbled ? [] : finalLines,
      text: garbled ? "" : text,
      source: sourceMode === "unicode" ? "unicode" : repair ? "bijoy" : analyzed.source,
      quality: garbled ? "garbled" : text.length === 0 ? "empty" : repair ? "repaired" : analyzed.quality,
      note: garbled ? "লেখার স্তরটি অর্থহীন গ্লিফ — পাতাটি OCR দিয়ে আবার পড়া হবে" : repair ? "SutonnyMJ/ANSI গ্লিফ ইউনিকোডে মেরামত করা হয়েছে" : analyzed.note,
      chars: garbled ? 0 : text.length,
      words: garbled ? 0 : words,
      left,
      right,
    });
    page.cleanup();
  }

  await task.destroy();

  const nonEmpty = pages.filter((page) => page.quality !== "empty");
  const bijoyPages = nonEmpty.filter((page) => page.source === "bijoy").length;
  const source: TextSource =
    nonEmpty.length === 0 ? "empty" : bijoyPages > nonEmpty.length / 2 ? "bijoy" : "unicode";
  if (pages.some((page) => page.quality === "empty") && nonEmpty.length > 0) {
    warnings.push("Some pages have no text layer. They are kept in the Word file as empty pages; OCR comes in Phase 2.");
  }
  if (source === "bijoy") {
    warnings.push("Legacy SutonnyMJ/ANSI text was repaired to Unicode. Check rare conjuncts against the original.");
  }

  return {
    pageCount: pages.length,
    pages,
    source,
    pageWidth: pages[0]?.width ?? pageWidth,
    pageHeight: pages[0]?.height ?? pageHeight,
    warnings,
  };
}
