import type { PageQuality, TextSource } from "@/lib/types";
import { ENGLISH_WORDS } from "./data/english-words";
import { analyzeText, convertMixedBijoy, normalizeUnicodeText } from "./text";
import { scoreBengali } from "./bengali";
import { classifyScript, hasBengaliUnicode, isAnsiFont, isLatinFont, isUnicodeBengaliFont } from "./classify";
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
  font?: string;
  italic?: boolean;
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

export type CopyableHint = {
  text: string;
  x0: number;
  x1: number;
  y: number;
  size: number;
  kind: "url" | "email" | "acronym" | "unicode" | "english" | "band";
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
  copyable?: CopyableHint[];
  tables?: DetectedTable[];
};

const VALID_HINT_EMAIL = /^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?@[a-z0-9]{2,}(?:-[a-z0-9]+)*(?:\.[a-z0-9]{2,})*\.(?:gov\.bd|com\.bd|org\.bd|edu\.bd|net\.bd|gov|com|org|edu|net|bd|io)$/i;
const VALID_HINT_URL = /^(?:https?:\/\/)?www\.[a-z0-9]{2,}(?:-[a-z0-9]+)*(?:\.[a-z0-9]{2,})*\.(?:gov\.bd|com\.bd|org\.bd|edu\.bd|net\.bd|gov|com|org|edu|net|bd|io)$/i;
const ENGLISH_DICT = new Set(ENGLISH_WORDS.split(/\s+/).filter((word) => word.length >= 2));

function isTrustedEnglishToken(token: string): boolean {
  if (!/^[A-Za-z]{3,24}$/.test(token)) return false;
  const lower = token.toLowerCase();
  if (ENGLISH_DICT.has(lower)) return true;
  if (/^[A-Z]{2,8}$/.test(token) && !/^[ILVXC]+$/.test(token)) return true;
  return false;
}

/**
 * Extracts trustworthy copyable fragments and row-band coordinates from an embedded PDF text
 * layer that failed whole-page validation, so OCR can fuse valid tokens and zoom into missed rows.
 */
