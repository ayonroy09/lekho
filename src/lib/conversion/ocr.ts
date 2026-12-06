import type { CopyableHint, TextLine, TextSpan } from "./extract";
import { repairOcrText } from "./ocr-repair";
import { openPdf } from "./pdfjs";
import { cellText, detectTables, tableCellSpans, toDetectedTable, type DetectedTable, type GrayImage, type GridWord, type TableGrid } from "./rules";
import { normalizeUnicodeText, stripLeaders } from "./text";
import type { PSM } from "tesseract.js";

export type Progress = (message: string, ratio?: number) => void;

export type OcrPageResult = {
  pageNumber: number;
  lines: TextLine[];
  text: string;
  /** Tesseract's mean confidence for the page, 0-100. */
  confidence: number;
  /** Confidence weighted by how much of the page the pass read. */
  coverage?: number;
  attempts: number;
  /** Tables the paper actually drew, with each recognised word placed in its cell. */
  tables: DetectedTable[];
  /** Rule detection threshold, kept for the fidelity harness. */
  threshold?: number;
};

export type OcrOptions = {
  onProgress?: Progress;
  /** Tries per page when the first pass reads badly. Default 2 (dense uniform block, then auto). */
  attempts?: number;
  /** Copyable fragments & row-band coordinates preserved from the PDF's text layer, keyed by 1-based page number. */
  copyableByPage?: Map<number, CopyableHint[]>;
};

/** 2× scale kept as the default helper baseline for table-overlay unit tests. */
export const RENDER_SCALE = 2;
/** 3× A4 (~216 dpi) with gentle contrast empirically beats 144 dpi on thin Bangla matras and @ signs. */
export const SCAN_SCALE = 3;
/** PSM 11: text in no particular order, which is how a table crop should be read. */
const SPARSE_TEXT = 11 as unknown as PSM;
const BENGALI = /[\u0980-\u09FF]/;
/** Below this the page is treated as a miss and read again with other settings. */
const MIN_CONFIDENCE = 62;
const MIN_BENGALI_RATIO = 0.55;

/** Assets ship with the site so OCR works on a locked-down network instead of reaching for a CDN. */
export function ocrAssetPath(dir: "tessdata" | "tesseract"): string {
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return `${base}/${dir}`;
}

type Worker = Awaited<ReturnType<typeof import("tesseract.js").createWorker>>;

async function createOcrWorker(): Promise<Worker> {
  const { createWorker } = await import("tesseract.js");
  const core = ocrAssetPath("tesseract");
  return createWorker(["ben", "eng"], 1, {
    langPath: ocrAssetPath("tessdata"),
    workerPath: `${core}/worker.min.js`,
    corePath: core,
    cacheMethod: "none",
    gzip: false,
  });
}

/** Passes tried in order: normal page segmentation, then dense single-column pages. */
export const PASSES: Array<{ options: Record<string, string> }> = [
  { options: { tessedit_pageseg_mode: "3", preserve_interword_spaces: "1" } },
  { options: { tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" } },
  { options: { tessedit_pageseg_mode: "4" } },
];

export function pageScore(text: string, confidence: number) {
  const bengali = (text.match(/[\u0980-\u09FF]/g) ?? []).length;
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  const letters = bengali + latin;
  const bengaliRatio = letters === 0 ? 0 : bengali / letters;
  const good = confidence >= MIN_CONFIDENCE && (bengali === 0 || bengaliRatio >= MIN_BENGALI_RATIO);
  // A pass that finds a few more characters at the same confidence has read more of the page; one
  // confident line is not a better page than twenty. Confidence still leads, length breaks the tie.
  const coverage = confidence * Math.sqrt(Math.max(1, bengali + latin));
  return { confidence, bengaliRatio, good, coverage };
}

/**
 * Reads pages with Tesseract's bundled Bengali and English models. A page that comes back with low
 * confidence or mostly Latin letters where Bengali is expected is read again with a different
 * segmentation mode, and the better attempt wins. Runs entirely in the browser: no upload.
 */
function buildOcrText(lines: TextLine[], tables: DetectedTable[], pageHeight: number): string {
  if (tables.length === 0) return repairOcrText(normalizeUnicodeText(lines.map((line) => line.text).join("\n")));
  const bands = tables
    .filter((table) => table.cells.some((cell) => cell.text))
    .map((table) => {
      const rows = Array.from({ length: table.rows }, () => Array.from({ length: table.cols }, () => ""));
      for (const cell of table.cells) {
        if (cell.row < rows.length && cell.col < table.cols) rows[cell.row][cell.col] = cell.text;
      }
      const linesText = rows
        .map((row) => row.filter((cell) => cell.trim().length > 0).join("  |  "))
        .filter((rowText) => rowText.length > 0);
      return {
        top: pageHeight - table.y0,
        bottom: pageHeight - table.y1,
        y: pageHeight - table.y0,
        text: linesText.join("\n"),
      };
    });
  const items: Array<{ y: number; text: string }> = lines
    .filter((line) => !bands.some((band) => line.y > band.bottom - 2 && line.y < band.top + 2))
    .map((line) => ({ y: line.y, text: line.text }));
  for (const band of bands) {
    if (band.text) items.push({ y: band.y, text: band.text });
  }
  items.sort((a, b) => b.y - a.y);
  return repairOcrText(normalizeUnicodeText(items.map((item) => item.text).join("\n")));
}

/** Boosts faint gray scan contrast to crisp ink on clean white paper without aliasing strokes. */
function enhanceCanvasForOcr(source: HTMLCanvasElement): HTMLCanvasElement {
  if (source.width <= 0 || source.height <= 0) return source;
  const enhanced = document.createElement("canvas");
  enhanced.width = source.width;
  enhanced.height = source.height;
  const context = enhanced.getContext("2d", { willReadFrequently: true });
  if (!context) {
    enhanced.width = 0;
    enhanced.height = 0;
    return source;
  }
  context.drawImage(source, 0, 0);
  const image = context.getImageData(0, 0, enhanced.width, enhanced.height);
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    // Gentle stretch (28..218) keeps thin matra stems and "@" glyphs intact without blowing out paper texture.
    const stretched = lum >= 218 ? 255 : lum <= 28 ? 0 : Math.round(((lum - 28) / 190) * 255);
    data[i] = stretched;
    data[i + 1] = stretched;
    data[i + 2] = stretched;
    data[i + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return enhanced;
}

/** Strips continuous thin horizontal hyperlink underlines while preserving descending stems. */
function stripCellUnderline(context: CanvasRenderingContext2D, width: number, height: number): void {
  const image = context.getImageData(0, 0, width, height);
  const { data } = image;
  let minY = height;
  let maxY = 0;
  let minX = width;
  let maxX = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4] < 165) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
  }
  const spanW = maxX - minX + 1;
  const spanH = maxY - minY + 1;
  if (spanW <= 40 || spanH <= 12) return;
  const startRow = minY + Math.floor(spanH * 0.80);
  const underlineRows: number[] = [];
  for (let y = startRow; y <= maxY; y += 1) {
    let dark = 0;
    for (let x = minX; x <= maxX; x += 1) {
      if (data[(y * width + x) * 4] < 155) dark += 1;
    }
    if (dark >= spanW * 0.65) underlineRows.push(y);
  }
  if (underlineRows.length >= 1 && underlineRows.length <= Math.max(3, Math.round(spanH * 0.1))) {
    const topU = underlineRows[0];
    const botU = underlineRows[underlineRows.length - 1];
    for (let x = minX; x <= maxX; x += 1) {
      const aboveDark = topU >= 2 && data[((topU - 2) * width + x) * 4] < 150;
      const belowDark = botU + 2 < height && data[((botU + 2) * width + x) * 4] < 150;
      if (aboveDark && belowDark) continue;
      for (const y of underlineRows) {
        const at = (y * width + x) * 4;
        data[at] = 255;
        data[at + 1] = 255;
        data[at + 2] = 255;
      }
    }
    context.putImageData(image, 0, 0);
  }
}

/** Scores an email cell candidate so a single-@ clean address beats multi-@ or symbol noise without favoring underline-inflated length. */
function emailReadScore(text: string): number {
  const atCount = (text.match(/@/g) ?? []).length;
  const letters = Math.min((text.match(/[A-Za-z]/g) ?? []).length, 14);
  const bn = (text.match(/[\u0980-\u09FF]/g) ?? []).length;
  const junk = (text.match(/[%*#?]/g) ?? []).length + (/^[0-9]{4,}/.test(text) ? 5 : 0);
  const hasAt = atCount === 1 ? 24 : atCount > 1 ? -15 : 0;
  const hasDot = /\.[a-z]{2,}/i.test(text) ? 10 : 0;
  return hasAt + hasDot + letters - bn * 3 - junk * 6;
}

/**
 * Crops every cell of each detected table inside its black rules onto a padded white background
 * (with gentle grayscale contrast and underline suppression) without breaking multi-lang LSTM.
 */
async function recognizeTablesByCell(
  canvas: HTMLCanvasElement,
  grids: TableGrid[],
  pageData: unknown,
  worker: OcrWorker,
  pixelScale = RENDER_SCALE,
): Promise<DetectedTable[]> {
  if (grids.length === 0) return [];
  const results: DetectedTable[] = [];
  const toPoints = (value: number) => value / pixelScale;
  try {
    for (const grid of grids) {
      const spans = tableCellSpans(grid, pixelScale);
      const rowHeights = grid.rows.slice(1).map((edge, i) => edge - grid.rows[i]).sort((a, b) => a - b);
      const medianRowHeight = rowHeights[Math.floor(rowHeights.length / 2)] ?? 32;

      const readOneCell = async (
        span: (typeof spans)[number],
        removeUnderline: boolean,
        emailMode: boolean,
      ): Promise<string> => {
        const insetX = Math.max(2, Math.round(pixelScale));
        const insetY = Math.max(2, Math.round(pixelScale));
        const rawX0 = Math.max(0, Math.round(grid.cols[span.col]) + insetX);
        const rawX1 = Math.min(canvas.width, Math.round(grid.cols[span.col + span.colSpan]) - insetX);
        const rawY0 = Math.max(0, Math.round(grid.rows[span.row]) + insetY);
        const rawY1 = Math.min(canvas.height, Math.round(grid.rows[span.row + span.rowSpan]) - insetY);
        const srcW = rawX1 - rawX0;
        const srcH = rawY1 - rawY0;
        if (srcW < 8 || srcH < 8) return "";
        const scale = pixelScale >= 3 ? (emailMode ? 2.2 : 1.75) : (emailMode ? 3 : 2.5);
        const pad = 18;
        const crop = document.createElement("canvas");
        crop.width = Math.round(srcW * scale) + pad * 2;
        crop.height = Math.round(srcH * scale) + pad * 2;
        try {
          const ctx = crop.getContext("2d", { willReadFrequently: true });
          if (!ctx) return "";
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, crop.width, crop.height);
          ctx.imageSmoothingEnabled = true;
          ctx.filter = emailMode ? "grayscale(1) contrast(1.38)" : "grayscale(1) contrast(1.32)";
          ctx.drawImage(canvas, rawX0, rawY0, srcW, srcH, pad, pad, Math.round(srcW * scale), Math.round(srcH * scale));
          ctx.filter = "none";
          if (removeUnderline) stripCellUnderline(ctx, crop.width, crop.height);
          const singleLine = span.rowSpan === 1 && srcH <= Math.max(medianRowHeight * 1.45, 34 * pixelScale * 0.7);
          await worker.setParameters({
            tessedit_pageseg_mode: (singleLine ? 7 : 6) as never,
            preserve_interword_spaces: "1",
          });
          const { data } = await worker.recognize(crop, {}, { blocks: true });
          const rawTokens = toWords(data).map((word) => word.text);
          const fallback = (data.text ?? "").replace(/\s+/g, " ").trim();
          return repairOcrText(rawTokens.length > 0 ? cellText(rawTokens) : fallback)
            .replace(/^[\s|¦│┃[]+/g, "")
            .replace(/[\s|¦│┃—–_]+$/g, "")
            .trim();
        } finally {
          crop.width = 0;
          crop.height = 0;
        }
      };

      const initial: Array<{ span: (typeof spans)[number]; text: string }> = [];
      for (const span of spans) {
        initial.push({ span, text: await readOneCell(span, false, false) });
      }
      const emailCols = new Set<number>();
      for (const entry of initial) {
        if (entry.span.row === 0 && /(?:মেইল|mail|web|url)/i.test(entry.text)) {
          emailCols.add(entry.span.col);
        } else if (entry.span.row > 0 && /@|\.(?:gov|com|org|bd)\b/i.test(entry.text)) {
          emailCols.add(entry.span.col);
        }
      }
      const pageWords = toWords(pageData);
      const pageCellText = (span: (typeof spans)[number]): string => {
        const x0 = grid.cols[span.col];
        const x1 = grid.cols[span.col + span.colSpan];
        const y0 = grid.rows[span.row];
        const y1 = grid.rows[span.row + span.rowSpan];
        const tokens = pageWords
          .filter((w) => {
            const cx = (w.x0 + w.x1) / 2;
            const cy = (w.top + w.bottom) / 2;
            return cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1;
          })
          .sort((a, b) => a.x0 - b.x0)
          .map((w) => w.text);
        return repairOcrText(cellText(tokens));
      };
      const cells = [];
      for (const entry of initial) {
        if (entry.span.row > 0 && emailCols.has(entry.span.col)) {
          // Always re-read email cells with underline stripping so hyperlink underlines cannot sever descenders (g, j, p, y).
          const retry = await readOneCell(entry.span, true, true);
          const fullPage = pageCellText(entry.span);
          let bestText = emailReadScore(retry) > emailReadScore(entry.text) ? retry : entry.text;
          if (/@/.test(fullPage) && emailReadScore(fullPage) >= emailReadScore(bestText)) {
            bestText = fullPage;
          }
          cells.push({ ...entry.span, text: bestText });
        } else {
          cells.push({ ...entry.span, text: entry.text });
        }
      }
      results.push({
        x0: toPoints(grid.x0),
        y0: toPoints(grid.y0),
        x1: toPoints(grid.x1),
        y1: toPoints(grid.y1),
        widths: grid.cols.slice(1).map((edge, i) => toPoints(edge - grid.cols[i])),
        cells,
        rows: grid.rows.length - 1,
        cols: grid.cols.length - 1,
      });
    }
  } finally {
    await worker.setParameters(PASSES[0].options);
  }
  if (results.length > 0) return results;
  return tablesFromWords(grids, toWords(pageData));
}

export async function ocrPages(
  bytes: Uint8Array,
  pageNumbers: number[],
  options: OcrOptions = {},
): Promise<OcrPageResult[]> {
  if (pageNumbers.length === 0) return [];
  const progress = options.onProgress ?? (() => {});
  const maxAttempts = Math.max(1, Math.min(PASSES.length, options.attempts ?? 2));
  const pdf = await openPdf(bytes);
  progress("OCR ইঞ্জিন প্রস্তুত হচ্ছে", 0.02);
  const worker = await createOcrWorker();

  const results: OcrPageResult[] = [];
  const scale = SCAN_SCALE;
  const passOrder = [1, 0, 2];
  try {
    for (const [index, pageNumber] of pageNumbers.entries()) {
      progress(`পাতা ${pageNumber} পড়া হচ্ছে`, 0.05 + (index / pageNumbers.length) * 0.9);
      const canvas = await renderPage(pdf, pageNumber, scale);
      const enhanced = enhanceCanvasForOcr(canvas);
      const pageHeight = canvas.height / scale;
      const grids = detectTables(grayFromCanvas(canvas), scale);
      const hints = options.copyableByPage?.get(pageNumber) ?? [];
      let best: OcrPageResult | null = null;
      const readings: OcrPageResult[] = [];
      const raws: unknown[] = [];
      try {
        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
          const passIndex = passOrder[attempt] ?? attempt;
          await worker.setParameters(PASSES[passIndex].options);
          const { data } = await worker.recognize(enhanced, {}, { blocks: true });
          const lines = toLines(data, enhanced.height, enhanced.width, scale).map((line) => ({
            ...line,
            text: repairOcrText(line.text),
            spans: line.spans.map((span) => ({ ...span, text: repairOcrText(span.text) })),
            cells: line.cells.map((cell) => ({ ...cell, text: repairOcrText(cell.text) })),
          }));
          const text = repairOcrText(normalizeUnicodeText(lines.map((line) => line.text).join("\n")));
          const score = pageScore(text, Math.round(data.confidence ?? 0));
          const coverage = score.coverage ?? 0;
          const better =
            !best ||
            coverage > (best.coverage ?? 0) * 1.03 ||
            (coverage >= (best.coverage ?? 0) * 0.97 && score.confidence > best.confidence);
          const reading: OcrPageResult = {
            pageNumber,
            lines,
            text,
            confidence: score.confidence,
            coverage: score.coverage,
            attempts: attempt + 1,
            tables: [],
          };
          readings.push(reading);
          raws.push(data);
          if (better) best = reading;
        }
        if (best) {
          const bestIndex = readings.indexOf(best);
          const tables =
            grids.length > 0 ? await recognizeTablesByCell(canvas, grids, raws[bestIndex], worker, scale) : [];
          best = { ...best, tables };

          const missed = readings.filter((_, other) => other !== bestIndex).flatMap((reading) => reading.lines);
          if (missed.length > 0) {
            const lines = mergeLines(best.lines, missed);
            if (lines.length !== best.lines.length) {
              best = { ...best, lines };
            }
          }

          const masked = maskLeaders(enhanced, best.lines, scale);
          if (masked && masked.width > 0 && masked.height > 0) {
            let reread: Awaited<ReturnType<OcrWorker["recognize"]>>;
            try {
              await worker.setParameters(PASSES[1].options);
              reread = await worker.recognize(masked, {}, { blocks: true });
              await worker.setParameters(PASSES[0].options);
            } finally {
              masked.width = 0;
              masked.height = 0;
            }
            const lines = preferMaskedLines(best.lines, toLines(reread.data, enhanced.height, enhanced.width, scale));
            if (lines !== best.lines) {
              best = { ...best, lines };
            }
          }

          if (needsLowerBand(best.lines, pageHeight)) {
            const extra = await readLowerBand(enhanced, best.lines, worker, scale);
            if (extra.length > 0) {
              const lines = mergeLines(
                best.lines,
                extra.map((line) => ({ ...line, text: repairOcrText(line.text) })),
              );
              best = { ...best, lines };
            }
          }

          const recovered: TextLine[] = [];
          for (const band of findGapBands(best.lines, pageHeight)) {
            const read = await readGapBand(enhanced, band, worker, scale);
            recovered.push(...holeLines(band, read));
          }
          if (recovered.length > 0) {
            const lines = mergeLines(
              best.lines,
              recovered.map((line) => ({ ...line, text: repairOcrText(line.text) })),
            );
            best = { ...best, lines };
          }

          if (hints.length > 0) {
            const bandLines = await readMissedHintBands(canvas, best.lines, hints, worker, scale);
            if (bandLines.length > 0) {
              best = {
                ...best,
                lines: mergeLines(
                  best.lines,
                  bandLines.map((line) => ({ ...line, text: repairOcrText(line.text) })),
                ),
              };
            }
            const fused = mergeCopyableHints(best.lines, hints);
            if (fused !== best.lines) {
              best = { ...best, lines: fused };
            }
          }

          const emailFixed = await repairEmailLines(canvas, best.lines, worker, scale);
          if (emailFixed !== best.lines) {
            best = { ...best, lines: emailFixed };
          }

          const texts = best.lines.map((line) => line.text);
          const numbered = repairOcrText(texts.join("\n")).split("\n");
          if (numbered.length === texts.length) {
            const updatedLines = best.lines
              .map((line, at) => ({ ...line, text: normalizeUnicodeText(numbered[at]) }))
              .filter((line) => line.text.length > 0);
            best = { ...best, lines: updatedLines };
          }

          best = { ...best, text: buildOcrText(best.lines, best.tables, pageHeight) };
          results.push(best);
        }
      } finally {
        if (enhanced !== canvas) {
          enhanced.width = 0;
          enhanced.height = 0;
        }
        canvas.width = 0;
        canvas.height = 0;
      }
    }
  } finally {
    await worker.terminate();
  }
  return results;
}

const LEADER_INK = 160;

/** Bengali letters stand in for "real text" when a mixed Bengali/Latin line has to be judged. */
function bengaliLetters(text: string): number {
  return (text.match(/[\u0980-\u09FF]/g) ?? []).length;
}

/** A line where Latin glyph fragments sit inside Bengali print: the pass lost the entry. */
function looksBroken(text: string): boolean {
  const latin = (text.match(/[A-Za-z]{2,}/g) ?? []).length;
  return latin >= 2 || (latin >= 1 && bengaliLetters(text) < 14);
}

/** The list number a line starts with, in ASCII digits, so ১২ and "12" compare equal. */
function entryNumber(text: string): string | null {
  // A scan often prints the list's separator as a comma: "২১, অধ্যক্ষ…".
  const match = /^\s*([০-৯0-9]{1,2})\s*[।.),]\s*\S/.exec(text);
  return match ? match[1].replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit))) : null;
}