export function extractCopyableHints(lines: TextLine[]): CopyableHint[] {
  const hints: CopyableHint[] = [];
  const seen = new Set<string>();
  const push = (hint: CopyableHint) => {
    const key = `${hint.kind}:${hint.text}:${Math.round(hint.y)}:${Math.round(hint.x0)}`;
    if (seen.has(key)) return;
    seen.add(key);
    hints.push(hint);
  };

  for (const line of lines) {
    const trimmed = line.text.trim();
    if (!trimmed || trimmed.length < 3) continue;

    const bnCount = (trimmed.match(/[\u0980-\u09FF]/g) ?? []).length;
    if (bnCount >= 3 && !scoreBengali(trimmed).garbled) {
      push({ text: trimmed, x0: line.x0, x1: line.x1, y: line.y, size: line.size, kind: "unicode" });
    }

    // Extract multi-word valid English phrases and high-confidence English words from clean ASCII spans.
    let phrase: { words: string[]; x0: number; x1: number; size: number } | null = null;
    const flushPhrase = () => {
      if (!phrase) return;
      if (phrase.words.length >= 2) {
        push({
          text: phrase.words.join(" "),
          x0: phrase.x0,
          x1: phrase.x1,
          y: line.y,
          size: phrase.size,
          kind: "english",
        });
      }
      phrase = null;
    };

    for (const span of line.spans) {
      const spanBn = (span.text.match(/[\u0980-\u09FF]/g) ?? []).length;
      if (spanBn >= 4 && !scoreBengali(span.text).garbled && bnCount < 3) {
        push({
          text: span.text.trim(),
          x0: span.x,
          x1: span.x + Math.max(span.width, span.text.length * span.size * 0.5),
          y: span.y,
          size: span.size,
          kind: "unicode",
        });
      }
      for (const rawToken of span.text.split(/\s+/)) {
        const token = rawToken.replace(/^[([{'"‘“]+|[)\]}'",;:.!?’”]+$/g, "");
        if (!token) {
          flushPhrase();
          continue;
        }
        if (VALID_HINT_EMAIL.test(token)) {
          flushPhrase();
          push({
            text: token.toLowerCase(),
            x0: span.x,
            x1: span.x + Math.max(span.width, token.length * span.size * 0.5),
            y: span.y,
            size: span.size,
            kind: "email",
          });
        } else if (VALID_HINT_URL.test(token)) {
          flushPhrase();
          push({
            text: token.toLowerCase(),
            x0: span.x,
            x1: span.x + Math.max(span.width, token.length * span.size * 0.5),
            y: span.y,
            size: span.size,
            kind: "url",
          });
        } else if (/^www\.[a-z0-9.-]{4,}$/i.test(token)) {
          flushPhrase();
          push({
            text: token.toLowerCase(),
            x0: span.x,
            x1: span.x + Math.max(span.width, token.length * span.size * 0.5),
            y: span.y,
            size: span.size,
            kind: "band",
          });
        } else if (/^[A-Z]{2,8}$/.test(token) && !/^[ILVXC]+$/.test(token) && rawToken.replace(/[()[\]]/g, "") === token) {
          if (rawToken !== token) flushPhrase();
          push({
            text: token,
            x0: span.x,
            x1: span.x + Math.max(span.width, token.length * span.size * 0.55),
            y: span.y,
            size: span.size,
            kind: "acronym",
          });
          if (rawToken !== token) {
            flushPhrase();
          } else if (phrase) {
            phrase.words.push(token);
            phrase.x1 = span.x + Math.max(span.width, token.length * span.size * 0.55);
          } else {
            phrase = { words: [token], x0: span.x, x1: span.x + Math.max(span.width, token.length * span.size * 0.55), size: span.size };
          }
        } else if (rawToken === token && isTrustedEnglishToken(token)) {
          const spanEnd = span.x + Math.max(span.width, token.length * span.size * 0.5);
          if (phrase) {
            phrase.words.push(token);
            phrase.x1 = spanEnd;
          } else {
            phrase = { words: [token], x0: span.x, x1: spanEnd, size: span.size };
          }
          if (token.length >= 5 && ENGLISH_DICT.has(token.toLowerCase())) {
            push({ text: token, x0: span.x, x1: spanEnd, y: line.y, size: span.size, kind: "english" });
          }
        } else {
          flushPhrase();
        }
      }
    }
    flushPhrase();

    // Also extract validated English/acronym tokens from merged row text when individual spans split mid-word.
    for (const rawWord of trimmed.split(/\s+/)) {
      const tok = rawWord.replace(/^[([{'"‘“]+|[)\]}'",;:.!?’”]+$/g, "");
      if (!tok) continue;
      if (/^[A-Z]{2,8}$/.test(tok) && !/^[ILVXC]+$/.test(tok)) {
        push({ text: tok, x0: line.x0, x1: line.x1, y: line.y, size: line.size, kind: "acronym" });
      } else if (tok.length >= 5 && ENGLISH_DICT.has(tok.toLowerCase())) {
        push({ text: tok, x0: line.x0, x1: line.x1, y: line.y, size: line.size, kind: "english" });
      }
    }

    if (trimmed.length >= 4 && /[\p{L}\p{N}]/u.test(trimmed)) {
      push({ text: trimmed, x0: line.x0, x1: line.x1, y: line.y, size: line.size, kind: "band" });
    }
  }
  return hints;
}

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
  if (Number.isFinite(span.width) && span.width > 0) return span.width;
  const glyphs = Math.max(1, span.text.length);
  return glyphs * span.size * 0.4;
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

function isKeepAsIsSpan(span: TextSpan): boolean {
  if (hasBengaliUnicode(span.text)) return true;
  if (!span.font) return false;
  if (isUnicodeBengaliFont(span.font)) return true;
  if (isLatinFont(span.font)) {
    return classifyScript(span.text, span.font).script !== "bijoy";
  }
  return false;
}

function convertSpansToText(spans: TextSpan[], legacy: boolean, repair: boolean): string {
  if (!repair) return normalizeUnicodeText(joinSpans(spans, legacy));
  const sorted = [...spans].sort((a, b) => a.x - b.x);
  // Group contiguous spans by whether they should stay untouched (Unicode/Latin-font) or be Bijoy-repaired,
  // preserving word spacing across group boundaries.
  const segments: Array<{ keep: boolean; spans: TextSpan[] }> = [];
  for (const span of sorted) {
    if (!span.text) continue;
    const keep = isKeepAsIsSpan(span);
    const last = segments[segments.length - 1];
    if (last && last.keep === keep) last.spans.push(span);
    else segments.push({ keep, spans: [span] });
  }
  const wordGap = legacy ? 0.62 : 0.22;
  let out = "";
  let prevEnd: number | null = null;
  let prevSize = 0;
  for (const segment of segments) {
    const first = segment.spans[0];
    if (prevEnd !== null && first) {
      const size = Math.min(first.size, prevSize || first.size) || first.size;
      if (first.x - prevEnd > size * wordGap && !/\s$/.test(out)) out += " ";
    }
    const raw = joinSpans(segment.spans, segment.keep ? false : legacy);
    out += segment.keep ? raw : convertMixedBijoy(raw).text;
    const tail = segment.spans[segment.spans.length - 1];
    if (tail) {
      prevEnd = tail.x + advance(tail);
      prevSize = tail.size;
    }
  }
  return normalizeUnicodeText(out);
}

function splitCells(spans: TextSpan[], size: number, legacy = false): Array<Cell & { spans: TextSpan[] }> {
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
      return { text: joinSpans(group, legacy), x0, x1, spans: group };
    })
    .filter((cell) => cell.text.length > 0);
}

export function toSpans(items: PdfItem[], styles: PdfTextContent["styles"]): TextSpan[] {
  const spans: TextSpan[] = [];
  for (const item of items) {
    if (!item.str || !item.str.trim()) continue;
    const [a, b, c, d, e, f] = item.transform;
    if (Math.abs(b) > 0.01) continue;
    const size = Math.abs(d) || Math.hypot(a, b) || item.height || 10;
    const family = styles[item.fontName]?.fontFamily ?? "";
    spans.push({
      text: item.str,
      x: e,
      width: Math.abs(item.width ?? 0),
      y: f,
      size,
      bold: /bold|black|heavy|semibold/i.test(family),
      font: family || undefined,
      italic: /italic|oblique/i.test(family) || Math.abs(c) > size * 0.05,
    });
  }
  return spans;
}

/** A legacy page must be recognised before any word gaps are invented, or every glyph converts alone. */
export function pageIsLegacy(spans: TextSpan[], sourceMode: "auto" | "unicode" | "bijoy"): boolean {
  if (sourceMode === "bijoy") return true;
  if (sourceMode === "unicode") return false;
  if (spans.some((span) => span.font && isAnsiFont(span.font))) return true;
  const sorted = [...spans].sort((left, right) => right.y - left.y || left.x - right.x);
  const probe = sorted.map((span) => span.text).join("");
  const bengaliCount = (probe.match(/[\u0980-\u09FF]/g) ?? []).length;
  const legacyCount = (probe.match(/[¡¢£¤¥¦§¨©ª«¬®¯°±²³´µ¶¸¹º»¼½¾¿]/g) ?? []).length;
  // A Unicode Bengali page with a copyright mark (©), degree sign (°), or math symbol (±) must never be mistaken for Bijoy.
  if (bengaliCount >= 6 && legacyCount < Math.max(3, bengaliCount * 0.2)) return false;
  if (looksLegacy(probe) && bengaliCount < 6) return true;
  // Space-separated probe across row/word gaps so English prose checks work properly.
  let spaced = "";
  let prev: TextSpan | null = null;
  for (const span of sorted) {
    if (prev && (Math.abs(span.y - prev.y) > Math.max(2, prev.size * 0.45) || span.x - (prev.x + advance(prev)) > prev.size * 0.6)) {
      spaced += Math.abs(span.y - prev.y) > Math.max(2, prev.size * 0.45) ? "\n" : " ";
    }
    spaced += span.text;
    prev = span;
  }
  return analyzeText(spaced).source === "bijoy";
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
    data: Uint8Array.from(bytes),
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
    let hasRasterImage = false;
    try {
      const opList = await page.getOperatorList();
      const imageOps = new Set<number>([
        pdfjs.OPS.paintImageXObject,
        pdfjs.OPS.paintInlineImageXObject,
        pdfjs.OPS.paintImageMaskXObject,
      ]);
      hasRasterImage = opList.fnArray.some((op: number) => imageOps.has(op));
    } catch {
      hasRasterImage = false;
    }
    const content = (await page.getTextContent()) as unknown as PdfTextContent;
    const spans = toSpans(content.items, content.styles);
    const legacy = pageIsLegacy(spans, sourceMode);
    const lines = groupRows(spans, legacy);
    const rawText = lines.map((line) => line.text).join("\n");
    const analyzed = analyzeText(rawText);
    const repair = legacy;

    let repairedMixedLine = false;
    const cleaned = lines
      .map((line) => {
        const lineNeedsRepair =
          !repair &&
          sourceMode !== "unicode" &&
          line.spans.some(
            (span) => !isKeepAsIsSpan(span) && (looksLegacy(span.text) || (span.font ? isAnsiFont(span.font) : false)),
          );
        let text = convertSpansToText(line.spans, legacy, repair);
        let cellLegacy = legacy;
        let cellRepair = repair;
        if (lineNeedsRepair) {
          const candidate = convertSpansToText(line.spans, true, true);
          const candBn = (candidate.match(/[\u0980-\u09FF]/g) ?? []).length;
          const baseBn = (text.match(/[\u0980-\u09FF]/g) ?? []).length;
          if (candBn > baseBn + 2 && !scoreBengali(candidate).garbled) {
            text = candidate;
            cellLegacy = true;
            cellRepair = true;
            repairedMixedLine = true;
          }
        }
        const cells = splitCells(line.spans, line.size, cellLegacy).map((cell) => ({
          x0: cell.x0,
          x1: cell.x1,
          text: convertSpansToText(cell.spans, cellLegacy, cellRepair),
        }));
        return { ...line, text, cells };
      })
      .filter((line) => line.text.length > 0);

    const proseLines = cleaned.filter((line) => line.text.length >= 24 && line.cells.length <= 1);
    const standardLeft = 56;
    const standardRight = width - 56;
    const useColumn = proseLines.length >= 3;
    const left = proseLines.length >= 1 ? Math.min(...proseLines.map((line) => line.x0)) : standardLeft;
    const right = useColumn
      ? Math.max(...proseLines.map((line) => line.x1))
      : Math.max(standardRight, proseLines.length ? Math.max(...proseLines.map((line) => line.x1)) : standardRight);
    const alignLeft = left;
    const alignRight = useColumn ? right : Math.max(right, width - alignLeft);
    const contentWidth = Math.max(1, alignRight - alignLeft);

    const finalLines = cleaned.filter((line) => {
      if (/^[0-9০-৯]{1,2}[./-][0-9০-৯]{1,2}[./-][0-9০-৯]{2,4}$/.test(line.text)) return true;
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

    const SCANNER_WATERMARK =
      /^\s*(?:cs\s+)?(?:scanned\s+(?:with|by)\s+)?(?:camscanner|adobe\s*scan|microsoft\s*lens|tap\s*scanner|genius\s*scan|clear\s*scan|tiny\s*scanner|fast\s*scanner|vflat|hp\s*smart)(?:\s+\S{0,8})?\s*$/i;
    const withoutWatermarks = finalLines.filter((line) => !SCANNER_WATERMARK.test(line.text));
    const sawWatermark = finalLines.length > withoutWatermarks.length;
    const watermarkOnly = finalLines.length > 0 && withoutWatermarks.length === 0;
    const rawWithoutWatermarks = normalizeUnicodeText(withoutWatermarks.map((line) => line.text).join("\n"));
    const compactExtractLen = rawWithoutWatermarks.replace(/\s+/g, "").length;
    const scanImageOnly =
      watermarkOnly ||
      ((hasRasterImage || sawWatermark) &&
        withoutWatermarks.length <= 2 &&
        compactExtractLen <= 40 &&
        !/[\u0980-\u09FF]/.test(rawWithoutWatermarks) &&
        !/@|www\./i.test(rawWithoutWatermarks));

    const pageLines = scanImageOnly ? [] : withoutWatermarks;
    const text = scanImageOnly ? "" : rawWithoutWatermarks;
    const garbled = !scanImageOnly && (analyzed.quality === "garbled" || scoreBengali(text).garbled);
    const words = countWords(text);
    const copyable = garbled && pageLines.length > 0 ? extractCopyableHints(pageLines) : undefined;
    if (analyzed.source === "empty" || scanImageOnly) {
      warnings.push(`Page ${pageNumber} has no text layer; OCR is needed.`);
    }
    const pageRepaired = !scanImageOnly && (repair || repairedMixedLine);

    pages.push({
      number: pageNumber,
      width,
      height,
      lines: garbled ? [] : pageLines,
      text: garbled ? "" : text,
      source: scanImageOnly ? "empty" : sourceMode === "unicode" ? "unicode" : pageRepaired ? "bijoy" : analyzed.source,
      quality: garbled ? "garbled" : text.length === 0 ? "empty" : pageRepaired ? "repaired" : analyzed.quality,
      note: garbled
        ? "লেখার স্তরটি অর্থহীন গ্লিফ — পাতাটি OCR দিয়ে আবার পড়া হবে"
        : scanImageOnly
          ? "কোনো লেখার স্তর নেই — স্ক্যান করা পাতা (OCR দরকার)"
          : pageRepaired
            ? "SutonnyMJ/ANSI গ্লিফ ইউনিকোডে মেরামত করা হয়েছে"
            : analyzed.note,
      chars: garbled ? 0 : text.length,
      words: garbled ? 0 : words,
      left,
      right,
      ...(copyable && copyable.length > 0 ? { copyable } : {}),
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