/** A line's text without its list number, so two readings of one entry compare equal. */
function lineBody(text: string): string {
  return text.replace(/^\s*[০-৯0-9]{1,2}\s*[।.)]?\s+/, "").replace(/\s+/g, " ").trim();
}

/**
 * Dotted leaders are printed in the same ink as the text, so no threshold separates them. A dot is
 * only 1–3 pixels tall where a letter stroke is taller, so a run of columns holding nothing taller
 * than that, 24 px or longer and starting right after text, is a leader. Blanking those columns
 * leaves the entry behind them readable on its own.
 */
export function maskLeaders(canvas: HTMLCanvasElement, lines: TextLine[], scale = RENDER_SCALE): HTMLCanvasElement | null {
  if (canvas.width <= 0 || canvas.height <= 0) return null;
  const masked = document.createElement("canvas");
  masked.width = canvas.width;
  masked.height = canvas.height;
  const context = masked.getContext("2d", { willReadFrequently: true });
  if (!context) {
    masked.width = 0;
    masked.height = 0;
    return null;
  }
  context.drawImage(canvas, 0, 0);
  const image = context.getImageData(0, 0, masked.width, masked.height);
  const { data, width, height } = image;
  let runs = 0;
  const maxDotHeight = Math.max(3, Math.round(scale * 1.5));
  const minRun = Math.round(12 * scale);
  const minDots = Math.round(3 * scale);
  const lookBehind = Math.round(6 * scale);
  for (const line of lines) {
    const top = Math.max(0, Math.round(height - (line.y + line.size) * scale) - 2);
    const bottom = Math.min(height - 1, Math.round(height - line.y * scale) + 2);
    if (bottom - top < 4) continue;
    const tall: number[] = [];
    for (let x = 0; x < width; x += 1) {
      let longest = 0;
      let current = 0;
      for (let y = top; y <= bottom; y += 1) {
        if (data[(y * width + x) * 4] < LEADER_INK) {
          current += 1;
          if (current > longest) longest = current;
        } else {
          current = 0;
        }
      }
      tall.push(longest);
    }
    for (let start = 0; start < tall.length; ) {
      if (tall[start] > maxDotHeight) {
        start += 1;
        continue;
      }
      let end = start;
      while (end < tall.length && tall[end] <= maxDotHeight) end += 1;
      let dots = 0;
      for (let x = start; x < end; x += 1) if (tall[x] >= 1) dots += 1;
      let afterText = false;
      for (let x = Math.max(0, start - lookBehind); x < start; x += 1) if (tall[x] > maxDotHeight) afterText = true;
      if (end - start >= minRun && dots >= minDots && afterText) {
        for (let x = start; x < end; x += 1) {
          for (let y = top; y <= bottom; y += 1) {
            const at = (y * width + x) * 4;
            data[at] = 255;
            data[at + 1] = 255;
            data[at + 2] = 255;
          }
        }
        runs += 1;
      }
      start = end;
    }
  }
  if (runs === 0) {
    masked.width = 0;
    masked.height = 0;
    return null;
  }
  context.putImageData(image, 0, 0);
  return masked;
}

/**
 * Reads the page again with its leaders blanked and keeps whatever that reading gets right: a
 * broken line is replaced by the masked reading at the same height when that one has more Bengali
 * text, and entries the leaders swallowed whole are added back.
 */
export function preferMaskedLines(base: TextLine[], masked: TextLine[]): TextLine[] {
  if (masked.length === 0 || base.length === 0) return base;
  const out = [...base];
  // On a list page nearly every entry ends with ";" or "।"; an entry that stops mid-word was cut
  // short by its leader even when no Latin letters leaked into it.
  const punctuated = base.filter((line) => /[;।:.]\s*$/.test(line.text)).length * 2 >= base.length;
  // An entry the first pass read cleanly keeps its number: a masked line carrying that number is
  // that entry, so handing the same text to its neighbour would print the entry twice.
  const settled = new Set<string>();
  for (const line of base) {
    const number = entryNumber(line.text);
    if (number !== null && !looksBroken(line.text) && /[;।.]\s*$/.test(line.text)) settled.add(number);
  }
  // A clean line whose number the first pass lost still owns its text; a masked copy of it is the
  // same printed entry and must not be pasted onto the fragment beside it.
  const printed = base
    .filter((line) => !looksBroken(line.text) && /[;।.]\s*$/.test(line.text))
    .map((line) => lineBody(line.text));
  const alreadyPrinted = (text: string) => {
    const body = lineBody(text);
    return body.length >= 12 && printed.some((seen) => seen === body || seen.startsWith(`${body} `));
  };
  // One masked reading belongs to exactly one first-pass line: pair closest first, and never across
  // an entry number, so a broken line cannot take the entry printed just above or below it.
  const pairs: { at: number; index: number; gap: number }[] = [];
  out.forEach((line, at) => {
    const endsClean = /[;।.]\s*$/.test(line.text);
    if (!looksBroken(line.text) && !(punctuated && !endsClean)) return;
    const number = entryNumber(line.text);
    masked.forEach((reading, index) => {
      const gap = Math.abs(reading.y - line.y);
      if (gap > Math.max(9, line.size * 1.8)) return;
      const reads = entryNumber(reading.text);
      if (number !== null && reads !== null && reads !== number) return;
      if (reads !== null && settled.has(reads)) return;
      if (alreadyPrinted(reading.text)) return;
      pairs.push({ at, index, gap });
    });
  });
  pairs.sort((left, right) => left.gap - right.gap);
  const done = new Set<number>();
  const claimed = new Set<number>();
  for (const { at, index } of pairs) {
    if (done.has(at) || claimed.has(index)) continue;
    const line = base[at];
    const reading = masked[index];
    const endsClean = /[;।.]\s*$/.test(line.text);
    const longer = bengaliLetters(reading.text) > bengaliLetters(line.text) + 3;
    const completed = !endsClean && /[;।.]\s*$/.test(reading.text) && bengaliLetters(reading.text) >= bengaliLetters(line.text) - 2;
    // ", খন" — a leader's first dots read as a short stray word after the last comma.
    const junkTail = !endsClean && /,\s*\S{1,3}\s*$/u.test(line.text) && !/,\s*\S{1,3}\s*$/u.test(reading.text);
    if (!longer && !completed && !junkTail) continue;
    done.add(at);
    claimed.add(index);
    out[at] = { ...line, text: repairOcrText(reading.text), cells: [] };
  }
  // Whole entries the leaders swallowed: a numbered masked line that no first-pass line sits on.
  masked.forEach((reading, index) => {
    if (claimed.has(index) || !LIST_ENTRY.test(reading.text)) return;
    if (base.some((line) => Math.abs(line.y - reading.y) <= Math.max(9, reading.size * 1.4))) return;
    const number = entryNumber(reading.text);
    if (number !== null && settled.has(number)) return;
    out.push({ ...reading, text: repairOcrText(reading.text), cells: [] });
  });
  // On a Bengali page, a narrow line with no Bengali and no digits is what is left of a dotted
  // leader the mask could not reach ("ys Pee roy"). It is not a line of the document.
  const bengaliLines = base.filter((line) => bengaliLetters(line.text) > 0).length;
  const bengaliPage = bengaliLines > 0 && bengaliLines * 2 >= base.length;
  const leaderJunk = (line: TextLine) =>
    bengaliPage &&
    bengaliLetters(line.text) === 0 &&
    !/[0-9০-৯]/.test(line.text) &&
    line.text.trim().split(/\s+/).length <= 4 &&
    line.x1 - line.x0 < 60;
  const kept = out.filter((line) => !leaderJunk(line));
  // One printed entry, read twice at nearly the same place: keep the better reading only. Entries
  // in different columns have no side-by-side overlap and stay separate.
  const survivors: TextLine[] = [];
  for (const line of kept.sort((left, right) => right.y - left.y)) {
    const number = entryNumber(line.text);
    const twin = number === null ? -1 : survivors.findIndex((other) => {
      if (entryNumber(other.text) !== number) return false;
      if (Math.abs(other.y - line.y) > Math.max(18, line.size * 2.4)) return false;
      const overlap = Math.min(other.x1, line.x1) - Math.max(other.x0, line.x0);
      return overlap >= Math.min(other.x1 - other.x0, line.x1 - line.x0) * 0.5;
    });
    if (twin < 0) survivors.push(line);
    else survivors[twin] = better(survivors[twin], line);
  }
  if (survivors.length === base.length && survivors.every((line) => base.includes(line))) return base;
  return survivors;
}

/** The better of two readings of one entry: it ends where the entry ends, then carries less Latin. */
function better(a: TextLine, b: TextLine): TextLine {
  const score = (line: TextLine) =>
    (/[;।.]\s*$/.test(line.text) ? 1000 : 0) +
    bengaliLetters(line.text) -
    (line.text.match(/[A-Za-z]{2,}/g) ?? []).length * 40;
  return score(b) > score(a) ? b : a;
}

/**
 * True when the last read line sits far above the page's bottom edge, the signature of an OCR pass
 * that gave up on faint print (page two of a memo often fades halfway down).
 */
export function needsLowerBand(lines: TextLine[], pageHeight: number): boolean {
  if (lines.length === 0 || pageHeight <= 0) return false;
  const lowest = Math.min(...lines.map((line) => line.y));
  return lowest > pageHeight * 0.18;
}

function sameBengaliContent(a: string, b: string): boolean {
  const lettersA = a.replace(/[^\u0980-\u09FFa-zA-Z0-9০-৯]/g, "");
  const lettersB = b.replace(/[^\u0980-\u09FFa-zA-Z0-9০-৯]/g, "");
  if (lettersA.length < 10 || lettersB.length < 10) return false;
  if (lettersA === lettersB || lettersA.includes(lettersB) || lettersB.includes(lettersA)) return true;
  const minLen = Math.min(lettersA.length, lettersB.length);
  const maxLen = Math.max(lettersA.length, lettersB.length);
  if (minLen / maxLen < 0.72) return false;
  const setA = new Set<string>();
  for (let i = 0; i < lettersA.length - 1; i += 1) setA.add(lettersA.slice(i, i + 2));
  let hits = 0;
  for (let i = 0; i < lettersB.length - 1; i += 1) if (setA.has(lettersB.slice(i, i + 2))) hits += 1;
  return hits / Math.max(1, lettersB.length - 1) >= 0.68;
}

/** Joins a second read of the page's lower band, dropping lines the first pass already had. */
export function mergeLines(first: TextLine[], extra: TextLine[]): TextLine[] {
  const seen = new Set(first.map((line) => line.text.replace(/\s+/g, " ").trim()));
  const merged = [...first];
  for (const line of extra) {
    const key = line.text.replace(/\s+/g, " ").trim();
    if (!key || seen.has(key)) continue;
    const same = merged.findIndex((item) => {
      if (samePlace(item, line)) return true;
      const yGap = Math.abs(item.y - line.y);
      const bandTol = Math.max(6, Math.min(12, Math.max(item.size || 10, line.size || 10) * 0.85));
      if (yGap <= bandTol && sameBengaliContent(item.text, line.text)) return true;
      return false;
    });
    if (same >= 0) {
      if (entryNumber(merged[same].text) === null && entryNumber(line.text) !== null && samePlace(merged[same], line)) {
        merged[same] = line;
        seen.add(key);
      }
      continue;
    }
    seen.add(key);
    merged.push(line);
  }
  return merged.sort((left, right) => right.y - left.y);
}

/**
 * True when two readings name the same printed line. Line spacing on these documents is at least a
 * full point size, so anything within ~0.5 of the font size is the same line; the horizontal
 * overlap keeps two neighbouring table cells from collapsing into one.
 */
function samePlace(left: TextLine, right: TextLine): boolean {
  const tolerance = Math.max(4, Math.min(7, Math.max(left.size || 10, right.size || 10) * 0.48));
  if (Math.abs(left.y - right.y) > tolerance) return false;
  const overlap = Math.min(left.x1, right.x1) - Math.max(left.x0, right.x0);
  const narrower = Math.min(left.x1 - left.x0, right.x1 - right.x0);
  return overlap > 0 && (narrower <= 0 || overlap >= narrower * 0.3);
}

type OcrWorker = Awaited<ReturnType<typeof createOcrWorker>>;

async function readLowerBand(
  canvas: HTMLCanvasElement,
  lines: TextLine[],
  worker: OcrWorker,
  scale = RENDER_SCALE,
): Promise<TextLine[]> {
  if (canvas.width <= 0 || canvas.height <= 0) return [];
  const lowest = Math.min(...lines.map((line) => line.y));
  const top = Math.max(0, Math.round(canvas.height - (lowest + 8) * scale));
  const height = canvas.height - top;
  if (height < 48) return [];
  const band = document.createElement("canvas");
  band.width = canvas.width;
  band.height = height;
  try {
    const context = band.getContext("2d", { willReadFrequently: true });
    if (!context) return [];
    context.drawImage(canvas, 0, top, canvas.width, height, 0, 0, canvas.width, height);
    await worker.setParameters({ tessedit_pageseg_mode: 6 as never, preserve_interword_spaces: "1" });
    const { data } = await worker.recognize(band, {}, { blocks: true });
    await worker.setParameters(PASSES[0].options);
    const shift = (canvas.height - top - height) / scale;
    return toLines(data, height, canvas.width, scale).map((line) => ({ ...line, y: line.y + shift }));
  } finally {
    band.width = 0;
    band.height = 0;
  }
}

/** One numbered entry of a government distribution list, e.g. "১২. সহকারী পরিচালক…". */
export const LIST_ENTRY = /^\s*[০-৯0-9]{1,2}\s*[।.)]\s*\S/;

const BENGALI_DIGITS = "০১২৩৪৫৬৭৮৯";

export function toBengaliDigits(value: number): string {
  return [...String(value)].map((character) => BENGALI_DIGITS[Number(character)]).join("");
}

/** "২৫" → "25", so a printed number and the number the list requires compare as digits. */
export function bengaliToAscii(digits: string): string {
  return [...digits].map((character) => String(Math.max(0, BENGALI_DIGITS.indexOf(character)))).join("");
}

/**
 * The numbers a numbered list skips between two entries a pass did read: "১০." then "১২." means the
 * hole holds entry ১১. More than four missing entries is a different list, not a hole, so it is left
 * alone rather than filled with guesses.
 */
export function missingEntryNumbers(above: string, below: string): string[] {
  const first = entryNumber(above);
  const last = entryNumber(below);
  if (first === null || last === null) return [];
  const missing = Number(last) - Number(first) - 1;
  if (missing <= 0 || missing > 4) return [];
  return Array.from({ length: missing }, (_, index) => toBengaliDigits(Number(first) + index + 1));
}

/**
 * Gives a recovered line the number the list requires. A crop reads "১৬." for entry ২৬ often enough
 * that the printed number cannot be trusted; the position between two known entries can.
 */
export function renumberEntry(line: TextLine, number: string): TextLine {
  const body = line.text.replace(/^\s*[০-৯0-9]{1,2}\s*[।.),]\s*/, "").trim();
  return { ...line, text: `${number}. ${body}` };
}

/**
 * The entries a hole's re-read actually proves it holds. A crop sees the ends of its neighbours, so
 * only a line whose own position falls between them counts; a line with a handful of letters is a
 * fragment of a leader, not an entry. A numbered hole must yield exactly the entries it is missing —
 * one line for a two-entry hole could be either, so nothing is guessed.
 */
export function holeLines(band: GapBand, read: TextLine[]): TextLine[] {
  const expected = missingEntryNumbers(band.above.text, band.below.text);
  // A hole sits between two entries of one list, so its lines take their size from those entries.
  // A crop drawn at four times the page can report a double-height box, which would turn the entry
  // into a heading and join it to its neighbour in the Word file.
  const listSize = Math.max(7, Math.min(band.above.size, band.below.size));
  // A crop run in sparse mode sometimes chains two printed entries into one line; the next entry's
  // number inside the text is where the paper broke the line.
  const split: TextLine[] = [];
  for (const line of read) {
    if (!LIST_ENTRY.test(line.text)) {
      split.push(line);
      continue;
    }
    // The break is at a space, never inside a number: "১৬." must not split into "১" and "৬.".
    const parts = line.text.split(/\s+(?=[০-৯0-9]{1,2}\s*[।.),]\s+\S)/g).filter((part) => part.trim().length > 0);
    parts.forEach((part, at) => split.push({ ...line, text: part.trim(), y: line.y - at * (line.size || 10) }));
  }
  // A crop that starts on the hole's top edge often prints the first missing entry just above the
  // strictly-inside zone, so numbered matching looks one line either side of the hole.
  const near = split.filter(
    (line) =>
      line.y > band.below.y - line.size * 0.5 &&
      line.y < band.above.y + line.size * 1.5 &&
      bengaliLetters(line.text) >= 8,
  );
  const inside = near.filter(
    (line) => line.y > band.below.y + line.size * 0.5 && line.y < band.above.y - line.size * 0.5,
  );
  if (expected.length === 0) {
    return inside
      .filter((line) => LIST_ENTRY.test(line.text) || bengaliLetters(line.text) >= 16)
      .map((line) => ({ ...line, size: listSize }));
  }
  const placed: TextLine[] = [];
  const left = [...near].sort((first, second) => second.y - first.y);
  // A readable printed number is the strongest evidence: the crop may print ১৬ for ১১, but when it
  // does get ২৫ right, the line belongs in slot ২৫ whatever else the crop failed to read.
  for (const number of expected) {
    const match = left.find((line) => entryNumber(line.text) === String(Number(bengaliToAscii(number))));
    if (match) {
      placed.push(renumberEntry(match, number));
      left.splice(left.indexOf(match), 1);
    }
  }
  // Nothing numbered recognisably: trust position only when the crop produced exactly as many
  // entries as the hole is missing, so no line can land in the wrong slot.
  if (placed.length === 0 && inside.length === expected.length) {
    return [...inside]
      .sort((first, second) => second.y - first.y)
      .map((line, at) => ({ ...renumberEntry(line, expected[at]), size: listSize }));
  }
  return placed
    .map((line) => ({ ...line, size: listSize }))
    .sort((first, second) => second.y - first.y);
}

export type GapBand = {
  top: number;
  height: number;
  /** The entry above the hole and the entry below it, whose numbers say what the hole must hold. */
  above: TextLine;
  below: TextLine;
};

/**
 * Finds the holes in a column of printed text: places where line spacing is much wider than the
 * page's usual spacing, which is where a full-page pass dropped one or more short list entries.
 * Returns crops in page points measured from the top, ready to hand to a canvas.
 */
export function findGapBands(lines: TextLine[], pageHeight: number): GapBand[] {
  if (lines.length < 3 || pageHeight <= 0) return [];
  const ordered = [...lines].sort((left, right) => right.y - left.y);
  const steps = ordered
    .slice(1)
    .map((line, index) => ordered[index].y - line.y)
    .filter((step) => step > 0)
    .sort((left, right) => left - right);
  if (steps.length === 0) return [];
  const spacing = steps[Math.floor(steps.length / 2)];
  const bands: GapBand[] = [];
  for (let index = 1; index < ordered.length; index += 1) {
    const upper = ordered[index - 1];
    const lower = ordered[index];
    const step = upper.y - lower.y;
    const listGap = missingEntryNumbers(upper.text, lower.text).length > 0 && step > spacing * 1.2;
    if ((step < spacing * 1.7 && !listGap) || step > pageHeight * 0.3) continue;
    const from = lower.y + (lower.size || 10) * 1.2;
    const to = upper.y - (upper.size || 10) * 0.2;
    if (to - from < spacing * 0.5) continue;
    bands.push({ top: pageHeight - to, height: to - from, above: upper, below: lower });
  }
  return bands;
}

/**
 * Reads one gap from a cropped, contrast-boosted and doubled copy of the page. Faint 8–9pt print
 * between dotted leaders only becomes readable at that size.
 */
/**
 * Lines read from a crop that was drawn at twice the page's resolution again, so their boxes are
 * twice as large; this puts them back on the page's own scale and into page points.
 */
export function cropLines(data: unknown, cropPixelsTall: number, shift: number, scale = RENDER_SCALE): TextLine[] {
  return toLines(data, cropPixelsTall * 2, 595 * scale * 2, scale).map((line) => ({
    ...line,
    x0: line.x0 / 2,
    x1: line.x1 / 2,
    y: shift + line.y / 2,
    size: Math.max(7, line.size / 2),
    spans: line.spans.map((span) => ({
      ...span,
      x: span.x / 2,
      width: span.width / 2,
      y: shift + span.y / 2,
      size: Math.max(7, span.size / 2),
    })),
    cells: line.cells.map((cell) => ({
      ...cell,
      x0: cell.x0 / 2,
      x1: cell.x1 / 2,
    })),
  }));
}

async function readGapBand(
  canvas: HTMLCanvasElement,
  band: GapBand,
  worker: OcrWorker,
  scale = RENDER_SCALE,
): Promise<TextLine[]> {
  if (canvas.width <= 0 || canvas.height <= 0) return [];
  // A crop cut exactly to the hole leaves Tesseract without ascenders or descenders to work from,
  // and it reads nothing. Half a line of the entries above and below is the context it needs.
  const pad = Math.round(14 * scale);
  const top = Math.max(0, Math.round(band.top * scale) - pad);
  const bottom = Math.min(canvas.height, Math.round((band.top + band.height) * scale) + pad);
  const height = bottom - top;
  if (height < 24) return [];
  const crop = document.createElement("canvas");
  crop.width = canvas.width * 2;
  crop.height = height * 2;
  try {
    const context = crop.getContext("2d", { willReadFrequently: true });
    if (!context) return [];
    context.filter = "grayscale(1) contrast(1.45)";
    context.drawImage(canvas, 0, top, canvas.width, height, 0, 0, crop.width, crop.height);
    const shift = (canvas.height - top - height) / scale;
    // Sparse text keeps a short entry and its printed number as one line instead of letting layout
    // analysis merge it into the entry above; dense mode is the fallback when it finds nothing.
    const reads: Array<{ mode: number; lines: TextLine[] }> = [];
    for (const mode of [11, 6]) {
      await worker.setParameters({ tessedit_pageseg_mode: mode as never, preserve_interword_spaces: "1" });
      const { data } = await worker.recognize(crop, {}, { blocks: true });
      const lines = cropLines(data, height, shift, scale);
      reads.push({ mode, lines });
      if (lines.some((line) => /[\u0980-\u09FF]/.test(line.text))) break;
    }
    await worker.setParameters(PASSES[0].options);
    // An entry whose words are followed by a long dotted leader reads as dots across the full width.
    // Reading the left column alone keeps its words and drops the leader, but only a line that names
    // one of the hole's missing numbers is trusted; anything else is the neighbour's text.
    const expected = missingEntryNumbers(band.above.text, band.below.text);
    const narrowSourceWidth = Math.round(canvas.width * 0.45);
    if (
      expected.length > 0 &&
      narrowSourceWidth > 0 &&
      !reads.some((read) => read.lines.some((line) => /[\u0980-\u09FF]/.test(line.text)))
    ) {
      const narrow = document.createElement("canvas");
      narrow.width = Math.max(1, Math.round(canvas.width * 0.9));
      narrow.height = height * 2;
      try {
        const narrowContext = narrow.getContext("2d", { willReadFrequently: true });
        if (narrowContext) {
          narrowContext.filter = "grayscale(1) contrast(1.45)";
          narrowContext.drawImage(canvas, 0, top, narrowSourceWidth, height, 0, 0, narrow.width, narrow.height);
          for (const mode of [7, 6]) {
            await worker.setParameters({ tessedit_pageseg_mode: mode as never, preserve_interword_spaces: "1" });
            const { data } = await worker.recognize(narrow, {}, { blocks: true });
            const lines = cropLines(data, height, shift, scale).filter((line) =>
              expected.includes(entryNumber(line.text) ?? ""),
            );
            if (lines.some((line) => /[\u0980-\u09FF]/.test(line.text))) {
              reads.push({ mode, lines });
              break;
            }
          }
          await worker.setParameters(PASSES[0].options);
        }
      } finally {
        narrow.width = 0;
        narrow.height = 0;
      }
    }
    return reads[reads.length - 1].lines;
  } finally {
    crop.width = 0;
    crop.height = 0;
  }
}

/**
 * Fuses trustworthy copyable hints extracted from the original PDF text layer into OCR lines:
 * inserts missed clean Unicode lines, restores clean email addresses on labeled lines, and repairs
 * garbled mixed-script acronym tokens (such as "চ139-এ" -> "PDS-এ") at matching coordinates.
 */
export function mergeCopyableHints(lines: TextLine[], hints: CopyableHint[]): TextLine[] {
  if (hints.length === 0) return lines;
  const out = [...lines];
  let changed = false;
  const nearLineIndex = (y: number, size: number) => {
    const tolerance = Math.max(8, size * 0.9);
    let bestIndex = -1;
    let bestDist = Infinity;
    for (let i = 0; i < out.length; i += 1) {
      const dist = Math.abs(out[i].y - y);
      if (dist <= tolerance && dist < bestDist) {
        bestDist = dist;
        bestIndex = i;
      }
    }
    return bestIndex;
  };

  for (const hint of hints) {
    if (hint.kind === "unicode") {
      const idx = nearLineIndex(hint.y, hint.size);
      if (idx < 0) {
        out.push({
          spans: [{ text: hint.text, x: hint.x0, width: Math.max(20, hint.x1 - hint.x0), y: hint.y, size: hint.size, bold: false }],
          cells: [{ text: hint.text, x0: hint.x0, x1: hint.x1 }],
          text: hint.text,
          x0: hint.x0,
          x1: hint.x1,
          y: hint.y,
          size: hint.size,
          bold: false,
          align: "left",
        });
        changed = true;
      } else if (looksBroken(out[idx].text) && bengaliLetters(hint.text) > bengaliLetters(out[idx].text)) {
        out[idx] = { ...out[idx], text: hint.text };
        changed = true;
      }
    } else if (hint.kind === "email") {
      if (out.some((line) => line.text.toLowerCase().includes(hint.text))) continue;
      const idx = nearLineIndex(hint.y, hint.size);
      if (idx >= 0 && EMAIL_LINE.test(out[idx].text) && !EMAIL_ADDRESS.test(out[idx].text)) {
        out[idx] = { ...out[idx], text: replaceEmailInLine(out[idx].text, hint.text) };
        changed = true;
      }
    } else if (hint.kind === "url") {
      const domain = hint.text.replace(/^https?:\/\//i, "");
      if (out.some((line) => line.text.toLowerCase().includes(domain))) continue;
      const idx = nearLineIndex(hint.y, hint.size);
      if (idx < 0) {
        out.push({
          spans: [{ text: hint.text, x: hint.x0, width: Math.max(40, hint.x1 - hint.x0), y: hint.y, size: hint.size, bold: false }],
          cells: [{ text: hint.text, x0: hint.x0, x1: hint.x1 }],
          text: hint.text,
          x0: hint.x0,
          x1: hint.x1,
          y: hint.y,
          size: hint.size,
          bold: false,
          align: "center",
        });
        changed = true;
      }
    } else if (hint.kind === "acronym") {
      const idx = nearLineIndex(hint.y, hint.size);
      if (idx < 0) continue;
      const current = out[idx].text;
      if (new RegExp(`(?<![A-Za-z])${hint.text}(?![A-Za-z])`).test(current)) continue;
      const patched = current.replace(/\S+/g, (word) => {
        const leading = /^([([{'"‘“]+)/.exec(word)?.[1] ?? "";
        const trailing = /((?:[-–—](?:এ|এর|তে|কে|র|সহ|সমূহ))?[)\]}'",;:.!?।’”]*)$/u.exec(word)?.[1] ?? "";
        const core = word.slice(leading.length, trailing ? word.length - trailing.length : undefined);
        if (!core || core.length > 9) return word;
        const mixedGarble =
          /[\u0980-\u09FF][0-9]|[0-9][\u0980-\u09FF]|[A-Za-z][0-9][A-Za-z0-9]*/.test(core) &&
          !/^[০-৯0-9./-]+$/.test(core);
        const nearX =
          out[idx].cells.some(
            (cell) =>
              cell.text.includes(core) &&
              cell.x1 >= hint.x0 - 18 &&
              cell.x0 <= hint.x1 + 18 &&
              (/[0-9A-Za-z]{2,}/.test(core) || mixedGarble),
          ) ?? false;
        if (mixedGarble || nearX) {
          return `${leading}${hint.text}${trailing}`;
        }
        return word;
      });
      if (patched !== current) {
        out[idx] = { ...out[idx], text: patched };
        changed = true;
      }
    }
  }
  return changed ? out : lines;
}

/**
 * Crops any printed text-layer band from the PDF that whole-page OCR missed completely (e.g. an
 * underlined website header), strips underline rules, and re-reads just that strip at 2× crop zoom.
 */
async function readMissedHintBands(
  canvas: HTMLCanvasElement,
  lines: TextLine[],
  hints: CopyableHint[],
  worker: OcrWorker,
  scale = RENDER_SCALE,
): Promise<TextLine[]> {
  if (canvas.width <= 0 || canvas.height <= 0 || hints.length === 0) return [];
  const pageHeight = canvas.height / scale;
  const bandHints = hints.filter(
    (hint) =>
      (hint.kind === "band" || hint.kind === "url" || hint.kind === "email") &&
      hint.y > pageHeight * 0.05 &&
      hint.y < pageHeight * 0.96 &&
      hint.x1 - hint.x0 >= 24 &&
      !lines.some((line) => Math.abs(line.y - hint.y) <= Math.max(9, hint.size * 0.9)),
  );
  if (bandHints.length === 0) return [];

  const groups: Array<{ y: number; size: number }> = [];
  for (const hint of bandHints.sort((a, b) => b.y - a.y)) {
    const prev = groups[groups.length - 1];
    if (prev && Math.abs(prev.y - hint.y) <= 10) {
      prev.size = Math.max(prev.size, hint.size);
    } else {
      groups.push({ y: hint.y, size: hint.size });
    }
    if (groups.length >= 6) break;
  }

  const found: TextLine[] = [];
  for (const band of groups) {
    const pad = Math.round(Math.max(12, band.size * 1.4) * scale);
    const centerPx = canvas.height - band.y * scale;
    const top = Math.max(0, Math.round(centerPx - pad));
    const bottom = Math.min(canvas.height, Math.round(centerPx + pad));
    const height = bottom - top;
    if (height < 12) continue;
    const crop = document.createElement("canvas");
    crop.width = canvas.width * 2;
    crop.height = height * 2;
    try {
      const ctx = crop.getContext("2d", { willReadFrequently: true });
      if (!ctx) continue;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, crop.width, crop.height);
      ctx.imageSmoothingEnabled = true;
      ctx.filter = "grayscale(1) contrast(1.32)";
      ctx.drawImage(canvas, 0, top, canvas.width, height, 0, 0, crop.width, crop.height);
      ctx.filter = "none";
      stripCellUnderline(ctx, crop.width, crop.height);
      await worker.setParameters({ tessedit_pageseg_mode: 6 as never, preserve_interword_spaces: "1" });
      const { data } = await worker.recognize(crop, {}, { blocks: true });
      await worker.setParameters(PASSES[0].options);
      const shift = (canvas.height - top - height) / scale;
      for (const line of cropLines(data, height, shift, scale)) {
        if (Math.abs(line.y - band.y) > Math.max(12, band.size * 1.6)) continue;
        if (bengaliLetters(line.text) >= 3 || /[a-z0-9.-]+\.[a-z]{2,}/i.test(line.text) || EMAIL_ADDRESS.test(line.text)) {
          found.push(line);
        }
      }
    } finally {
      crop.width = 0;
      crop.height = 0;
    }
  }
  return found;
}

const EMAIL_LINE = /(?:^|\s)(?:ই[- ]?মেইল|e-?mail)(?!ে)\s*[:\-–—]/i;
const EMAIL_ADDRESS = /[A-Za-z0-9._%+-]+@[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*(?:\.[A-Za-z0-9]+)*\.[A-Za-z]{2,}/;

/** Keeps the line's label and swaps its ruined tail for an address the line read actually gave. */
export function replaceEmailInLine(text: string, email: string): string {
  const label = /^(.*?(?:ই[- ]?মেইল|e-?mail)\s*[:\-–—]?\s*)/i.exec(text);
  if (!label) return text;
  return `${label[1]}${email.toLowerCase()}`;
}

/**
 * A form's signature block prints "ই-মেইল: info@…", and a full-page pass can return that line as
 * "ই-মেইল-17)07)…". Re-reading just that line at zoomed resolution recovers the address; a line
 * that still has no valid address keeps its original text rather than guessing one.
 */
async function repairEmailLines(
  canvas: HTMLCanvasElement,
  lines: TextLine[],
  worker: OcrWorker,
  scale = RENDER_SCALE,
): Promise<TextLine[]> {
  if (canvas.width <= 0 || canvas.height <= 0) return lines;
  const targets = lines.filter((line) => EMAIL_LINE.test(line.text) && !EMAIL_ADDRESS.test(line.text));
  if (targets.length === 0) return lines;
  const repaired = [...lines];
  let changed = false;
  for (const line of targets) {
    const left = Math.max(0, Math.round(line.x0 * scale) - Math.round(6 * scale));
    const right = Math.min(canvas.width, Math.round(line.x1 * scale) + Math.round(16 * scale));
    const top = Math.max(0, Math.round(canvas.height - (line.y + line.size * 1.8) * scale));
    const bottom = Math.min(canvas.height, Math.round(canvas.height - (line.y - line.size * 0.9) * scale));
    const width = right - left;
    const height = bottom - top;
    if (width < 20 || height < 8) continue;
    const up = scale >= 3 ? 2.2 : 3;
    const pad = 20;
    const crop = document.createElement("canvas");
    crop.width = Math.round(width * up) + pad * 2;
    crop.height = Math.round(height * up) + pad * 2;
    try {
      const context = crop.getContext("2d", { willReadFrequently: true });
      if (!context) continue;
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, crop.width, crop.height);
      context.imageSmoothingEnabled = true;
      context.filter = "grayscale(1) contrast(1.32)";
      context.drawImage(canvas, left, top, width, height, pad, pad, Math.round(width * up), Math.round(height * up));
      context.filter = "none";
      stripCellUnderline(context, crop.width, crop.height);
      await worker.setParameters({ tessedit_pageseg_mode: 7 as never, preserve_interword_spaces: "1" });
      const { data } = await worker.recognize(crop, {}, { blocks: true });
      await worker.setParameters(PASSES[0].options);
      const rawText = (data.text ?? "").replace(/\s*@\s*/g, "@").replace(/\s*\.\s*/g, ".");
      let found = EMAIL_ADDRESS.exec(rawText)?.[0];
      if (!found && width > 60) {
        // Re-crop starting just past "ই-মেইল" across several offsets/contrast profiles without slicing into the address.
        for (const frac of [0.16, 0.24]) {
          if (found) break;
          const skip = Math.min(Math.round(width * frac), Math.round(28 * scale));
          if (width - skip < 24) continue;
          const tailCrop = document.createElement("canvas");
          tailCrop.width = Math.max(20, Math.round((width - skip) * up) + pad * 2);
          tailCrop.height = crop.height;
          try {
            const tctx = tailCrop.getContext("2d", { willReadFrequently: true });
            if (tctx) {
              tctx.fillStyle = "#ffffff";
              tctx.fillRect(0, 0, tailCrop.width, tailCrop.height);
              tctx.imageSmoothingEnabled = true;
              tctx.filter = "grayscale(1) contrast(1.35)";
              tctx.drawImage(
                canvas,
                left + skip,
                top,
                width - skip,
                height,
                pad,
                pad,
                Math.round((width - skip) * up),
                Math.round(height * up),
              );
              tctx.filter = "none";
              stripCellUnderline(tctx, tailCrop.width, tailCrop.height);
              await worker.setParameters({ tessedit_pageseg_mode: 7 as never, preserve_interword_spaces: "1" });
              const tailRead = await worker.recognize(tailCrop, {}, { blocks: true });
              await worker.setParameters(PASSES[0].options);
              const tailRaw = (tailRead.data.text ?? "").replace(/\s*@\s*/g, "@").replace(/\s*\.\s*/g, ".");
              found = EMAIL_ADDRESS.exec(tailRaw)?.[0];
            }
          } finally {
            tailCrop.width = 0;
            tailCrop.height = 0;
          }
        }
      }
      if (!found) continue;
      const index = lines.indexOf(line);
      if (index < 0) continue;
      repaired[index] = { ...line, text: replaceEmailInLine(line.text, found) };
      changed = true;
    } finally {
      crop.width = 0;
      crop.height = 0;
    }
  }
  return changed ? repaired : lines;
}

type PdfDocument = Awaited<ReturnType<typeof openPdf>>;

export async function renderPage(pdf: PdfDocument, pageNumber: number, scale = RENDER_SCALE): Promise<HTMLCanvasElement> {
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas is unavailable in this browser.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: context, viewport }).promise;
  return canvas;
}

/** One-page read used when the PDF's own text layer turns out to be broken. */
export async function ocrPageImage(bytes: Uint8Array, pageNumber: number): Promise<OcrPageResult> {
  const pdf = await openPdf(bytes);
  const worker = await createOcrWorker();
  try {
    const canvas = await renderPage(pdf, pageNumber);
    const { data } = await worker.recognize(canvas, {}, { blocks: true });
    const readCrop = async (crop: HTMLCanvasElement): Promise<unknown> => {
      await worker.setParameters({ tessedit_pageseg_mode: SPARSE_TEXT, preserve_interword_spaces: "1" });
      const read = await worker.recognize(crop, {}, { blocks: true });
      await worker.setParameters(PASSES[0].options);
      return read.data;
    };
    const lines = toLines(data, canvas.height);
    return {
      pageNumber,
      lines,
      text: normalizeUnicodeText(lines.map((line) => line.text).join("\n")),
      confidence: Math.round(data.confidence ?? 0),
      attempts: 1,
      tables: await tablesOnCanvas(canvas, data, readCrop),
    };
  } finally {
    await worker.terminate();
  }
}

type OcrLine = {
  text?: string;
  bbox?: { x0: number; y0: number; x1: number; y1: number };
  confidence?: number;
  words?: Array<{ text?: string; bbox?: { x0: number; y0: number; x1: number; y1: number } }>;
};
type OcrPage = {
  lines?: OcrLine[];
  blocks?: Array<{ paragraphs?: Array<{ lines?: OcrLine[] }> }>;
};

/** Gaps wider than this fraction of the line height are column separators, not word spaces. */
const CELL_GAP_RATIO = 0.9;

function lineCells(
  words: NonNullable<OcrLine["words"]>,
  height: number,
  scale = RENDER_SCALE,
): Array<{ text: string; x0: number; x1: number }> {
  const boxes = words
    .filter((word) => (word.text ?? "").trim() && word.bbox)
    .map((word) => ({
      text: (word.text ?? "").trim(),
      x0: word.bbox!.x0 / scale,
      x1: word.bbox!.x1 / scale,
    }))
    .sort((left, right) => left.x0 - right.x0);
  const cells: Array<{ text: string; x0: number; x1: number }> = [];
  const gapLimit = Math.max(8, height * CELL_GAP_RATIO);
  for (const box of boxes) {
    const last = cells[cells.length - 1];
    if (last && box.x0 - last.x1 <= gapLimit) {
      last.text = `${last.text} ${box.text}`;
      last.x1 = box.x1;
    } else {
      cells.push({ ...box });
    }
  }
  return cells.filter((cell) => cell.text.length > 0);
}

/** Every word Tesseract read, in canvas pixels, for placing text into the boxes the paper drew. */
export function toWords(data: unknown): GridWord[] {
  const page = data as OcrPage;
  const lines: OcrLine[] =
    page.lines ?? page.blocks?.flatMap((block) => block.paragraphs?.flatMap((paragraph) => paragraph.lines ?? []) ?? []) ?? [];
  const words: GridWord[] = [];
  for (const line of lines) {
    for (const word of line.words ?? []) {
      const text = (word.text ?? "").trim();
      if (!text || !word.bbox) continue;
      words.push({
        text,
        x0: word.bbox.x0,
        x1: word.bbox.x1,
        top: word.bbox.y0,
        bottom: word.bbox.y1,
      });
    }
  }
  return words;
}

/** A canvas read as grey levels; table rules survive the copy, colours do not matter to them. */
export function grayFromCanvas(canvas: HTMLCanvasElement): GrayImage {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas is unavailable in this browser.");
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const gray = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0, p = 0; i < gray.length; i += 1, p += 4) {
    gray[i] = Math.round(0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]);
  }
  return { data: gray, width: canvas.width, height: canvas.height };
}

/** Turns detected grids into tables, placing each recognised word into the cell that holds it. */
function tablesFromWords(grids: TableGrid[], words: GridWord[]): DetectedTable[] {
  const toPoints = (value: number): number => value / RENDER_SCALE;
  return grids.map((grid) => {
    const table = toDetectedTable(grid, words, RENDER_SCALE);
    return {
      ...table,
      x0: toPoints(table.x0),
      x1: toPoints(table.x1),
      y0: toPoints(table.y0),
      y1: toPoints(table.y1),
      widths: table.widths.map(toPoints),
    };
  });
}

/** A crop of a rendered page, with the offset the crop was taken at. */
export type CropRead = { data: unknown; x: number; y: number; pending: Promise<unknown> };

/**
 * The whole page at once is the wrong view of a table: Tesseract merges a cell with the rule beside
 * it and reads the row label as dirt. Each drawn table is read again from its own crop, as sparse
 * text, so the cells themselves come out right.
 */
export async function readTables(
  grids: TableGrid[],
  pageData: unknown,
  crop: (rect: { x: number; y: number; width: number; height: number }) => Promise<CropRead>,
): Promise<DetectedTable[]> {
  if (grids.length === 0) return [];
  const results: DetectedTable[] = [];
  for (const grid of grids) {
    const pad = 4;
    const rect = {
      x: Math.max(0, Math.floor(grid.x0) - pad),
      y: Math.max(0, Math.floor(grid.y0) - pad),
      width: Math.ceil(grid.x1 - grid.x0) + pad * 2,
      height: Math.ceil(grid.y1 - grid.y0) + pad * 2,
    };
    const read = await crop(rect);
    const words = toWords(await read.pending).map((word) => ({
      ...word,
      x0: word.x0 + read.x,
      x1: word.x1 + read.x,
      top: word.top + read.y,
      bottom: word.bottom + read.y,
    }));
    results.push(...tablesFromWords([grid], words.length > 0 ? words : toWords(pageData)));
  }
  return results;
}

/** Reads a canvas's drawn tables, re-reading each one from its own crop. */
export async function tablesOnCanvas(
  canvas: HTMLCanvasElement,
  data: unknown,
  recognize: (crop: HTMLCanvasElement) => Promise<unknown>,
  makeCanvas: () => HTMLCanvasElement = () => document.createElement("canvas"),
): Promise<DetectedTable[]> {
  const grids = detectTables(grayFromCanvas(canvas), RENDER_SCALE);
  if (grids.length === 0) return [];
  return readTables(grids, data, async (rect) => {
    const crop = makeCanvas();
    crop.width = rect.width;
    crop.height = rect.height;
    const context = crop.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable in this browser.");
    context.drawImage(canvas, rect.x, rect.y, rect.width, rect.height, 0, 0, rect.width, rect.height);
    const pending = recognize(crop).finally(() => {
      crop.width = 0;
      crop.height = 0;
    });
    return { data, x: rect.x, y: rect.y, pending };
  });
}

/** Reads a canvas's drawn tables with the words from an earlier whole-page pass. */
export function tablesFromGray(gray: GrayImage, data: unknown): DetectedTable[] {
  const grids = detectTables(gray, RENDER_SCALE);
  if (grids.length === 0) return [];
  return tablesFromWords(grids, toWords(data));
}

export function toLines(
  data: unknown,
  canvasHeight: number,
  canvasWidth = 595 * RENDER_SCALE,
  scale = RENDER_SCALE,
): TextLine[] {
  const page = data as OcrPage;
  const lines: OcrLine[] =
    page.lines ?? page.blocks?.flatMap((block) => block.paragraphs?.flatMap((paragraph) => paragraph.lines ?? []) ?? []) ?? [];
  const usable = lines.filter((line) => (line.text ?? "").trim() && line.bbox);
  // Compute each line's height from its word boxes' median when available so a single tall pen
  // stroke or vowel mark cannot inflate a body line into a heading.
  const lineHeight = (line: OcrLine): number => {
    const wordHeights = (line.words ?? [])
      .map((w) => (w.bbox ? Math.max(1, w.bbox.y1 - w.bbox.y0) : 0))
      .filter((h) => h > 0)
      .sort((a, b) => a - b);
    if (wordHeights.length >= 2) return wordHeights[Math.floor(wordHeights.length / 2)];
    return Math.max(1, line.bbox!.y1 - line.bbox!.y0);
  };
  const heights = usable.map(lineHeight).sort((a, b) => a - b);
  const medianHeight = heights.length > 0 ? heights[Math.floor(heights.length / 2)] : 10 * scale;
  const sizeOf = (height: number): number => {
    const ratio = Math.min(1.5, Math.max(0.75, height / medianHeight));
    return Math.max(7, (medianHeight / scale) * 0.82 * ratio);
  };
  const pageWidthPt = canvasWidth / scale;
  const pageCenterPt = pageWidthPt / 2;
  const bengaliLinesCount = usable.filter((line) => BENGALI.test(line.text ?? "")).length;
  return usable
    .map((line): TextLine | null => {
      const text = stripLeaders((line.text ?? "").replace(/\s+/g, " "));
      const box = line.bbox;
      // A one- or two-letter speck beside a signature is scan noise, not a line of the document.
      if (!text || !box || [...text].length < 3 || !/[\p{L}\p{N}]/u.test(text)) return null;
      const tokens = text.split(/\s+/);
      const avgTokenLen = text.replace(/\s+/g, "").length / Math.max(1, tokens.length);
      if (tokens.length >= 3 && avgTokenLen <= 2.3 && !/[\u0980-\u09FF]{3,}|[A-Za-z]{4,}/.test(text)) return null;
      if (/^[A-Za-z]{1,5}\)$/.test(text)) return null;
      if (bengaliLinesCount >= 6 && /^[A-Za-z.,:;)]{1,4}$/.test(text)) return null;
      if (bengaliLinesCount >= 6 && /^(?:[a-z]{1,4}|[A-Za-z]{2,4})\s+(?:[a-z]{2,4}|[০-৯0-9])$/.test(text)) return null;
      const height = lineHeight(line);
      const span: TextSpan = {
        text,
        x: box.x0 / scale,
        width: (box.x1 - box.x0) / scale,
        y: canvasHeight / scale - box.y1 / scale,
        size: sizeOf(height),
        bold: false,
      };
      const bangla = BENGALI.test(text);
      const lineCenterPt = span.x + span.width / 2;
      const isCentered =
        span.width < pageWidthPt * 0.58 &&
        span.x > pageWidthPt * 0.16 &&
        Math.abs(lineCenterPt - pageCenterPt) <= pageWidthPt * 0.055;
      const align = isCentered ? "center" : bangla && span.width > pageWidthPt * 0.52 ? "justify" : "left";
      // Words carry their own boxes, so a table row becomes real cells instead of one long line.
      const cells = line.words && line.words.length > 1 ? lineCells(line.words, height / scale, scale) : [{ text, x0: span.x, x1: span.x + span.width }];
      return {
        spans: [span],
        cells,
        text,
        x0: span.x,
        x1: span.x + span.width,
        y: span.y,
        size: span.size,
        bold: false,
        align,
      };
    })
    .filter((line): line is TextLine => line !== null);
}
