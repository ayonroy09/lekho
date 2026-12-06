import { ENGLISH_WORDS } from "./data/english-words";
import type { CopyableHint, TextLine, TextSpan } from "./extract";
import { repairOcrText } from "./ocr-repair";
import { openPdf } from "./pdfjs";
import { cellText, detectTables, tableCellSpans, toDetectedTable, type DetectedTable, type GrayImage, type GridWord, type TableGrid } from "./rules";
import { isLeaderWordSoot, normalizeUnicodeText, stripLeaders } from "./text";
import type { PSM } from "tesseract.js";

const ENGLISH_DICT = new Set(ENGLISH_WORDS.split(/\s+/).filter((word) => word.length >= 2));
const KNOWN_GOV_ACRONYMS = new Set(["PMIS", "PDS", "PDF", "NID", "DGNM", "DGHS", "GPS", "SMS", "URL", "ICT", "HR", "PR", "IT", "PC"]);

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
const SPARSE_TEXT = "11" as PSM;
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

async function createOcrWorker(langs: string[] = ["ben", "eng"]): Promise<Worker> {
  const { createWorker } = await import("tesseract.js");
  const core = ocrAssetPath("tesseract");
  return createWorker(langs, 1, {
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
  // Penalize noisy lowercase Latin garbage / mixed-script tokens on Bengali pages so clean uniform
  // passes are not outranked by higher-noise full-page guesses.
  const brokenTokens =
    bengali >= 30
      ? text
          .split(/\s+/)
          .filter(
            (token) =>
              !/@|www\.|https?:\/\//i.test(token) &&
              (/^[a-z]{2,5}$/.test(token) || /[\u0980-\u09FF][A-Za-z0-9]|[A-Za-z0-9][\u0980-\u09FF]/.test(token)),
          ).length
      : 0;
  // A pass that finds a few more characters at the same confidence has read more of the page; one
  // confident line is not a better page than twenty. Confidence still leads, length breaks the tie.
  const coverage = confidence * Math.sqrt(Math.max(1, bengali + latin - brokenTokens * 18));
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

/**
 * Estimates page skew in degrees in [-3.2, +3.2] by maximizing the horizontal row-projection
 * variance on a downsampled binary grid (requires >= 2.5% sharpness gain over 0° to rotate).
 */
export function estimateSkewAngle(gray: GrayImage): number {
  const { width, height, data } = gray;
  if (width < 80 || height < 80) return 0;
  const stride = Math.max(1, Math.floor(width / 340));
  const dw = Math.floor(width / stride);
  const dh = Math.floor(height / stride);
  if (dw < 40 || dh < 40) return 0;

  const points: number[] = [];
  for (let y = 0; y < dh; y += 1) {
    const sy = y * stride;
    const rowOff = sy * width;
    for (let x = 0; x < dw; x += 1) {
      if (data[rowOff + x * stride] < 175) {
        points.push(x, y);
      }
    }
  }
  if (points.length < 160) return 0;

  const cx = dw / 2;
  const cy = dh / 2;
  const hist = new Int32Array(dh);
  const scoreAngle = (deg: number): number => {
    hist.fill(0);
    const tan = Math.tan((deg * Math.PI) / 180);
    for (let i = 0; i < points.length; i += 2) {
      const py = Math.round(points[i + 1] - cy - (points[i] - cx) * tan + cy);
      if (py >= 0 && py < dh) hist[py] += 1;
    }
    let energy = 0;
    for (let r = 0; r < dh; r += 1) {
      const c = hist[r];
      energy += c * c;
    }
    return energy;
  };

  const zeroScore = scoreAngle(0);
  if (zeroScore <= 0) return 0;
  let bestDeg = 0;
  let bestScore = zeroScore;
  for (let deg = -3.2; deg <= 3.21; deg += 0.4) {
    if (Math.abs(deg) < 0.05) continue;
    const s = scoreAngle(deg);
    if (s > bestScore) {
      bestScore = s;
      bestDeg = deg;
    }
  }
  if (bestDeg !== 0) {
    const start = bestDeg - 0.3;
    const end = bestDeg + 0.301;
    for (let deg = start; deg <= end; deg += 0.15) {
      const s = scoreAngle(deg);
      if (s > bestScore) {
        bestScore = s;
        bestDeg = deg;
      }
    }
  }
  if (Math.abs(bestDeg) < 1.0 || bestScore < zeroScore * 1.045) return 0;
  return Math.round(bestDeg * 100) / 100;
}

function deskewCanvas(source: HTMLCanvasElement, angleDeg: number): HTMLCanvasElement {
  if (Math.abs(angleDeg) < 1.0 || source.width <= 0 || source.height <= 0) return source;
  const aligned = document.createElement("canvas");
  aligned.width = source.width;
  aligned.height = source.height;
  const ctx = aligned.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    aligned.width = 0;
    aligned.height = 0;
    return source;
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, aligned.width, aligned.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.translate(aligned.width / 2, aligned.height / 2);
  ctx.rotate((-angleDeg * Math.PI) / 180);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return aligned;
}

/** Adaptive histogram contrast stretch: cleans shaded paper to 255 and strengthens faint ink strokes. */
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

  const hist = new Uint32Array(256);
  let samples = 0;
  for (let i = 0; i < data.length; i += 16) {
    const lum = Math.min(255, (77 * data[i] + 150 * data[i + 1] + 29 * data[i + 2]) >> 8);
    hist[lum] += 1;
    samples += 1;
  }
  let acc = 0;
  let p2 = 16;
  let p50 = 245;
  for (let v = 0; v < 256; v += 1) {
    acc += hist[v];
    if (acc * 50 >= samples && p2 === 16) p2 = v;
    if (acc * 2 >= samples) {
      p50 = v;
      break;
    }
  }
  // Keep crisp [16..226] linear stretch on normal white scans so thin anti-aliased Bengali shoulders
  // and g/j/p descenders stay sharp; only adaptively lift shaded/dark paper scans (p50 < 228).
  const blackCut = p50 >= 228 ? 16 : Math.max(8, Math.min(28, p2));
  const whiteCut = p50 >= 228 ? 226 : Math.max(blackCut + 120, Math.min(226, p50 - 14));
  const span = Math.max(1, whiteCut - blackCut);
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v += 1) {
    lut[v] = v <= blackCut ? 0 : v >= whiteCut ? 255 : Math.round(((v - blackCut) / span) * 255);
  }

  for (let i = 0; i < data.length; i += 4) {
    const lum = (77 * data[i] + 150 * data[i + 1] + 29 * data[i + 2]) >> 8;
    const stretched = lut[lum];
    data[i] = stretched;
    data[i + 1] = stretched;
    data[i + 2] = stretched;
    data[i + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return enhanced;
}

/** Fast ink check inside a pixel box so blank table cells or whitespace gaps never hit Tesseract. */
function rectHasInk(
  canvas: HTMLCanvasElement,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  minDarkPixels = 8,
): boolean {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return true;
  const rx0 = Math.max(0, Math.floor(x0));
  const ry0 = Math.max(0, Math.floor(y0));
  const w = Math.max(0, Math.min(canvas.width, Math.ceil(x1)) - rx0);
  const h = Math.max(0, Math.min(canvas.height, Math.ceil(y1)) - ry0);
  if (w < 6 || h < 6) return false;
  const { data } = ctx.getImageData(rx0, ry0, w, h);
  let dark = 0;
  for (let y = 0; y < h; y += 2) {
    const row = y * w;
    for (let x = 0; x < w; x += 2) {
      const i = (row + x) * 4;
      if (data[i] < 175 && data[i + 1] < 175 && data[i + 2] < 175) {
        dark += 1;
        if (dark >= minDarkPixels) return true;
      }
    }
  }
  return false;
}

function bandHasPrintedTextInk(canvas: HTMLCanvasElement, topPt: number, heightPt: number, scale: number): boolean {
  const marginPt = Math.min(4, heightPt * 0.18);
  const topPx = Math.max(0, Math.round((topPt + marginPt) * scale));
  const hPx = Math.min(canvas.height - topPx, Math.round((heightPt - marginPt * 2) * scale));
  const leftPx = Math.round(canvas.width * 0.08);
  const wPx = Math.max(0, Math.round(canvas.width * 0.84) - leftPx);
  if (wPx < 24 || hPx < Math.max(6, Math.round(4 * scale))) return false;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return true;
  const { data } = ctx.getImageData(leftPx, topPx, wPx, hPx);
  const minGlyphTall = Math.max(4, Math.round(4.5 * scale));
  let glyphCols = 0;
  for (let x = 0; x < wPx; x += 2) {
    let run = 0;
    let best = 0;
    for (let y = 0; y < hPx; y += 1) {
      if (data[(y * wPx + x) * 4] < 168) {
        run += 1;
        if (run > best) best = run;
      } else {
        run = 0;
      }
    }
    if (best >= minGlyphTall) {
      glyphCols += 1;
      if (glyphCols >= 10) return true;
    }
  }
  return false;
}

function looksMultiColumn(lines: TextLine[], pageWidthPt: number): boolean {
  const rightSide = lines.filter((l) => l.x0 >= pageWidthPt * 0.48 && l.x1 - l.x0 <= pageWidthPt * 0.45);
  if (rightSide.length < 2) return false;
  return rightSide.some((r) =>
    lines.some((l) => l !== r && l.x1 <= pageWidthPt * 0.5 && Math.abs(l.y - r.y) <= Math.max(8, l.size)),
  );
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
    const descendersExtendBelow = maxY - botU >= 3;
    const isDarkAt = (y: number, x: number) => {
      if (y < 0 || y >= height) return false;
      for (let dx = -1; dx <= 1; dx += 1) {
        const cx = x + dx;
        if (cx >= 0 && cx < width && data[(y * width + cx) * 4] < 155) return true;
      }
      return false;
    };
    for (let x = minX; x <= maxX; x += 1) {
      const aboveDark = isDarkAt(topU - 2, x);
      const belowDark = isDarkAt(botU + 2, x);
      // When descenders stop inside/tangent to the underline (maxY - botU <= 2), only g/j/p/q/y
      // reach topU - 2; when descenders extend cleanly below, require strokes both above and below.
      if (descendersExtendBelow ? (aboveDark && belowDark) : (aboveDark || belowDark)) continue;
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

/** Scores an email cell candidate against optional dominant table domain host. */
function emailReadScore(text: string, dominantHost?: string): number {
  const atCount = (text.match(/@/g) ?? []).length;
  const letters = Math.min((text.match(/[A-Za-z]/g) ?? []).length, 14);
  const bn = (text.match(/[\u0980-\u09FF]/g) ?? []).length;
  const junk = (text.match(/[%*#?]/g) ?? []).length + (/^[0-9]{4,}/.test(text) ? 5 : 0);
  const hasAt = atCount === 1 ? 24 : atCount > 1 ? -15 : 0;
  const hasDot = /\.[a-z]{2,}/i.test(text) ? 10 : 0;
  let hostBonus = 0;
  if (dominantHost && atCount === 1) {
    const at = text.indexOf("@");
    const rawHost = text.slice(at + 1).trim().toLowerCase().replace(/[,;:\s]+$/, "");
    if (rawHost === dominantHost) hostBonus = 20;
    else if (rawHost === dominantHost.replace(/\.bd$/, "")) hostBonus = 12;
  }
  return hasAt + hasDot + hostBonus + letters - bn * 3 - junk * 6;
}

/**
 * Crops every cell of each detected table inside its black rules onto a padded white background
 * (with crisp scaling and optional underline suppression) using specialized Bengali/English decoders.
 */
async function recognizeTablesByCell(
  canvas: HTMLCanvasElement,
  grids: TableGrid[],
  pageData: unknown,
  worker: OcrWorker,
  pixelScale = RENDER_SCALE,
  getEngWorker?: () => Promise<Worker>,
  enhancedCanvas?: HTMLCanvasElement,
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
        psmOverride?: string,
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
        const sourceCanvas = emailMode && enhancedCanvas ? enhancedCanvas : canvas;
        const scale = emailMode
          ? pixelScale >= 3
            ? 1.35
            : 2.0
          : pixelScale >= 3
            ? 1.75
            : 2.5;
        const pad = 18;
        if (!rectHasInk(canvas, rawX0 + 2, rawY0 + 2, rawX1 - 2, rawY1 - 2, 6)) return "";
        const crop = document.createElement("canvas");
        crop.width = Math.round(srcW * scale) + pad * 2;
        crop.height = Math.round(srcH * scale) + pad * 2;
        try {
          const ctx = crop.getContext("2d", { willReadFrequently: true });
          if (!ctx) return "";
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, crop.width, crop.height);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.filter = emailMode ? (enhancedCanvas ? "none" : "grayscale(1) contrast(1.18)") : "grayscale(1) contrast(1.32)";
          ctx.drawImage(sourceCanvas, rawX0, rawY0, srcW, srcH, pad, pad, Math.round(srcW * scale), Math.round(srcH * scale));
          ctx.filter = "none";
          if (removeUnderline) stripCellUnderline(ctx, crop.width, crop.height);
          const singleLine = span.rowSpan === 1 && srcH <= Math.max(medianRowHeight * 1.45, 34 * pixelScale * 0.7);
          const activeWorker = emailMode && getEngWorker ? await getEngWorker() : worker;
          await activeWorker.setParameters({
            tessedit_pageseg_mode: (psmOverride ?? (singleLine ? "7" : "6")) as never,
            preserve_interword_spaces: "1",
            user_defined_dpi: "350",
          });
          const { data } = await activeWorker.recognize(crop, {}, { blocks: true });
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

      const initial: Array<{ span: (typeof spans)[number]; text: string; usedEng: boolean }> = [];
      const detectedEmailCols = new Set<number>();
      for (const span of spans) {
        const insetX = Math.max(2, Math.round(pixelScale));
        const insetY = Math.max(2, Math.round(pixelScale));
        const hasInk = rectHasInk(
          canvas,
          grid.cols[span.col] + insetX + 2,
          grid.rows[span.row] + insetY + 2,
          grid.cols[span.col + span.colSpan] - insetX - 2,
          grid.rows[span.row + span.rowSpan] - insetY - 2,
          6,
        );
        if (!hasInk) {
          initial.push({ span, text: "", usedEng: false });
          continue;
        }
        const isKnownEmailCell = span.row > 0 && detectedEmailCols.has(span.col);
        // Decode email column cells on sharp enhanced crops near Tesseract's native ~290 dpi
        // range via pure-English LSTM first without underline surgery, falling back to underline
        // stripping only when @ or a valid domain is missed.
        let text = await readOneCell(span, false, isKnownEmailCell, isKnownEmailCell ? "7" : undefined);
        if (span.row === 0 && /(?:মেইল|mail|web|url)/i.test(text)) {
          detectedEmailCols.add(span.col);
        } else if (span.row > 0 && /@|\.(?:gov|com|org|bd)\b/i.test(text)) {
          detectedEmailCols.add(span.col);
        }
        if ((!text || text.length <= 2) && !isKnownEmailCell) {
          const retry6 = await readOneCell(span, false, false, "6");
          if (retry6.length > text.length) text = retry6;
          if (!text || text.length <= 2) {
            const retry8 = await readOneCell(span, false, false, "8");
            if (bengaliLetters(retry8) > bengaliLetters(text)) text = retry8;
          }
        } else if (isKnownEmailCell && (!EMAIL_ADDRESS.test(text) || emailReadScore(text) < 34)) {
          const retryStripped = await readOneCell(span, true, true, "7");
          if (emailReadScore(retryStripped) > emailReadScore(text)) text = retryStripped;
        }
        initial.push({ span, text, usedEng: isKnownEmailCell });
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

      const dominantHostByCol = new Map<number, string>();
      for (const col of detectedEmailCols) {
        const hostCounts = new Map<string, number>();
        for (const entry of initial) {
          if (entry.span.row === 0 || entry.span.col !== col) continue;
          for (const cand of [entry.text, pageCellText(entry.span)]) {
            const m = EMAIL_ADDRESS.exec(cand)?.[0];
            if (!m) continue;
            const host = m.split("@")[1]?.toLowerCase() ?? "";
            if (host.length >= 4) hostCounts.set(host, (hostCounts.get(host) ?? 0) + 1);
          }
        }
        let bestHost = "";
        let bestCount = 0;
        for (const [h, cnt] of hostCounts) {
          const weight = cnt + (/\.(?:gov|edu|org|com|ac)\.[a-z]{2}$/.test(h) ? 1 : 0);
          if (cnt >= 2 && weight > bestCount) {
            bestHost = h;
            bestCount = weight;
          }
        }
        if (bestHost) dominantHostByCol.set(col, bestHost);
      }

      const cells = [];
      for (const entry of initial) {
        const fullPage = pageCellText(entry.span);
        if (entry.span.row > 0 && detectedEmailCols.has(entry.span.col)) {
          const domHost = dominantHostByCol.get(entry.span.col);
          let bestText = entry.text;
          if (!entry.usedEng || !EMAIL_ADDRESS.test(bestText)) {
            const retry = await readOneCell(entry.span, true, true, "7");
            if (!entry.usedEng || emailReadScore(retry, domHost) >= emailReadScore(bestText, domHost)) {
              bestText = retry;
            }
          }
          if (/@/.test(fullPage) && emailReadScore(fullPage, domHost) > emailReadScore(bestText, domHost)) {
            bestText = fullPage;
          }
          cells.push({ ...entry.span, text: bestText });
        } else {
          let bestText = entry.text;
          if ((!bestText || looksBroken(bestText)) && bengaliLetters(fullPage) > bengaliLetters(bestText)) {
            bestText = fullPage;
          }
          cells.push({ ...entry.span, text: bestText });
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

async function ocrSinglePage(
  pdf: PdfDocument,
  pageNumber: number,
  pageIndex: number,
  totalPages: number,
  options: OcrOptions,
  worker: OcrWorker,
  getBenWorker: () => Promise<Worker>,
  getEngWorker: () => Promise<Worker>,
  onPageProgress: (pageNumber: number, pageIndex: number) => void,
): Promise<OcrPageResult | null> {
  const maxAttempts = Math.max(1, Math.min(PASSES.length, options.attempts ?? 2));
  const scale = SCAN_SCALE;
  const passOrder = [0, 1, 2];
  onPageProgress(pageNumber, pageIndex);

  const rawCanvas = await renderPage(pdf, pageNumber, scale);
  const skewDeg = estimateSkewAngle(grayFromCanvas(rawCanvas));
  const canvas = Math.abs(skewDeg) >= 1.0 ? deskewCanvas(rawCanvas, skewDeg) : rawCanvas;
  if (canvas !== rawCanvas) {
    rawCanvas.width = 0;
    rawCanvas.height = 0;
  }

  const enhanced = enhanceCanvasForOcr(canvas);
  const pageHeight = canvas.height / scale;
  const pageWidth = canvas.width / scale;
  const grids = detectTables(grayFromCanvas(canvas), scale);
  const hints = options.copyableByPage?.get(pageNumber) ?? [];
  let best: OcrPageResult | null = null;
  let bestUsedBenOnly = false;
  const readings: Array<OcrPageResult & { usedBenOnly?: boolean }> = [];
  const raws: unknown[] = [];
  let firstBadLatinCount: number = 0;
  let firstHasEnglishProse: boolean = false;
  let firstHasLeaderCrumbs: boolean = false;
  let firstBenRatio: number = 0;
  let firstPassConfidence: number = 0;
  try {
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const passIndex = passOrder[attempt] ?? attempt;
      const useBenPass: boolean =
        attempt === 1 &&
        maxAttempts <= 2 &&
        firstPassConfidence <= 83 &&
        !firstHasEnglishProse &&
        !firstHasLeaderCrumbs &&
        firstBadLatinCount >= 3 &&
        firstBenRatio >= 0.78;
      const effPassIndex = useBenPass && firstPassConfidence <= 76 ? 0 : passIndex;
      const activePassWorker: OcrWorker = useBenPass ? await getBenWorker() : worker;
      await activePassWorker.setParameters({
        ...PASSES[effPassIndex].options,
        user_defined_dpi: String(Math.round(72 * scale)),
      });
      const { data } = await activePassWorker.recognize(enhanced, {}, { blocks: true });
      const lines = toLines(data, enhanced.height, enhanced.width, scale).map((line) => ({
        ...line,
        text: repairOcrText(line.text),
        spans: line.spans.map((span) => ({ ...span, text: repairOcrText(span.text) })),
        cells: line.cells.map((cell) => ({ ...cell, text: repairOcrText(cell.text) })),
      }));
      const text = repairOcrText(normalizeUnicodeText(lines.map((line) => line.text).join("\n")));
      const score = pageScore(text, Math.round(data.confidence ?? 0));
      const coverage = score.coverage ?? 0;
      const bestBnLetters = best ? bengaliLetters(best.text) : 0;
      const curBnLetters = bengaliLetters(text);
      const benBeatsGarbledMix =
        useBenPass &&
        !bestUsedBenOnly &&
        firstBadLatinCount >= 3 &&
        score.bengaliRatio >= 0.90 &&
        curBnLetters >= Math.round(bestBnLetters * 0.85);
      const better =
        !best ||
        benBeatsGarbledMix ||
        coverage > (best.coverage ?? 0) * 1.03 ||
        (coverage >= (best.coverage ?? 0) * 0.97 && score.confidence > best.confidence);
      const reading: OcrPageResult & { usedBenOnly?: boolean } = {
        pageNumber,
        lines,
        text,
        confidence: score.confidence,
        coverage: score.coverage,
        attempts: attempt + 1,
        tables: [],
        usedBenOnly: useBenPass,
      };
      readings.push(reading);
      raws.push(data);
      if (better) {
        best = reading;
        bestUsedBenOnly = useBenPass;
      }

      // Skip redundant second full-page 4.5MP pass when pass 1 (PSM 3) already read a high-confidence,
      // full-height single-column page cleanly.
      if (attempt === 0 && maxAttempts <= 2 && lines.length >= 6) {
        const highestY = Math.max(...lines.map((l) => l.y));
        const badLatin = lines.flatMap((l) =>
          l.text.split(/\s+/).filter((rawTok) => {
            if (!rawTok || /@|www\.|https?:/i.test(rawTok)) return false;
            const tok = rawTok.replace(/^[([{'"‘“.,;:|¦~-]+|[)\]}'",;:.!?।’”|¦~-]+$/g, "");
            const stem = tok.replace(/[-–—](?:এ|এর|তে|কে|র|সহ|সমূহ)$/u, "").replace(/[)\]}'",;:.!?।’”|¦~-]+$/g, "");
            if (!stem || !/[A-Za-z]{2,}/.test(stem) || /^[IVXLCDM]{1,4}$/.test(stem)) return false;
            return !KNOWN_GOV_ACRONYMS.has(stem.toUpperCase()) && !ENGLISH_DICT.has(stem.toLowerCase());
          }),
        );
        firstBadLatinCount = badLatin.length;
        firstBenRatio = score.bengaliRatio;
        firstPassConfidence = score.confidence;
        const leaderLineHits = lines.filter((l) => {
          const noUrls = l.text.replace(/(?:https?:\/\/|www\.)\S+|\S+@\S+/gi, " ");
          const tokens = noUrls.split(/\s+/).filter(Boolean);
          const hasTripleOrLace = tokens.some((rawTok) => {
            const clean = rawTok.replace(/^[([{'"‘“.,;:|¦~-]+|[)\]}'",;:.!?।’”|¦~-]+$/g, "").toLowerCase();
            if (!clean || ENGLISH_DICT.has(clean)) return false;
            return /([a-z])\1{2,}/.test(clean) || /(?:ce|en|ne){3,}/.test(clean);
          });
          return (
            hasTripleOrLace ||
            (/--/.test(noUrls) && LIST_ENTRY.test(noUrls)) ||
            isLeaderWordSoot(noUrls)
          );
        }).length;
        const clippedListStarts = lines.filter((l) => /^[.,]\s+[\u0980-\u09FF]{3,}/.test(l.text)).length;
        const firstListCount = lines.filter((l) => LIST_ENTRY.test(l.text)).length;
        firstHasLeaderCrumbs =
          leaderLineHits >= 3 ||
          clippedListStarts >= 2 ||
          (leaderLineHits >= 2 && firstListCount <= 1 && lines.length >= 20);
        firstHasEnglishProse = lines.some(
          (l) => (l.text.match(/\b[A-Za-z]{4,}\b/g) ?? []).filter((w) => ENGLISH_DICT.has(w.toLowerCase())).length >= 3,
        );
        const hasGarbledLatin = firstBadLatinCount > 0;
        const cleanPass =
          score.confidence >= 82 &&
          (score.bengaliRatio === 0 || score.bengaliRatio >= 0.68) &&
          !looksMultiColumn(lines, pageWidth) &&
          highestY >= pageHeight * 0.84 &&
          !needsLowerBand(lines, pageHeight) &&
          !hasGarbledLatin;
        if (cleanPass) break;
      }
    }
    if (!best) return null;

    const bestIndex = readings.indexOf(best);
    const tables = grids.length > 0 ? await recognizeTablesByCell(canvas, grids, raws[bestIndex], worker, scale, getEngWorker, enhanced) : [];
    best = { ...best, tables };

    // If pure-Bengali pass won, salvage any valid URL/email/OSD lines from pass 0 before merging.
    const urlOrAcronymRe = /www\.[a-z0-9-]+(?:\.[a-z0-9-]+)+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|\(OSD\)/i;
    if (bestUsedBenOnly && readings[0]) {
      const salvaged = [...best.lines];
      let salvagedChanged = false;
      for (const r0Line of readings[0].lines) {
        const hit = urlOrAcronymRe.exec(r0Line.text);
        if (!hit) continue;
        if (salvaged.some((l) => l.text.toLowerCase().includes(hit[0].toLowerCase()))) continue;
        const nearIdx = salvaged.findIndex((l) => samePlace(l, r0Line));
        if (nearIdx >= 0) {
          const target = salvaged[nearIdx].text;
          if (/^\s*["'৭৮০-৯.,%\s\u0980-\u09FF]{4,28}\s*$/u.test(target) && bengaliLetters(target) < 8) {
            salvaged[nearIdx] = { ...salvaged[nearIdx], text: r0Line.text };
            salvagedChanged = true;
          } else if (hit[0].startsWith("www.")) {
            const replacedUrl = target.replace(/\(\s*[০-৯0-9.,\s\u0980-\u09FF]{5,24}\.(?:00|bd|89|09)\s*\)/i, `(${hit[0]})`);
            if (replacedUrl !== target) {
              salvaged[nearIdx] = { ...salvaged[nearIdx], text: replacedUrl };
              salvagedChanged = true;
            }
          } else if (hit[0].toUpperCase() === "(OSD)") {
            const replacedOsd = target.replace(/\(\s*[০-৯0-9A-Za-z]{2,4}\s*\)/, "(OSD)");
            if (replacedOsd !== target) {
              salvaged[nearIdx] = { ...salvaged[nearIdx], text: replacedOsd };
              salvagedChanged = true;
            }
          }
        } else {
          salvaged.push(r0Line);
          salvagedChanged = true;
        }
      }
      if (salvagedChanged) {
        best = { ...best, lines: salvaged.sort((a, b) => b.y - a.y) };
      }
    }

    const missed = readings
      .filter((_, other) => other !== bestIndex)
      .flatMap((reading) => reading.lines)
      .filter(
        (line) =>
          !isSootNoise(line.text) &&
          (!bestUsedBenOnly || !looksBroken(line.text) || EMAIL_ADDRESS.test(line.text) || /www\.|https?:/i.test(line.text)) &&
          (bengaliLetters(line.text) >= 4 || EMAIL_ADDRESS.test(line.text) || /www\.|https?:/i.test(line.text)),
      );
    if (missed.length > 0) {
      const lines = mergeLines(best.lines, missed);
      if (lines.length !== best.lines.length) {
        best = { ...best, lines };
      }
    }

    const nonTableLines = best.lines.filter(
      (l) => !grids.some((g) => l.y >= pageHeight - g.y1 / scale - 8 && l.y <= pageHeight - g.y0 / scale + 8),
    );
    const hasLeaderSuspect = nonTableLines.some(
      (l) =>
        looksBroken(l.text) ||
        isLeaderWordSoot(l.text) ||
        (LIST_ENTRY.test(l.text) && /(?:[-–—.]{3,}|[তএশখ]{2,}|[০-৯]{3,})\s*$/.test(l.text)),
    );
    const hasGapHole =
      readings.length === 1 &&
      findGapBands(best.lines, pageHeight, grids).some((b) => missingEntryNumbers(b.above.text, b.below.text).length > 0);
    const masked =
      !bestUsedBenOnly && (hasLeaderSuspect || hasGapHole)
        ? maskLeaders(enhanced, best.lines, scale, grids, 2)
        : null;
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
      raws.push(reread.data);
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

    const gapInputLines = best.lines.filter(
      (l) => !isSootNoise(l.text) && !(bengaliLetters(l.text) <= 2 && l.text.length <= 20),
    );
    const bands = findGapBands(gapInputLines, pageHeight, grids).filter(
      (b) =>
        missingEntryNumbers(b.above.text, b.below.text).length > 0 ||
        bandHasPrintedTextInk(canvas, b.top, b.height, scale),
    );
    const recovered: TextLine[] = [];
    for (const band of bands) {
      const read = await readGapBand(canvas, band, worker, scale, getBenWorker, grids);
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
      const bandLines = await readMissedHintBands(canvas, best.lines, hints, worker, scale, grids, getEngWorker);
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

    if (!best.lines.some((line) => EMAIL_ADDRESS.test(line.text) && line.y < pageHeight * 0.4)) {
      const footerLines = await readSignatureFooterBand(canvas, best.lines, worker, scale);
      if (footerLines.length > 0) {
        best = {
          ...best,
          lines: mergeLines(
            best.lines,
            footerLines.map((line) => ({ ...line, text: repairOcrText(line.text) })),
          ),
        };
      }
    }

    const emailFixed = await repairEmailLines(canvas, best.lines, worker, scale, getEngWorker);
    if (emailFixed !== best.lines) {
      best = { ...best, lines: emailFixed };
    }
    const urlEmailFixed = await repairGarbledUrlAndEmailLines(canvas, best.lines, scale, getEngWorker);
    if (urlEmailFixed !== best.lines) {
      best = { ...best, lines: urlEmailFixed };
    }
    if (hints.length > 0) {
      const fusedAfterFooter = mergeCopyableHints(best.lines, hints);
      if (fusedAfterFooter !== best.lines) {
        best = { ...best, lines: fusedAfterFooter };
      }
    }

    // Collapse any multi-pass duplicate lines (including adjacent entries whose numbers drifted by 1
    // and single-line wrapped fragments of a full multi-line item) before repair and renumbering.
    const deduped: TextLine[] = [];
    for (const line of best.lines) {
      const normalizedText = stripLeaders(normalizeUnicodeText(line.text).replace(/\n+/g, " "));
      const candidate = { ...line, text: normalizedText };
      const dupIdx = deduped.findIndex((prev) => isWrappedDuplicateLine(prev, candidate));
      if (dupIdx >= 0) {
        const picked = better(deduped[dupIdx], candidate);
        deduped[dupIdx] = entryNumber(deduped[dupIdx].text) !== null && entryNumber(deduped[dupIdx].text) === entryNumber(candidate.text)
          ? { ...picked, y: Math.max(deduped[dupIdx].y, candidate.y) }
          : picked;
      } else if (!isSootNoise(normalizedText) || /www\.|@/i.test(normalizedText) || EMAIL_ADDRESS.test(normalizedText)) {
        deduped.push(candidate);
      }
    }
    const rawWords = raws.flatMap(toWords);
    const pageBengaliCount = deduped.filter((l) => bengaliLetters(l.text) >= 4).length;
    const wordFixed = await repairSuspiciousWords(canvas, deduped, rawWords, hints, getBenWorker, scale);
    const texts = wordFixed.map((line) => line.text);
    const numbered = repairOcrText(texts.join("\n")).split("\n");
    if (numbered.length === texts.length) {
      const updatedLines = wordFixed
        .map((line, at) => ({ ...line, text: stripLeaders(normalizeUnicodeText(numbered[at])) }))
        .filter((line) => {
          if ([...line.text].length < 3 || isSootNoise(line.text)) return false;
          if (pageBengaliCount >= 6 && bengaliLetters(line.text) <= 2 && !/[0-9০-৯A-Za-z@]/.test(line.text)) {
            return false;
          }
          if (
            pageBengaliCount >= 6 &&
            line.y < pageHeight * 0.48 &&
            line.text.length <= 22 &&
            bengaliLetters(line.text) <= 2 &&
            !EMAIL_ADDRESS.test(line.text) &&
            !/www\.|https?:/i.test(line.text) &&
            !LIST_ENTRY.test(line.text) &&
            /[০-৯0-9]{2,}\s+[০-৯0-9]{4,}/.test(line.text)
          ) {
            return false;
          }
          return true;
        });
      best = { ...best, lines: updatedLines };
    } else {
      best = { ...best, lines: wordFixed };
    }

    best = { ...best, text: buildOcrText(best.lines, best.tables, pageHeight) };
    return best;
  } finally {
    if (enhanced !== canvas) {
      enhanced.width = 0;
      enhanced.height = 0;
    }
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function ocrPages(
  bytes: Uint8Array,
  pageNumbers: number[],
  options: OcrOptions = {},
): Promise<OcrPageResult[]> {
  if (pageNumbers.length === 0) return [];
  const progress = options.onProgress ?? (() => {});
  const pdf = await openPdf(bytes);
  progress("OCR ইঞ্জিন প্রস্তুত হচ্ছে", 0.02);

  const poolSize = Math.min(pageNumbers.length, 2);
  const workerSlots = await Promise.all(
    Array.from({ length: poolSize }, async () => {
      const worker = await createOcrWorker();
      let benWorkerPromise: Promise<Worker> | null = null;
      let engWorkerPromise: Promise<Worker> | null = null;
      return {
        worker,
        getBenWorker: () => {
          if (!benWorkerPromise) {
            benWorkerPromise = createOcrWorker(["ben"]);
          }
          return benWorkerPromise;
        },
        getEngWorker: () => {
          if (!engWorkerPromise) {
            engWorkerPromise = createOcrWorker(["eng"]);
          }
          return engWorkerPromise;
        },
        cleanup: async () => {
          await worker.terminate();
          if (benWorkerPromise) {
            try {
              const bw = await benWorkerPromise;
              await bw.terminate();
            } catch {
              // Ignore cleanup errors on secondary decoder worker.
            }
          }
          if (engWorkerPromise) {
            try {
              const ew = await engWorkerPromise;
              await ew.terminate();
            } catch {
              // Ignore cleanup errors on secondary English decoder worker.
            }
          }
        },
      };
    }),
  );

  const results: Array<OcrPageResult | null> = new Array(pageNumbers.length).fill(null);
  let nextIndex = 0;
  let completed = 0;

  try {
    await Promise.all(
      workerSlots.map(async (slot) => {
        for (;;) {
          const at = nextIndex;
          nextIndex += 1;
          if (at >= pageNumbers.length) break;
          const pageNumber = pageNumbers[at];
          const res = await ocrSinglePage(
            pdf,
            pageNumber,
            at,
            pageNumbers.length,
            options,
            slot.worker,
            slot.getBenWorker,
            slot.getEngWorker,
            (pn) => {
              progress(`পাতা ${pn} পড়া হচ্ছে`, 0.05 + (completed / pageNumbers.length) * 0.9);
            },
          );
          results[at] = res;
          completed += 1;
          progress(`পাতা ${pageNumber} সম্পন্ন`, 0.05 + (completed / pageNumbers.length) * 0.9);
        }
      }),
    );
  } finally {
    await Promise.all(workerSlots.map((slot) => slot.cleanup()));
  }
  return results.filter((r): r is OcrPageResult => r !== null);
}

const LEADER_INK = 160;

/** Bengali letters stand in for "real text" when a mixed Bengali/Latin line has to be judged. */
function bengaliLetters(text: string): number {
  return (text.match(/[\u0980-\u09FF]/g) ?? []).length;
}

/** A line where Latin glyph fragments sit inside Bengali print: the pass lost the entry. */
function looksBroken(text: string): boolean {
  const cleaned = /www\.|https?:|@|\.(?:gov|bd|org|edu|com|net)\b/i.test(text)
    ? text.replace(/(?:https?:\/\/|www\.)\S+|\S+@\S+/gi, " ").trim()
    : text;
  const latin = (cleaned.match(/[A-Za-z]{2,}/g) ?? []).length;
  return latin >= 2 || (latin >= 1 && bengaliLetters(cleaned) < 14);
}

/**
 * Pure blank-gap / leader soot noise (many short lowercase Latin fragments mixed with scattered 1–2 char
 * Bengali fragments), distinct from real bilingual office lines containing uppercase acronyms or terms
 * like PMIS, Personal Data Sheet, PDS, NID Card, or PDF.
 */
function isSootNoise(text: string): boolean {
  if (/www\.|@|\.(?:gov|bd|org|edu|com)\b|\b(?:pmis|dgnm|mohfw|hsd)\b/i.test(text)) return false;
  if (isLeaderWordSoot(text)) return true;
  const shortLowerLatin = (text.match(/(?<![A-Za-z])[a-z]{1,4}(?![A-Za-z])/g) ?? []).length;
  const longBanglaWords = (text.match(/[\u0980-\u09FF]{5,}/g) ?? []).length;
  return shortLowerLatin >= 4 && longBanglaWords <= 2;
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
export function maskLeaders(
  canvas: HTMLCanvasElement,
  lines: TextLine[],
  scale = RENDER_SCALE,
  grids: TableGrid[] = [],
  minRuns = 1,
): HTMLCanvasElement | null {
  if (canvas.width <= 0 || canvas.height <= 0) return null;
  const pageHeight = canvas.height / scale;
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
  const maxDotHeight = minRuns >= 2 ? Math.max(3, Math.round(scale * 1.5)) : Math.max(4, Math.round(scale * 2.0));
  const minRun = minRuns >= 2 ? Math.round(28 * scale) : Math.round(12 * scale);
  const minDots = minRuns >= 2 ? Math.round(5 * scale) : Math.round(3 * scale);
  const lookBehind = Math.round(6 * scale);
  for (const line of lines) {
    if (/@|www\./i.test(line.text)) continue;
    if (grids.some((g) => line.y >= pageHeight - g.y1 / scale - 8 && line.y <= pageHeight - g.y0 / scale + 8)) {
      continue;
    }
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
  if (runs < minRuns) {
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
    if (number !== null && !looksBroken(line.text) && /[:;।.]\s*$/.test(line.text)) settled.add(number);
  }
  // A clean line whose number the first pass lost still owns its text; a masked copy of it is the
  // same printed entry and must not be pasted onto the fragment beside it.
  const printed = base
    .filter((line) => !looksBroken(line.text) && /[:;।.]\s*$/.test(line.text))
    .map((line) => lineBody(line.text));
  const alreadyPrinted = (text: string) => {
    const body = lineBody(text);
    return body.length >= 12 && printed.some((seen) => seen === body || seen.startsWith(`${body} `));
  };
  // One masked reading belongs to exactly one first-pass line: pair closest first, and never across
  // an entry number, so a broken line cannot take the entry printed just above or below it.
  const pairs: { at: number; index: number; gap: number }[] = [];
  out.forEach((line, at) => {
    // Never let a leader re-read overwrite or corrupt a line that already holds a valid URL/email or memo digits.
    if (/www\.[a-z0-9-]+(?:\.[a-z0-9-]+)+/i.test(line.text) || EMAIL_ADDRESS.test(line.text)) return;
    if (/সূত্র:\s*[১-৯০-৯].*[০-৯]{2}\.[০-৯]{2}/u.test(line.text)) return;
    const endsClean = /[:;।.]\s*$/.test(line.text);
    if (!looksBroken(line.text) && !(punctuated && !endsClean)) return;
    const number = entryNumber(line.text);
    const lineHead = lineBody(line.text).replace(/[^\u0980-\u09FF]/g, "").slice(0, 4);
    masked.forEach((reading, index) => {
      const gap = Math.abs(reading.y - line.y);
      if (gap > Math.max(9, line.size * 1.8)) return;
      const reads = entryNumber(reading.text);
      if (number !== null && reads !== null && reads !== number) return;
      if (number === null && gap > Math.max(6, line.size * 0.78)) {
        const readHead = lineBody(reading.text).replace(/[^\u0980-\u09FF]/g, "").slice(0, 4);
        if (!lineHead || !readHead || lineHead !== readHead) return;
      }
      if (reads !== null && settled.has(reads)) return;
      if (alreadyPrinted(reading.text)) return;
      if (/^[০-৯]{5,}/.test(reading.text) && !/^[০-৯]{5,}/.test(line.text)) return;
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
    const endsClean = /[:;।.]\s*$/.test(line.text);
    const longer = bengaliLetters(reading.text) > bengaliLetters(line.text) + 3;
    const completed = !endsClean && /[:;।.]\s*$/.test(reading.text) && bengaliLetters(reading.text) >= bengaliLetters(line.text) - 2;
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
    const twin = survivors.findIndex((other) => {
      if (Math.abs(other.y - line.y) > Math.max(18, line.size * 2.4)) return false;
      const overlap = Math.min(other.x1, line.x1) - Math.max(other.x0, line.x0);
      if (overlap < Math.min(other.x1 - other.x0, line.x1 - line.x0) * 0.5) return false;
      const otherNum = entryNumber(other.text);
      if (number !== null && otherNum === number) return true;
      const body = lineBody(line.text);
      const otherBody = lineBody(other.text);
      const bLen = body.replace(/[^\u0980-\u09FF]/g, "");
      const oLen = otherBody.replace(/[^\u0980-\u09FF]/g, "");
      if (number !== null && otherNum !== null && number !== otherNum) {
        return bLen.length >= 12 && bLen === oLen;
      }
      return bengaliLetters(body) >= 10 && bengaliLetters(otherBody) >= 10 && sameBengaliContent(otherBody, body);
    });
    if (twin < 0) survivors.push(line);
    else {
      const picked = better(survivors[twin], line);
      const twinNum = entryNumber(survivors[twin].text);
      survivors[twin] =
        number !== null && twinNum === number
          ? { ...picked, y: Math.max(survivors[twin].y, line.y) }
          : picked;
    }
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

/**
 * Shared duplicate detector for both multi-pass line merging and pre-repair deduplication.
 * Catches identical lines, exact-body adjacent drifted list numbers, and single visual line
 * fragments that duplicate one wrapped line of a taller multi-line item within ~26pt vertically.
 */
function isWrappedDuplicateLine(item: TextLine, line: TextLine): boolean {
  const itemText = item.text.replace(/\s+/g, " ").trim();
  const lineText = line.text.replace(/\s+/g, " ").trim();
  if (!itemText || !lineText) return false;
  if (samePlace(item, line)) return true;
  const yGap = Math.abs(item.y - line.y);
  const maxSize = Math.max(item.size || 10, line.size || 10);
  const numItem = entryNumber(itemText);
  const numLine = entryNumber(lineText);
  const itemBody = lineBody(itemText).replace(/[^\u0980-\u09FF]/g, "");
  const lineBodyLetters = lineBody(lineText).replace(/[^\u0980-\u09FF]/g, "");
  if (numItem !== null && numLine !== null && numItem !== numLine) {
    return yGap <= Math.max(12, maxSize * 1.1) && itemBody.length >= 12 && itemBody === lineBodyLetters;
  }
  const bandTol = Math.max(6, Math.min(9.5, maxSize * 0.68));
  if (yGap <= bandTol) {
    if (sameBengaliContent(itemText, lineText)) return true;
    if (itemBody.length >= 12 && itemBody === lineBodyLetters) return true;
    const itemCompact = repairOcrText(lineBody(itemText)).replace(/[^\u0980-\u09FFA-Za-z0-9০-৯]/g, "");
    const lineCompact = repairOcrText(lineBody(lineText)).replace(/[^\u0980-\u09FFA-Za-z0-9০-৯]/g, "");
    const overlap = Math.min(item.x1, line.x1) - Math.max(item.x0, line.x0);
    const narrower = Math.min(item.x1 - item.x0, line.x1 - line.x0);
    const sameCol = overlap > 0 && (narrower <= 0 || overlap >= narrower * 0.35);
    if (
      sameCol &&
      numItem === null &&
      numLine === null &&
      itemCompact.length >= 18 &&
      lineCompact.length >= 18 &&
      itemCompact.slice(0, 18) === lineCompact.slice(0, 18)
    ) {
      return true;
    }
  }
  if (yGap <= Math.min(20, maxSize * 1.65)) {
    const aB = itemText.replace(/[^\u0980-\u09FF]/g, "");
    const bB = lineText.replace(/[^\u0980-\u09FF]/g, "");
    if (aB.length >= 12 && aB === bB && numItem === null && numLine === null) return true;
    const isMarked = (s: string) => /^\s*(?:[•*-]|[০-৯0-9]{1,2}\s*[।.),])/.test(s);
    if (numItem === null || numLine === null || numItem === numLine) {
      const aNorm = repairOcrText(lineBody(itemText)).replace(/[^\u0980-\u09FFA-Za-z0-9]/g, "");
      const bNorm = repairOcrText(lineBody(lineText)).replace(/[^\u0980-\u09FFA-Za-z0-9]/g, "");
      const [shorter, longer] = aNorm.length <= bNorm.length ? [aNorm, bNorm] : [bNorm, aNorm];
      const shorterNum = aNorm.length <= bNorm.length ? numItem : numLine;
      const overlap = Math.min(item.x1, line.x1) - Math.max(item.x0, line.x0);
      const narrower = Math.min(item.x1 - item.x0, line.x1 - line.x0);
      const sameCol = overlap > 0 && (narrower <= 0 || overlap >= narrower * 0.35);
      // Distinct bullets whose opening words differ are separate items, never wrapped duplicates.
      const distinctBullets =
        isMarked(itemText) &&
        isMarked(lineText) &&
        aNorm.slice(0, 10) !== bNorm.slice(0, 10) &&
        !(numItem !== null && numItem === numLine);
      const bothCompleteEntries = /[;।?!]\s*$/.test(itemText) && /[;।?!]\s*$/.test(lineText);
      if (
        !distinctBullets &&
        sameCol &&
        shorter.length >= 12 &&
        longer.length >= shorter.length * 1.25 &&
        (shorterNum === null || numItem === numLine) &&
        (longer.startsWith(shorter.slice(0, 10)) || sameBengaliContent(itemText, lineText))
      ) {
        if (longer.includes(shorter)) return true;
        if (bothCompleteEntries) return false;
        const grams = new Set<string>();
        for (let i = 0; i < longer.length - 1; i += 1) grams.add(longer.slice(i, i + 2));
        let hits = 0;
        for (let i = 0; i < shorter.length - 1; i += 1) if (grams.has(shorter.slice(i, i + 2))) hits += 1;
        if (hits / Math.max(1, shorter.length - 1) >= 0.78) return true;
      }
    }
  }
  return false;
}

/** Joins a second read of the page's lower band, dropping lines the first pass already had. */
export function mergeLines(first: TextLine[], extra: TextLine[]): TextLine[] {
  const seen = new Set(first.map((line) => line.text.replace(/\s+/g, " ").trim()));
  const merged = [...first];
  for (const line of extra) {
    const key = line.text.replace(/\s+/g, " ").trim();
    if (!key || seen.has(key)) continue;
    const same = merged.findIndex((item) => isWrappedDuplicateLine(item, line));
    if (same >= 0) {
      const incomingIsWebOrMail = /^https?:|^www\.|\.(?:gov|com|org|edu|net)\b/i.test(line.text) || EMAIL_ADDRESS.test(line.text);
      const existingHasWebOrMail = /www\.|@/i.test(merged[same].text) || /\.(?:gov|com|org|edu|net)\b/i.test(merged[same].text);
      if (incomingIsWebOrMail && !existingHasWebOrMail) {
        seen.add(key);
        merged.push(line);
        continue;
      }
      if (entryNumber(merged[same].text) === null && entryNumber(line.text) !== null && (samePlace(merged[same], line) || bengaliLetters(line.text) >= bengaliLetters(merged[same].text))) {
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
    await worker.setParameters({ tessedit_pageseg_mode: "6" as PSM, preserve_interword_spaces: "1", user_defined_dpi: String(Math.round(72 * scale)) });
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
export const LIST_ENTRY = /^\s*[০-৯0-9]{1,2}\s*[।.),]\s*\S/;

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
  const maxSaneHoleChars = expected.length === 1 ? 150 : 210;
  const near = split.filter(
    (line) =>
      line.y > band.below.y - line.size * 0.5 &&
      line.y < band.above.y + line.size * 1.5 &&
      line.text.length <= maxSaneHoleChars &&
      !/[0-9]{2,}[\u0980-\u09FF]{2,}|[\u0980-\u09FF]{2,}[0-9]{2,}|[_₹]/.test(line.text) &&
      !/([০-৯0-9]){3,}(?:\s+[০-৯0-9+*-]{3,}){1,}/.test(line.text) &&
      (LIST_ENTRY.test(line.text) ? bengaliLetters(line.text) >= 4 : bengaliLetters(line.text) >= 8),
  );
  const inside = near.filter(
    (line) => line.y > band.below.y + line.size * 0.5 && line.y < band.above.y - line.size * 0.5,
  );
  if (expected.length === 0) {
    return near
      .map((line) => ({ ...line, text: repairOcrText(line.text), size: listSize }))
      .filter((line) => line.y >= band.below.y - 1 && line.y <= band.above.y - 3)
      .filter((line) => {
        if (isSootNoise(line.text) || looksBroken(line.text)) return false;
        const compactLen = Math.max(1, line.text.replace(/\s+/g, "").length);
        const bn = bengaliLetters(line.text);
        return (LIST_ENTRY.test(line.text) && bn >= 4) || (bn >= 8 && bn / compactLen >= 0.55);
      })
      .filter(
        (line) =>
          !sameBengaliContent(lineBody(line.text), lineBody(band.above.text)) &&
          !sameBengaliContent(lineBody(line.text), lineBody(band.below.text)),
      );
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
  // Single missing entry: if the crop failed to recover an unambiguous entry number, accept the
  // single clean Bengali line centered inside the hole (guarded against neighbor wrap duplication).
  if (placed.length === 0 && expected.length === 1) {
    const cleanInside = inside.filter(
      (line) =>
        !isSootNoise(line.text) &&
        !looksBroken(line.text) &&
        (LIST_ENTRY.test(line.text) ? bengaliLetters(line.text) >= 4 : bengaliLetters(line.text) >= 6) &&
        !sameBengaliContent(line.text, band.above.text) &&
        !sameBengaliContent(line.text, band.below.text),
    );
    if (cleanInside.length >= 1) {
      const midY = (band.above.y + band.below.y) / 2;
      cleanInside.sort((a, b) => Math.abs(a.y - midY) - Math.abs(b.y - midY));
      return [{ ...renumberEntry(cleanInside[0], expected[0]), size: listSize }];
    }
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
export function findGapBands(lines: TextLine[], pageHeight: number, grids: TableGrid[] = []): GapBand[] {
  if (lines.length < 3 || pageHeight <= 0) return [];
  const ordered = [...lines].sort((left, right) => right.y - left.y);
  const steps = ordered
    .slice(1)
    .map((line, index) => ordered[index].y - line.y)
    .filter((step) => step > 0)
    .sort((left, right) => left - right);
  if (steps.length === 0) return [];
  const spacing = steps[Math.floor(steps.length / 2)];
  const tightSpacing = steps[Math.floor(steps.length * 0.25)];
  const bimodal = tightSpacing > 0 && spacing >= tightSpacing * 1.35;
  const bands: GapBand[] = [];
  for (let index = 1; index < ordered.length; index += 1) {
    const upper = ordered[index - 1];
    const lower = ordered[index];
    const step = upper.y - lower.y;
    const isListBoundary = LIST_ENTRY.test(upper.text) || LIST_ENTRY.test(lower.text);
    const listGap = missingEntryNumbers(upper.text, lower.text).length > 0 && step > spacing * 1.2;
    const tightListGap = isListBoundary && step > spacing * 1.55;
    const droppedWrappedLineGap =
      bimodal &&
      !isListBoundary &&
      step >= tightSpacing * 1.95 &&
      (/^\s*[•*-]/.test(upper.text) || !/[।!?:ঃ]\s*$/.test(upper.text)) &&
      Math.abs(upper.x0 - lower.x0) <= 36;
    if ((step < spacing * 1.7 && !listGap && !tightListGap && !droppedWrappedLineGap) || step > pageHeight * 0.3) continue;
    const from = lower.y + (lower.size || 10) * 0.4;
    let to = upper.y - (upper.size || 10) * 0.14;
    if (to - from < spacing * 0.5) continue;
    if (!listGap && grids.length > 0) {
      let skipInsideTable = false;
      for (const g of grids) {
        const gTop = pageHeight - g.y0 / SCAN_SCALE;
        const gBot = pageHeight - g.y1 / SCAN_SCALE;
        if (from >= gBot - 8 && to <= gTop + 8) {
          skipInsideTable = true;
          break;
        }
        // When a gap spans across a table's bottom border down to the first paragraph below it,
        // clamp the crop below the table rather than dropping the missing heading/line below the table.
        if (from < gBot - 10 && to >= gBot - 8) {
          to = Math.min(to, gBot - 2);
        }
      }
      if (skipInsideTable || to - from < spacing * 0.5) continue;
    }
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
  getBenWorker?: () => Promise<Worker>,
  grids: TableGrid[] = [],
): Promise<TextLine[]> {
  if (canvas.width <= 0 || canvas.height <= 0) return [];
  const pageHeight = canvas.height / scale;
  // A crop cut exactly to the hole leaves Tesseract without ascenders or descenders to work from,
  // and it reads nothing. Half a line of the entries above and below is the context it needs —
  // except when directly beneath a table border, where crossing into the border ruins line segmentation.
  const pad = Math.round(14 * scale);
  let top = Math.max(0, Math.round(band.top * scale) - pad);
  let touchesTableBottom = false;
  for (const g of grids) {
    const gBotPt = pageHeight - g.y1 / SCAN_SCALE;
    if (band.above.y >= gBotPt - 4 && pageHeight - band.top <= gBotPt + 16) {
      touchesTableBottom = true;
      top = Math.max(top, Math.round((pageHeight - gBotPt + 1.5) * scale));
    }
  }
  const bottom = Math.min(canvas.height, Math.round((band.top + band.height) * scale) + pad);
  const height = bottom - top;
  if (height < 24) return [];
  const crop = document.createElement("canvas");
  crop.width = canvas.width * 2;
  crop.height = height * 2;
  try {
    const context = crop.getContext("2d", { willReadFrequently: true });
    if (!context) return [];
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, crop.width, crop.height);
    context.filter = "grayscale(1) contrast(1.45)";
    context.drawImage(canvas, 0, top, canvas.width, height, 0, 0, crop.width, crop.height);
    context.filter = "none";
    const shift = (canvas.height - top - height) / scale;
    // Sparse text keeps a short entry and its printed number as one line instead of letting layout
    // analysis merge it into the entry above; dense mode is the fallback when it finds nothing inside.
    const reads: Array<{ mode: number; lines: TextLine[] }> = [];
    for (const mode of ["11", "6"]) {
      await worker.setParameters({ tessedit_pageseg_mode: mode as PSM, preserve_interword_spaces: "1", user_defined_dpi: "350" });
      const { data } = await worker.recognize(crop, {}, { blocks: true });
      const lines = cropLines(data, height, shift, scale);
      reads.push({ mode: Number(mode), lines });
      if (holeLines(band, lines).length > 0) break;
    }
    await worker.setParameters(PASSES[0].options);
    // An entry whose words are followed by a long dotted leader often reads only as leader soot when
    // neighbor lines are in frame. Cropping strictly inside the gap and cutting off the right-side
    // dotted leader recovers faint entries like "১১. সিভিল সার্জন".
    const recoveredFull = holeLines(
      band,
      reads.flatMap((read) => read.lines),
    ).filter(
      (line) =>
        bengaliLetters(line.text) >= 8 &&
        !looksBroken(line.text) &&
        !sameBengaliContent(lineBody(line.text), lineBody(band.above.text)) &&
        !sameBengaliContent(lineBody(line.text), lineBody(band.below.text)),
    );
    const expected = missingEntryNumbers(band.above.text, band.below.text);
    const hasHeadingBelowTable = touchesTableBottom && recoveredFull.some((l) => !LIST_ENTRY.test(l.text));
    if (touchesTableBottom && expected.length === 0 && !hasHeadingBelowTable) {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, crop.width, crop.height);
      context.filter = "grayscale(1) contrast(1.24)";
      context.drawImage(canvas, 0, top, canvas.width, height, 0, 0, crop.width, crop.height);
      context.filter = "none";
      stripCellUnderline(context, crop.width, crop.height);
      await worker.setParameters({ tessedit_pageseg_mode: "6" as PSM, preserve_interword_spaces: "1", user_defined_dpi: "350" });
      const { data } = await worker.recognize(crop, {}, { blocks: true });
      await worker.setParameters(PASSES[0].options);
      const unlinedLines = cropLines(data, height, shift, scale);
      if (holeLines(band, unlinedLines).length > 0) {
        return unlinedLines;
      }
    }
    const bothListSides = LIST_ENTRY.test(band.above.text) && LIST_ENTRY.test(band.below.text);
    const narrowSourceWidth = expected.length > 0 || bothListSides ? Math.round(canvas.width * 0.44) : canvas.width;
    if (
      !touchesTableBottom &&
      recoveredFull.length === 0 &&
      narrowSourceWidth > 0 &&
      (expected.length > 0 || LIST_ENTRY.test(band.above.text) || LIST_ENTRY.test(band.below.text))
    ) {
      // Give thin isolated crops ~1.5pt breathing room and use up=2 so Tesseract LSTM does not abort
      // on an oversized/starved strip. Run pure-Bengali decoder as fallback on faint dotted rows.
      const isoTop = Math.max(0, Math.round((band.top - 1.5) * scale));
      const isoBottom = Math.min(canvas.height, Math.round((band.top + band.height + 1.5) * scale));
      const isoH = isoBottom - isoTop;
      if (isoH >= 12) {
        const whitePad = 24;
        const up = 2;
        const narrow = document.createElement("canvas");
        narrow.width = Math.max(1, Math.round(narrowSourceWidth * up) + whitePad * 2);
        narrow.height = Math.round(isoH * up) + whitePad * 2;
        try {
          const narrowContext = narrow.getContext("2d", { willReadFrequently: true });
          if (narrowContext) {
            for (const contrast of ["grayscale(1) contrast(1.38)"]) {
              let foundInContrast = false;
              narrowContext.fillStyle = "#ffffff";
              narrowContext.fillRect(0, 0, narrow.width, narrow.height);
              narrowContext.imageSmoothingEnabled = true;
              narrowContext.imageSmoothingQuality = "high";
              narrowContext.filter = contrast;
              narrowContext.drawImage(
                canvas,
                0,
                isoTop,
                narrowSourceWidth,
                isoH,
                whitePad,
                whitePad,
                Math.round(narrowSourceWidth * up),
                Math.round(isoH * up),
              );
              narrowContext.filter = "none";
              // Strip horizontal dotted leader runs directly inside the gap crop so short entries
              // followed by wide leaders ("১১. সিভিল সার্জন, .........") aren't drowned in dot soot.
              const nImg = narrowContext.getImageData(0, 0, narrow.width, narrow.height);
              const nData = nImg.data;
              const maxDotH = Math.max(4, Math.round(scale * up * 2.0));
              const minDotRun = Math.round(10 * scale * up);
              const colTall: number[] = [];
              for (let x = 0; x < narrow.width; x += 1) {
                let longest = 0;
                let cur = 0;
                for (let y = 0; y < narrow.height; y += 1) {
                  if (nData[(y * narrow.width + x) * 4] < LEADER_INK) {
                    cur += 1;
                    if (cur > longest) longest = cur;
                  } else {
                    cur = 0;
                  }
                }
                colTall.push(longest);
              }
              let blanked = false;
              for (let s = 0; s < colTall.length; ) {
                if (colTall[s] > maxDotH) {
                  s += 1;
                  continue;
                }
                let e = s;
                while (e < colTall.length && colTall[e] <= maxDotH) e += 1;
                let dots = 0;
                for (let x = s; x < e; x += 1) if (colTall[x] >= 1) dots += 1;
                let afterInk = false;
                for (let x = Math.max(0, s - Math.round(8 * scale * up)); x < s; x += 1) if (colTall[x] > maxDotH) afterInk = true;
                if (e - s >= minDotRun && dots >= 4 && afterInk) {
                  for (let x = s; x < e; x += 1) {
                    for (let y = 0; y < narrow.height; y += 1) {
                      const p = (y * narrow.width + x) * 4;
                      nData[p] = 255;
                      nData[p + 1] = 255;
                      nData[p + 2] = 255;
                    }
                  }
                  blanked = true;
                }
                s = e;
              }
              if (blanked) narrowContext.putImageData(nImg, 0, 0);
              const isoShiftY = (canvas.height - isoTop - isoH) / scale;
              const effScale = scale * up;
              const listSize = Math.max(7, Math.min(band.above.size, band.below.size));
              const acceptNarrow = (rawData: unknown) =>
                toLines(rawData, narrow.height, narrow.width, effScale)
                  .map((l) => ({
                    ...l,
                    size: listSize,
                    x0: l.x0 - whitePad / effScale,
                    x1: l.x1 - whitePad / effScale,
                    y: isoShiftY + l.y - whitePad / effScale,
                  }))
                  .filter(
                    (line) =>
                      !sameBengaliContent(lineBody(line.text), lineBody(band.above.text)) &&
                      !sameBengaliContent(lineBody(line.text), lineBody(band.below.text)) &&
                      ((expected.length > 0 && expected.includes(entryNumber(line.text) ?? "")) ||
                        LIST_ENTRY.test(line.text) ||
                        bengaliLetters(line.text) >= 5),
                  );

              for (const mode of ["6", "7"]) {
                await worker.setParameters({ tessedit_pageseg_mode: mode as PSM, preserve_interword_spaces: "1", user_defined_dpi: "350" });
                const { data } = await worker.recognize(narrow, {}, { blocks: true });
                const mapped = acceptNarrow(data);
                if (holeLines(band, mapped).some((line) => (LIST_ENTRY.test(line.text) ? bengaliLetters(line.text) >= 4 : bengaliLetters(line.text) >= 5) && !looksBroken(line.text))) {
                  reads.push({ mode: Number(mode), lines: mapped });
                  foundInContrast = true;
                  break;
                }
              }
              if (!foundInContrast && getBenWorker) {
                const bw = await getBenWorker();
                await bw.setParameters({ tessedit_pageseg_mode: "6" as PSM, preserve_interword_spaces: "1", user_defined_dpi: "350" });
                const benRead = await bw.recognize(narrow, {}, { blocks: true });
                const benMapped = acceptNarrow(benRead.data);
                if (holeLines(band, benMapped).some((line) => (LIST_ENTRY.test(line.text) ? bengaliLetters(line.text) >= 4 : bengaliLetters(line.text) >= 5)) || benMapped.some((line) => bengaliLetters(line.text) >= 6)) {
                  reads.push({ mode: 6, lines: benMapped });
                  foundInContrast = true;
                }
              }
              if (foundInContrast) break;
            }
            await worker.setParameters(PASSES[0].options);
          }
        } finally {
          narrow.width = 0;
          narrow.height = 0;
        }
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
  const nearLineIndex = (y: number, size: number, broad = false) => {
    const tolerance = broad ? Math.max(22, size * 2.2) : Math.max(8, size * 0.9);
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
      const localPart = `${hint.text.split("@")[0]}@`;
      let idx = nearLineIndex(hint.y, hint.size, true);
      if (idx < 0 || !(/ই[- ]?মেইল/i.test(out[idx].text) || out[idx].text.toLowerCase().includes(localPart))) {
        idx = out.findIndex(
          (l) => /ই[- ]?মেইল/i.test(l.text) || l.text.toLowerCase().includes(localPart),
        );
      }
      if (idx >= 0) {
        const nextEmailLine = /ই[- ]?মেইল|e-?mail/i.test(out[idx].text)
          ? `ই-মেইল: ${hint.text}`
          : replaceEmailInLine(out[idx].text, hint.text);
        out[idx] = { ...out[idx], text: nextEmailLine };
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
    } else if (hint.kind === "english") {
      const idx = nearLineIndex(hint.y, hint.size);
      if (idx < 0) continue;
      const current = out[idx].text;
      if (current.includes(hint.text)) continue;
      const hintWords = hint.text.split(/\s+/);
      if (hintWords.length >= 2) {
        // Repair multi-word English phrases when OCR kept the exact word count with minor character slips.
        const esc = hintWords.map((w) => `[A-Za-z0-9]{${Math.max(2, w.length - 2)},${w.length + 2}}`).join("\\s+");
        const m = new RegExp(`(?<![A-Za-z])${esc}(?![A-Za-z])`).exec(current);
        if (m) {
          const sameInitials = m[0]
            .split(/\s+/)
            .filter((w, at) => w[0]?.toLowerCase() === hintWords[at]?.[0]?.toLowerCase()).length;
          if (sameInitials >= Math.ceil(hintWords.length * 0.65)) {
            out[idx] = { ...out[idx], text: `${current.slice(0, m.index)}${hint.text}${current.slice(m.index + m[0].length)}` };
            changed = true;
          }
        }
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
  grids: TableGrid[] = [],
  getEngWorker?: () => Promise<Worker>,
): Promise<TextLine[]> {
  if (canvas.width <= 0 || canvas.height <= 0 || hints.length === 0) return [];
  const pageHeight = canvas.height / scale;
  const bandHints = hints.filter((hint) => {
    const isUrl = hint.kind === "url" || (/^www\./i.test(hint.text) && !/@/.test(hint.text));
    const isEmail = hint.kind === "email" || /@/.test(hint.text);
    if ((!isUrl && !isEmail) || hint.x1 - hint.x0 < 20) {
      return false;
    }
    if (hint.y <= pageHeight * 0.03 || hint.y >= pageHeight * 0.97) return false;
    if (grids.some((g) => hint.y >= pageHeight - g.y1 / SCAN_SCALE - 4 && hint.y <= pageHeight - g.y0 / SCAN_SCALE + 4)) {
      return false;
    }
    if (hint.kind === "url") {
      return !lines.some((l) => l.text.toLowerCase().includes(hint.text.toLowerCase()));
    }
    if (isUrl) {
      return !lines.some((l) => Math.abs(l.y - hint.y) <= Math.max(10, hint.size) && /www\.|\.(?:gov|com|org|edu|net)\b/i.test(l.text));
    }
    if (isEmail) {
      return !lines.some((l) => EMAIL_ADDRESS.test(l.text) && Math.abs(l.y - hint.y) <= Math.max(10, hint.size));
    }
    return false;
  });
  if (bandHints.length === 0) return [];

  const groups: Array<{ y: number; x0: number; x1: number; size: number; urlOrEmail: boolean; isUrl: boolean; hasEmail: boolean }> = [];
  // Prioritize URL and email bands first; cap generic missed-band re-reads at 4 to keep OCR brisk.
  const orderedHints = [...bandHints].sort((a, b) => {
    const aSpecial = a.kind === "url" || a.kind === "email" || /www\.|@/i.test(a.text) ? 1 : 0;
    const bSpecial = b.kind === "url" || b.kind === "email" || /www\.|@/i.test(b.text) ? 1 : 0;
    if (aSpecial !== bSpecial) return bSpecial - aSpecial;
    return b.y - a.y;
  });
  let genericCount = 0;
  for (const hint of orderedHints) {
    const isUrl = hint.kind === "url" || (/www\./i.test(hint.text) && !/@/.test(hint.text));
    const hasEmail = hint.kind === "email" || /@/.test(hint.text);
    const isUrlOrEmail = isUrl || hasEmail;
    if (!isUrlOrEmail && genericCount >= 4) continue;
    const prev = groups.find((g) => Math.abs(g.y - hint.y) <= (isUrlOrEmail ? 3 : 10));
    if (prev) {
      prev.size = Math.max(prev.size, hint.size);
      prev.x0 = Math.min(prev.x0, hint.x0);
      prev.x1 = Math.max(prev.x1, hint.x1);
      prev.urlOrEmail = prev.urlOrEmail || isUrlOrEmail;
      prev.isUrl = prev.isUrl || isUrl;
      prev.hasEmail = prev.hasEmail || hasEmail;
    } else {
      groups.push({ y: hint.y, x0: hint.x0, x1: hint.x1, size: hint.size, urlOrEmail: isUrlOrEmail, isUrl, hasEmail });
      if (!isUrlOrEmail) genericCount += 1;
    }
    if (groups.length >= 6) break;
  }

  const pageWidth = canvas.width / scale;
  const found: TextLine[] = [];
  for (const band of groups) {
    const padPt = band.urlOrEmail ? Math.max(6, band.size * 0.72) : Math.max(7.5, band.size * 0.78);
    const padPx = Math.round(padPt * scale);
    const centerPx = canvas.height - band.y * scale;
    const top = Math.max(0, Math.round(centerPx - padPx));
    const bottom = Math.min(canvas.height, Math.round(centerPx + padPx));
    const height = bottom - top;
    if (height < 10) continue;

    // Crop horizontally only for narrow URL/email targets; scan full width on acronym headings.
    const narrowHint = band.urlOrEmail;
    const left = narrowHint ? Math.max(0, Math.round((band.x0 - 20) * scale)) : 0;
    const right = narrowHint
      ? Math.min(canvas.width, Math.round(Math.min(pageWidth, band.x1 + 24) * scale))
      : canvas.width;
    const width = right - left;
    if (width < 20) continue;

    const up = band.urlOrEmail ? (scale >= 3 ? 2.4 : 3.2) : 2;
    const whitePad = band.urlOrEmail ? 20 : 0;
    const crop = document.createElement("canvas");
    crop.width = Math.round(width * up) + whitePad * 2;
    crop.height = Math.round(height * up) + whitePad * 2;
    try {
      const ctx = crop.getContext("2d", { willReadFrequently: true });
      if (!ctx) continue;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, crop.width, crop.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.filter = band.urlOrEmail ? "grayscale(1) contrast(1.25)" : "grayscale(1) contrast(1.28)";
      ctx.drawImage(canvas, left, top, width, height, whitePad, whitePad, Math.round(width * up), Math.round(height * up));
      ctx.filter = "none";
      if (!band.urlOrEmail) {
        stripCellUnderline(ctx, crop.width, crop.height);
      }
      await worker.setParameters({
        tessedit_pageseg_mode: (band.urlOrEmail ? "7" : "6") as PSM,
        preserve_interword_spaces: "1",
        user_defined_dpi: "350",
      });
      const { data } = await worker.recognize(crop, {}, { blocks: true });
      await worker.setParameters(PASSES[0].options);
      const shiftY = (canvas.height - top - height) / scale;
      const shiftX = (left - whitePad / up) / scale;
      const effScale = scale * up;
      const mapped = toLines(data, crop.height, crop.width, effScale).map((rawLine) => ({
        ...rawLine,
        x0: rawLine.x0 + shiftX,
        x1: rawLine.x1 + shiftX,
        y: shiftY + rawLine.y - whitePad / effScale,
      }));
      let recoveredBandEmail: TextLine | null = null;
      if (band.hasEmail && !mapped.some((l) => EMAIL_ADDRESS.test(repairOcrText(l.text)))) {
        const spanPt = band.x1 - band.x0;
        const hasLabel = mapped.some((l) => /ই[- ]?মেইল|e-?mail/i.test(l.text));
        for (const frac of [0.23, 0.27, 0.31]) {
          if (recoveredBandEmail) break;
          const subLeft = Math.max(0, Math.round((band.x0 + spanPt * frac) * scale));
          const subRight = Math.min(canvas.width, Math.round(Math.min(pageWidth, band.x1 + 14) * scale));
          const subW = subRight - subLeft;
          if (subW < 40) continue;
          const sub = document.createElement("canvas");
          sub.width = Math.round(subW * 3) + whitePad * 2;
          sub.height = Math.round(height * 3) + whitePad * 2;
          try {
            const sctx = sub.getContext("2d", { willReadFrequently: true });
            if (!sctx) continue;
            sctx.fillStyle = "#ffffff";
            sctx.fillRect(0, 0, sub.width, sub.height);
            sctx.imageSmoothingEnabled = true;
            sctx.imageSmoothingQuality = "high";
            sctx.filter = "grayscale(1) contrast(1.18)";
            sctx.drawImage(canvas, subLeft, top, subW, height, whitePad, whitePad, Math.round(subW * 3), Math.round(height * 3));
            sctx.filter = "none";
            stripCellUnderline(sctx, sub.width, sub.height);
            const activeEng = getEngWorker ? await getEngWorker() : worker;
            await activeEng.setParameters({ tessedit_pageseg_mode: "7" as PSM, preserve_interword_spaces: "1", user_defined_dpi: "350" });
            const subRead = await activeEng.recognize(sub, {}, { blocks: true });
            if (!getEngWorker) await worker.setParameters(PASSES[0].options);
            const cleaned = repairOcrText((subRead.data.text ?? "").replace(/\s*@\s*/g, "@").replace(/\s*\.\s*/g, "."));
            const m = EMAIL_ADDRESS.exec(cleaned)?.[0];
            if (m) {
              recoveredBandEmail = {
                spans: [],
                cells: [],
                text: `${hasLabel ? "ই-মেইল: " : ""}${m.toLowerCase()}`,
                x0: band.x0,
                x1: band.x1,
                y: band.y,
                size: band.size,
                bold: false,
                align: "right",
              };
            }
          } finally {
            sub.width = 0;
            sub.height = 0;
          }
        }
      }
      if (recoveredBandEmail) {
        found.push(recoveredBandEmail);
        continue;
      }
      for (const line of mapped) {
        const yTol = band.urlOrEmail ? Math.max(12, band.size * 1.4) : Math.max(10, band.size * 1.2);
        if (Math.abs(line.y - band.y) > yTol) continue;
        const normalizedText = repairOcrText(
          line.text
            .replace(/\b(www\.[a-z0-9-]+(?:\.[a-z0-9-]+)*)\s*[,;.]\s*(gov|com|org|edu|net)\s*[,;.]\s*(bd)\b/gi, "$1.$2.$3")
            .replace(/\b(www\.[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:gov|com|org|edu|net))\s+(bd)\b/gi, "$1.$2"),
        );
        const candidate = normalizedText === line.text ? line : { ...line, text: normalizedText };
        if (band.urlOrEmail) {
          if (
            bengaliLetters(candidate.text) >= 3 ||
            /[a-z0-9.-]+\.[a-z]{2,}/i.test(candidate.text) ||
            EMAIL_ADDRESS.test(candidate.text)
          ) {
            found.push(candidate);
          }
        } else if (bengaliLetters(candidate.text) >= 6 && !looksBroken(candidate.text)) {
          found.push(candidate);
        }
      }
    } finally {
      crop.width = 0;
      crop.height = 0;
    }
  }
  return found;
}

/**
 * Re-reads the bottom signature band when a letter has a signature block near the footer but no
 * email address was recovered below it, stripping underlines so `ই-মেইল: info@...` isn't lost.
 */
async function readSignatureFooterBand(
  canvas: HTMLCanvasElement,
  lines: TextLine[],
  worker: OcrWorker,
  scale = RENDER_SCALE,
): Promise<TextLine[]> {
  if (canvas.width <= 0 || canvas.height <= 0 || lines.length === 0) return [];
  const pageHeight = canvas.height / scale;
  const pageWidth = canvas.width / scale;
  const sortedByY = [...lines].sort((a, b) => a.y - b.y);
  const lowestLine = sortedByY[0];
  const lowest = lowestLine.y;
  if (lowest > pageHeight * 0.45) return [];
  const bandBottomPt = Math.max(12, Math.min(pageHeight * 0.28, lowest + 16));
  const top = Math.max(0, Math.round(canvas.height - bandBottomPt * scale));
  const height = canvas.height - top;
  if (height < 24) return [];
  // Restrict horizontally to the signature column so stripCellUnderline detects the short email underline.
  const left = Math.max(
    Math.round(pageWidth * 0.34 * scale),
    lowestLine.x0 > pageWidth * 0.2 ? Math.round((lowestLine.x0 - 40) * scale) : Math.round(pageWidth * 0.38 * scale),
  );
  const right = Math.min(canvas.width, Math.round(Math.max(lowestLine.x1 + 90, pageWidth * 0.94) * scale));
  const width = right - left;
  if (width < 40 || !rectHasInk(canvas, left, top, right, canvas.height, 14)) return [];
  const up = scale >= 3 ? 2.0 : 2.6;
  const pad = 20;
  const crop = document.createElement("canvas");
  crop.width = Math.round(width * up) + pad * 2;
  crop.height = Math.round(height * up) + pad * 2;
  try {
    const ctx = crop.getContext("2d", { willReadFrequently: true });
    if (!ctx) return [];
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, crop.width, crop.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.filter = "grayscale(1) contrast(1.25)";
    ctx.drawImage(canvas, left, top, width, height, pad, pad, Math.round(width * up), Math.round(height * up));
    ctx.filter = "none";
    stripCellUnderline(ctx, crop.width, crop.height);
    await worker.setParameters({ tessedit_pageseg_mode: "6" as PSM, preserve_interword_spaces: "1", user_defined_dpi: "350" });
    const { data } = await worker.recognize(crop, {}, { blocks: true });
    await worker.setParameters(PASSES[0].options);
    const shiftY = (canvas.height - top - height) / scale;
    const shiftX = (left - pad / up) / scale;
    const effScale = scale * up;
    const rawLines = toLines(data, crop.height, crop.width, effScale).map((l) => ({
      ...l,
      text: repairOcrText(l.text.replace(/\s*@\s*/g, "@").replace(/([a-z0-9._%+-]+@[a-z0-9-]+)\s*[,;.]\s*(gov|com|org|net|bd)/gi, "$1.$2")),
      x0: l.x0 + shiftX,
      x1: l.x1 + shiftX,
      y: shiftY + l.y - pad / effScale,
    }));
    return rawLines.filter(
      (l) =>
        EMAIL_ADDRESS.test(l.text) ||
        EMAIL_LINE.test(l.text) ||
        (bengaliLetters(l.text) >= 6 && !looksBroken(l.text) && !isSootNoise(l.text)),
    );
  } finally {
    crop.width = 0;
    crop.height = 0;
  }
}

const EMAIL_LINE = /(?:^|\s)(?:ই[- ]?মেইল|e-?mail)(?!ে)\s*[:\-–—]/i;
const EMAIL_ADDRESS = /[A-Za-z0-9][A-Za-z0-9._%+-]*@[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*(?:\.[A-Za-z0-9]+)*\.[A-Za-z]{2,}/;

/** Keeps the line's label and swaps its ruined tail for an address the line read actually gave. */
export function replaceEmailInLine(text: string, email: string): string {
  const label = /^(.*?(?:ই[- ]?মেইল|e-?mail)\s*[:\-–—]?\s*)/i.exec(text);
  if (!label) return text;
  const cleanLabel = label[1].replace(/([-–—])\s*\.\s*$/, "$1");
  return `${cleanLabel}${email.toLowerCase()}`;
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
  getEngWorker?: () => Promise<Worker>,
): Promise<TextLine[]> {
  if (canvas.width <= 0 || canvas.height <= 0) return lines;
  const targets = lines.filter(
    (line) =>
      EMAIL_LINE.test(line.text) &&
      (!EMAIL_ADDRESS.test(line.text) || /@[A-Za-z0-9-]+\.(?:gov|edu|ac)\b(?!\.[a-z]{2,})/i.test(line.text)),
  );
  if (targets.length === 0) return lines;
  const activeWorker = getEngWorker ? await getEngWorker() : worker;
  const repaired = [...lines];
  let changed = false;
  for (const line of targets) {
    const left = Math.max(0, Math.round(line.x0 * scale) - Math.round(6 * scale));
    const right = Math.min(canvas.width, Math.round(line.x1 * scale) + Math.round(28 * scale));
    const top = Math.max(0, Math.round(canvas.height - (line.y + line.size * 1.8) * scale));
    const bottom = Math.min(canvas.height, Math.round(canvas.height - (line.y - line.size * 0.9) * scale));
    const width = right - left;
    const height = bottom - top;
    if (width < 20 || height < 8) continue;
    const up = scale >= 3 ? 2.4 : 3;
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
      context.imageSmoothingQuality = "high";
      context.filter = "grayscale(1) contrast(1.22)";
      context.drawImage(canvas, left, top, width, height, pad, pad, Math.round(width * up), Math.round(height * up));
      context.filter = "none";
      stripCellUnderline(context, crop.width, crop.height);
      await activeWorker.setParameters({ tessedit_pageseg_mode: "7" as PSM, preserve_interword_spaces: "1", user_defined_dpi: "350" });
      const { data } = await activeWorker.recognize(crop, {}, { blocks: true });
      if (!getEngWorker) await worker.setParameters(PASSES[0].options);
      const rawText = repairOcrText((data.text ?? "").replace(/\s*@\s*/g, "@").replace(/\s*\.\s*/g, "."));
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
              tctx.imageSmoothingQuality = "high";
              tctx.filter = "grayscale(1) contrast(1.24)";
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
              await activeWorker.setParameters({ tessedit_pageseg_mode: "7" as PSM, preserve_interword_spaces: "1", user_defined_dpi: "350" });
              const tailRead = await activeWorker.recognize(tailCrop, {}, { blocks: true });
              if (!getEngWorker) await worker.setParameters(PASSES[0].options);
              const tailRaw = repairOcrText((tailRead.data.text ?? "").replace(/\s*@\s*/g, "@").replace(/\s*\.\s*/g, "."));
              found = EMAIL_ADDRESS.exec(tailRaw)?.[0];
            }
          } finally {
            tailCrop.width = 0;
            tailCrop.height = 0;
          }
        }
      }
      if (!found) continue;
      const existingEmail = EMAIL_ADDRESS.exec(line.text)?.[0];
      if (existingEmail && found.toLowerCase() === existingEmail.toLowerCase()) continue;
      if (existingEmail && !found.toLowerCase().startsWith(existingEmail.toLowerCase())) continue;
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

/**
 * Re-reads isolated garbled URL/email tokens (e.g. `170151৫...` or `"৭ৰ৭,150.00%.00` or
 * `(১৮১৮১, 8া11.09%.00)` from pure-Bengali passes) using the English LSTM worker.
 */
async function repairGarbledUrlAndEmailLines(
  canvas: HTMLCanvasElement,
  lines: TextLine[],
  scale: number,
  getEngWorker: () => Promise<Worker>,
): Promise<TextLine[]> {
  if (canvas.width <= 0 || canvas.height <= 0 || lines.length === 0) return lines;
  const urlRe = /(?:https?:\/\/)?www\.[a-z0-9-]+(?:\.[a-z0-9-]+)+\.(?:gov|bd|org|edu|com|net)\b/i;
  const garbledUrlParenRe = /\(\s*[০-৯0-9%/.,\s\u0980-\u09FF]{5,30}\.(?:00|bd|89|09|gov|20)[^)]*\)/i;
  const targets = lines.filter((line) => {
    const t = line.text.trim();
    if (EMAIL_ADDRESS.test(t) || urlRe.test(t)) return false;
    if (garbledUrlParenRe.test(t)) return true;
    const isShortNonBengaliMeta =
      t.length >= 6 &&
      t.length <= 28 &&
      bengaliLetters(t) <= 4 &&
      /[.,%@]|\.(?:00|80|bd)/i.test(t) &&
      (/[0-9০-৯]{3,}/.test(t) || /["'৭৮][.,]/.test(t));
    if (!isShortNonBengaliMeta) return false;
    return lines.some(
      (other) =>
        other !== line &&
        other.y > line.y &&
        other.y - line.y <= 34 &&
        /(?:ঢাকা|সচিবালয়|উপসচিব|মহাপরিচালক|ফোন)/.test(other.text),
    );
  });
  if (targets.length === 0) return lines;
  const eng = await getEngWorker();
  const out = [...lines];
  let changed = false;
  for (const line of targets) {
    const padX = Math.round(10 * scale);
    const padY = Math.round(6 * scale);
    const left = Math.max(0, Math.round(line.x0 * scale) - padX);
    const right = Math.min(canvas.width, Math.round(line.x1 * scale) + padX * 2);
    const top = Math.max(0, Math.round(canvas.height - (line.y + (line.size || 10) * 1.45) * scale) - padY);
    const bottom = Math.min(canvas.height, Math.round(canvas.height - (line.y - (line.size || 10) * 0.6) * scale) + padY);
    const w = right - left;
    const h = bottom - top;
    if (w < 20 || h < 8) continue;
    const up = scale >= 3 ? 2.4 : 3.2;
    const pad = 20;
    const crop = document.createElement("canvas");
    crop.width = Math.round(w * up) + pad * 2;
    crop.height = Math.round(h * up) + pad * 2;
    try {
      const ctx = crop.getContext("2d", { willReadFrequently: true });
      if (!ctx) continue;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, crop.width, crop.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.filter = "grayscale(1) contrast(1.18)";
      ctx.drawImage(canvas, left, top, w, h, pad, pad, Math.round(w * up), Math.round(h * up));
      ctx.filter = "none";
      await eng.setParameters({ tessedit_pageseg_mode: "7" as PSM, preserve_interword_spaces: "1", user_defined_dpi: "350" });
      const res = await eng.recognize(crop);
      const raw = repairOcrText((res.data.text ?? "").replace(/\s*@\s*/g, "@").replace(/\s*\.\s*/g, "."));
      const emailHit = EMAIL_ADDRESS.exec(raw)?.[0];
      const urlHit = urlRe.exec(raw)?.[0];
      const idx = out.indexOf(line);
      if (idx < 0) continue;
      if (emailHit && !garbledUrlParenRe.test(line.text)) {
        out[idx] = { ...line, text: EMAIL_LINE.test(line.text) ? replaceEmailInLine(line.text, emailHit) : emailHit.toLowerCase() };
        changed = true;
      } else if (urlHit) {
        if (garbledUrlParenRe.test(line.text)) {
          out[idx] = { ...line, text: line.text.replace(garbledUrlParenRe, `(${urlHit.toLowerCase()})`) };
        } else {
          out[idx] = { ...line, text: urlHit.toLowerCase() };
        }
        changed = true;
      }
    } finally {
      crop.width = 0;
      crop.height = 0;
    }
  }
  return changed ? out : lines;
}

/**
 * Re-reads lines containing suspicious foreign/mixed Latin fragments (`ART`, `Graces`, `ta`,
 * `SAAT`, `AL~`) using a pure-Bengali LSTM worker (`["ben"]`) on zoomed grayscale crops so English
 * decoder beams cannot hijack Bengali glyphs. Anchors adjacent Bengali tokens or focused word boxes.
 */
async function repairSuspiciousWords(
  canvas: HTMLCanvasElement,
  lines: TextLine[],
  rawWords: GridWord[],
  hints: CopyableHint[],
  getBenWorker: () => Promise<Worker>,
  scale = RENDER_SCALE,
): Promise<TextLine[]> {
  if (canvas.width <= 0 || canvas.height <= 0 || lines.length === 0) return lines;
  const pageWidthPt = canvas.width / scale;

  const trustedTokens = new Set<string>();
  for (const h of hints) {
    if (h.kind === "email" || h.kind === "url" || h.kind === "acronym" || h.kind === "english") {
      for (const part of h.text.split(/\s+/)) {
        const clean = part.replace(/^[([{'"‘“]+|[)\]}'",;:.!?’”]+$/g, "").toLowerCase();
        if (clean) trustedTokens.add(clean);
      }
    }
  }
  for (const acr of KNOWN_GOV_ACRONYMS) trustedTokens.add(acr.toLowerCase());

  const stripPunct = (token: string) =>
    token.replace(/^[([{'"‘“.,;:|¦~-]+|[)\]}'",;:.!?।’”|¦~-]+$/g, "");

  const stripCase = (token: string) =>
    token.replace(/-(?:এ|এর|তে|কে|র|সহ|সমূহ)$/u, "").replace(/[)\]}'",;:.!?।’”|¦~-]+$/g, "");

  const isSuspectToken = (rawToken: string, prevTok: string | undefined, nextTok: string | undefined): boolean => {
    if (!rawToken || /@|www\.|https?:/i.test(rawToken)) return false;
    const core = stripPunct(rawToken);
    if (!core || !/[A-Za-z]/.test(core)) return false;
    // Ignore valid pure Bengali or pure numbers.
    if (/^[\u0980-\u09FF]+$/.test(core)) return false;
    const lower = core.toLowerCase();
    const baseLower = stripCase(core).toLowerCase();
    if (trustedTokens.has(lower) || trustedTokens.has(baseLower) || trustedTokens.has(rawToken.toLowerCase())) {
      return false;
    }
    // Mixed noise characters inside ASCII token (`AL~`, `SAAT,`) or digits stuck inside Latin word.
    if (/^[A-Za-z~-]{1,8}[~^`|]$/.test(rawToken) || /[~^`|]/.test(rawToken)) return true;
    if (/^[IVXLCDM]{1,4}$/.test(core)) return false;
    if (!/^[A-Za-z]{2,14}$/.test(core)) {
      return /[A-Za-z]{2,}/.test(core) && core.length <= 12;
    }
    const prevBn = prevTok ? bengaliLetters(prevTok) >= 1 : false;
    const nextBn = nextTok ? bengaliLetters(nextTok) >= 1 : false;
    const nextIsNumCode = nextTok ? /^[০-৯0-9]{2,}[.,][০-৯0-9]{2,}/.test(nextTok) : false;
    if (!prevTok && /^[A-Z]{2,4}[:;]$/.test(rawToken) && nextTok && /^[০-৯0-9]+[।.)]$/.test(nextTok)) return true;
    if (nextIsNumCode) return true;
    if (!ENGLISH_DICT.has(lower)) return true;
    if (prevBn && nextBn && (/^[A-Z]/.test(core) || core.length <= 4)) return true;
    return false;
  };

  const tokenMatchesWhole = (candidate: string, target: string): boolean => {
    const norm = (s: string) => stripPunct(s).replace(/[^\u0980-\u09FF]/g, "").replace(/ৰ/g, "র");
    const a = norm(candidate);
    const b = norm(target);
    if (!a || !b) return false;
    if (a === b) return true;
    if (
      a.length >= 3 &&
      b.length >= 3 &&
      Math.min(a.length, b.length) / Math.max(a.length, b.length) >= 0.72 &&
      (a.includes(b) || b.includes(a))
    ) {
      return true;
    }
    const minPrefix = Math.min(a.length, b.length) <= 4 ? 2 : 3;
    if (Math.abs(a.length - b.length) <= 3 && a.length >= minPrefix && b.length >= minPrefix) {
      if (a.slice(0, minPrefix) === b.slice(0, minPrefix) || a.slice(-minPrefix) === b.slice(-minPrefix)) return true;
    }
    return false;
  };

  const tokenMatchesPart = (candidate: string, target: string): boolean => {
    const segs = (s: string) =>
      s
        .split(/[/।,;]+/)
        .map((part) => stripPunct(part).replace(/[^\u0980-\u09FF]/g, "").replace(/ৰ/g, "র"))
        .filter((part) => part.length > 0);
    const aParts = segs(candidate);
    const bParts = segs(target);
    for (const a of aParts) {
      for (const b of bParts) {
        if (a === b) return true;
        if (a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a))) return true;
      }
    }
    return false;
  };

  const findAnchorIndex = (benTokens: string[], target: string, startAfter = -1): number => {
    const whole = benTokens.findIndex((t, idx) => idx > startAfter && tokenMatchesWhole(t, target));
    if (whole >= 0) return whole;
    if (target.includes("/")) {
      return benTokens.findIndex((t, idx) => idx > startAfter && tokenMatchesPart(t, target));
    }
    return -1;
  };

  const exactOrSameWord = (candidate: string, neighbor: string): boolean => {
    const a = stripPunct(candidate).replace(/[^\u0980-\u09FF]/g, "").replace(/ৰ/g, "র");
    const b = stripPunct(neighbor).replace(/[^\u0980-\u09FF]/g, "").replace(/ৰ/g, "র");
    if (!a || !b) return false;
    return a === b;
  };

  const candidates = lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => {
      if (bengaliLetters(line.text) < 4) return false;
      const parts = line.text.split(/\s+/).filter(Boolean);
      return parts.some(
        (tok, idx) =>
          !/([a-z])\1\1/.test(tok) &&
          isSuspectToken(tok, parts[idx - 1], parts[idx + 1]),
      );
    })
    .slice(0, 24);

  if (candidates.length === 0) return lines;

  let benWorker: Worker;
  try {
    benWorker = await getBenWorker();
  } catch {
    return lines;
  }

  const out = [...lines];
  let changed = false;

  for (const { line, index } of candidates) {
    const tokens = line.text.split(/\s+/).filter(Boolean);
    const updatedTokens = [...tokens];
    let lineModified = false;

    let benTokensCache: string[] | null = null;
    const getLineBenTokens = async (): Promise<string[]> => {
      if (benTokensCache !== null) return benTokensCache;
      const padPtY = Math.max(5.5, (line.size || 10) * 0.65);
      const lineBottomPx = canvas.height - (line.y - padPtY) * scale;
      const lineTopPx = canvas.height - (line.y + (line.size || 10) + padPtY) * scale;
      const leftPx = Math.max(0, Math.round((line.x0 - 8) * scale));
      const rightPx = Math.min(canvas.width, Math.round((line.x1 + 8) * scale));
      const topPx = Math.max(0, Math.round(lineTopPx));
      const heightPx = Math.min(canvas.height, Math.round(lineBottomPx)) - topPx;
      const widthPx = rightPx - leftPx;
      if (widthPx < 24 || heightPx < 10) {
        benTokensCache = [];
        return benTokensCache;
      }
      const up = scale >= 3 ? 2.0 : 2.8;
      const wp = 26;
      const crop = document.createElement("canvas");
      crop.width = Math.round(widthPx * up) + wp * 2;
      crop.height = Math.round(heightPx * up) + wp * 2;
      let benLineText = "";
      try {
        const ctx = crop.getContext("2d", { willReadFrequently: true });
        if (ctx) {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, crop.width, crop.height);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.filter = "grayscale(1) contrast(1.22)";
          ctx.drawImage(canvas, leftPx, topPx, widthPx, heightPx, wp, wp, Math.round(widthPx * up), Math.round(heightPx * up));
          ctx.filter = "none";
          for (const psm of ["7", "6"]) {
            await benWorker.setParameters({
              tessedit_pageseg_mode: psm as PSM,
              preserve_interword_spaces: "1",
              user_defined_dpi: "350",
            });
            const res = await benWorker.recognize(crop);
            const candidateText = repairOcrText(normalizeUnicodeText(stripLeaders(res.data.text ?? "")));
            if (bengaliLetters(candidateText) > bengaliLetters(benLineText)) {
              benLineText = candidateText;
            }
            if (bengaliLetters(benLineText) >= Math.max(8, Math.round(bengaliLetters(line.text) * 0.8))) {
              break;
            }
          }
        }
      } finally {
        crop.width = 0;
        crop.height = 0;
      }
      benTokensCache = benLineText ? benLineText.split(/\s+/).filter(Boolean) : [];
      return benTokensCache;
    };

    const suspectCount = tokens.filter((tok, idx) => isSuspectToken(tok, tokens[idx - 1], tokens[idx + 1])).length;
    if (suspectCount >= 2 || (tokens.length >= 3 && /^[A-Z]{2,4}[:;]?$/.test(tokens[0]) && /^[০-৯0-9]+[।.)]$/.test(tokens[1]))) {
      const benTokens = await getLineBenTokens();
      const benFull = repairOcrText(normalizeUnicodeText(benTokens.join(" ")));
      if (
        benFull &&
        !/[A-Za-z]{2,}/.test(benFull) &&
        !isSootNoise(benFull) &&
        bengaliLetters(benFull) >= Math.max(6, bengaliLetters(line.text) + 2)
      ) {
        out[index] = { ...line, text: benFull };
        changed = true;
        continue;
      }
    }

    for (let i = 0; i < tokens.length; i += 1) {
      if (!isSuspectToken(tokens[i], tokens[i - 1], tokens[i + 1])) continue;
      const origRaw = tokens[i];
      const trailingPunct = /([,;:.!?।]+)$/.exec(origRaw)?.[1] ?? "";
      const leadingPunct = /^([(]+)/.exec(origRaw)?.[1] ?? "";
      const prevTok = tokens[i - 1];
      const nextTok = tokens[i + 1];
      const tailIsNonBengali = tokens.slice(i + 1).every((t) => bengaliLetters(t) < 2);

      // Special handling for corrupted memo prefix at index 0 before segmented digits ("AL~ ৪৫.০৩...")
      if (i === 0 && nextTok && /^[০-৯0-9]{1,3}[.,][০-৯0-9]{2}/.test(nextTok)) {
        const benTokens = await getLineBenTokens();
        const digitPos = benTokens.findIndex((t) => /^[০-৯0-9]{1,3}[.,][০-৯0-9]{2}/.test(t));
        if (digitPos > 0) {
          const prefix = benTokens.slice(0, digitPos).join(" ");
          if (bengaliLetters(prefix) >= 1 && !/[A-Za-z]/.test(prefix)) {
            const cleanPrefix = prefix.length <= 5 && /^ন/.test(prefix) ? "নং-" : prefix.length <= 4 && /^স/.test(prefix) ? "নং-" : prefix;
            updatedTokens[i] = cleanPrefix;
            lineModified = true;
            continue;
          }
        }
      }

      let candidate = "";
      // Fast path: locate the exact suspect GridWord and recognize a tight 3-word neighborhood first (~4x fewer pixels,
      // immune to scan tilt and foreign English words elsewhere on the line).
      let bestRawMatch: GridWord | undefined;
      let bestRawDist = Infinity;
      for (const w of rawWords) {
        if (w.text !== origRaw && stripPunct(w.text) !== stripPunct(origRaw)) continue;
        const bottomY = canvas.height / scale - w.bottom / scale;
        const midY = pageWidthPt > 0 ? canvas.height / scale - (w.top + w.bottom) / (2 * scale) : line.y;
        const dist = Math.min(Math.abs(bottomY - line.y), Math.abs(midY - line.y));
        if (dist <= Math.max(16, (line.size || 10) * 1.5) && dist < bestRawDist) {
          bestRawDist = dist;
          bestRawMatch = w;
        }
      }
      const rawMatch = bestRawMatch;
      if (rawMatch) {
        const matchMidY = (rawMatch.top + rawMatch.bottom) / 2;
        const sameBandWords = rawWords.filter(
          (w) =>
            w !== rawMatch &&
            Math.abs((w.top + w.bottom) / 2 - matchMidY) <= Math.max(8 * scale, (line.size || 10) * 0.85 * scale),
        );
        const leftWord = sameBandWords
          .filter((w) => w.x1 <= rawMatch.x0 + 6 * scale)
          .sort((a, b) => b.x1 - a.x1)[0];
        const rightWord = sameBandWords
          .filter((w) => w.x0 >= rawMatch.x1 - 6 * scale)
          .sort((a, b) => a.x0 - b.x0)[0];
        if (leftWord || rightWord) {
          const ctxPadX = Math.round(5 * scale);
          const ctxPadY = Math.round(5 * scale);
          const boxSet = [leftWord, rawMatch, rightWord].filter((w): w is GridWord => Boolean(w));
          const cx0 = Math.max(0, Math.min(...boxSet.map((w) => w.x0)) - ctxPadX);
          const cy0 = Math.max(0, Math.min(...boxSet.map((w) => w.top)) - ctxPadY);
          const cx1 = Math.min(canvas.width, Math.max(...boxSet.map((w) => w.x1)) + ctxPadX);
          const cy1 = Math.min(canvas.height, Math.max(...boxSet.map((w) => w.bottom)) + ctxPadY);
          if (cx1 - cx0 >= 16 && cy1 - cy0 >= 8) {
            const cc = document.createElement("canvas");
            const cup = scale >= 3 ? 2.5 : 3.2;
            const cpad = 24;
            const cRightPad = 40;
            cc.width = Math.round((cx1 - cx0) * cup) + cpad + cRightPad;
            cc.height = Math.round((cy1 - cy0) * cup) + cpad * 2;
            try {
              const cctx = cc.getContext("2d", { willReadFrequently: true });
              if (cctx) {
                cctx.fillStyle = "#ffffff";
                cctx.fillRect(0, 0, cc.width, cc.height);
                cctx.imageSmoothingEnabled = true;
                cctx.imageSmoothingQuality = "high";
                cctx.filter = "grayscale(1) contrast(1.18)";
                cctx.drawImage(canvas, cx0, cy0, cx1 - cx0, cy1 - cy0, cpad, cpad, Math.round((cx1 - cx0) * cup), Math.round((cy1 - cy0) * cup));
                cctx.filter = "none";
                await benWorker.setParameters({
                  tessedit_pageseg_mode: "7" as PSM,
                  preserve_interword_spaces: "1",
                  user_defined_dpi: "350",
                });
                const cr = await benWorker.recognize(cc);
                const cText = repairOcrText(normalizeUnicodeText(stripLeaders((cr.data.text ?? "").replace(/\s+/g, " ").trim())));
                const cToks = cText.split(/\s+/).filter(Boolean);
                const cLeftIdx =
                  prevTok && bengaliLetters(prevTok) >= 2 ? findAnchorIndex(cToks, prevTok) : -1;
                const cStart = cLeftIdx >= 0 ? cLeftIdx + 1 : prevTok && bengaliLetters(prevTok) < 2 ? 0 : -1;
                const cRightIdx =
                  cStart >= 0 && nextTok && bengaliLetters(nextTok) >= 2
                    ? findAnchorIndex(cToks, nextTok, cStart)
                    : cStart >= 0 && (i === tokens.length - 1 || tailIsNonBengali)
                      ? cToks.length
                      : -1;
                if (cStart >= 0 && cRightIdx > cStart && cRightIdx - cStart <= 3) {
                  const cSlice = cToks.slice(cStart, cRightIdx);
                  while (
                    cSlice.length >= 2 &&
                    (bengaliLetters(cSlice[cSlice.length - 1]) <= 2 || /^[০-৯0-9,.;:-]+$/.test(cSlice[cSlice.length - 1]))
                  ) {
                    cSlice.pop();
                  }
                  candidate = cSlice.join(" ");
                }
              }
            } finally {
              cc.width = 0;
              cc.height = 0;
            }
          }
        }
      }

      // Full-line pure-Bengali anchor slice fallback when 3-word crop had no clear anchors.
      if (!candidate) {
        const benTokens = await getLineBenTokens();
        const prevIdx =
          prevTok && bengaliLetters(prevTok) >= 2
            ? findAnchorIndex(benTokens, prevTok)
            : i === 0
              ? -1
              : -2;
        const searchStart = prevIdx >= 0 ? prevIdx + 1 : i === 0 ? 0 : -1;
        const nextIdx =
          searchStart >= 0 && nextTok && bengaliLetters(nextTok) >= 2
            ? findAnchorIndex(benTokens, nextTok, searchStart)
            : i === tokens.length - 1 || tailIsNonBengali
              ? benTokens.length
              : -1;
        if (searchStart >= 0 && nextIdx > searchStart && nextIdx - searchStart <= 4) {
          const slice = benTokens.slice(searchStart, nextIdx);
          while (slice.length >= 2 && (bengaliLetters(slice[slice.length - 1]) <= 2 || /^[০-৯0-9,.;:-]+$/.test(slice[slice.length - 1]))) {
            slice.pop();
          }
          candidate = slice.join(" ");
        }
      }

      if (!candidate && rawMatch) {
        const wPadX = Math.round(6 * scale);
        const wPadY = Math.round(5 * scale);
        const wx0 = Math.max(0, Math.round(rawMatch.x0) - wPadX);
        const wy0 = Math.max(0, Math.round(rawMatch.top) - wPadY);
        const wx1 = Math.min(canvas.width, Math.round(rawMatch.x1) + wPadX);
        const wy1 = Math.min(canvas.height, Math.round(rawMatch.bottom) + wPadY);
        if (wx1 - wx0 >= 8 && wy1 - wy0 >= 8) {
          const wc = document.createElement("canvas");
          const wup = scale >= 3 ? 3.5 : 4.2;
          const wpad = 24;
          const wRightPad = 48;
          wc.width = Math.round((wx1 - wx0) * wup) + wpad + wRightPad;
          wc.height = Math.round((wy1 - wy0) * wup) + wpad * 2;
          try {
            const wctx = wc.getContext("2d", { willReadFrequently: true });
            if (wctx) {
              wctx.fillStyle = "#ffffff";
              wctx.fillRect(0, 0, wc.width, wc.height);
              wctx.imageSmoothingEnabled = true;
              wctx.imageSmoothingQuality = "high";
              wctx.filter = "grayscale(1) contrast(1.16)";
              wctx.drawImage(canvas, wx0, wy0, wx1 - wx0, wy1 - wy0, wpad, wpad, Math.round((wx1 - wx0) * wup), Math.round((wy1 - wy0) * wup));
              wctx.filter = "none";
              await benWorker.setParameters({ tessedit_pageseg_mode: "8" as PSM, user_defined_dpi: "400" });
              const wr = await benWorker.recognize(wc);
              const wClean = repairOcrText(normalizeUnicodeText((wr.data.text ?? "").replace(/\s+/g, " ").trim()));
              if ((wr.data.confidence ?? 0) >= 34 && bengaliLetters(wClean) >= 2 && !/[A-Za-z]/.test(wClean)) {
                candidate = wClean;
              }
            }
          } finally {
            wc.width = 0;
            wc.height = 0;
          }
        }
      }

      const strippedCand = stripPunct(candidate);
      if (
        strippedCand &&
        bengaliLetters(strippedCand) >= 1 &&
        !/[A-Za-z]/.test(strippedCand) &&
        !isSootNoise(strippedCand) &&
        !exactOrSameWord(strippedCand, prevTok ?? "") &&
        !exactOrSameWord(strippedCand, nextTok ?? "")
      ) {
        const normTrailing = trailingPunct && !/[।,;:.!?]$/.test(strippedCand) ? trailingPunct : "";
        updatedTokens[i] = `${leadingPunct}${strippedCand}${normTrailing}`;
        // Eat a stray single ASCII digit token dangling right after the fixed Bengali word ("SAAT, 3;").
        if (nextTok && /^[0-9]([;।])$/.test(nextTok)) {
          updatedTokens[i + 1] = "";
          updatedTokens[i] = `${leadingPunct}${strippedCand}${nextTok.slice(-1)}`;
        }
        lineModified = true;
      }
    }

    if (lineModified) {
      out[index] = {
        ...line,
        text: repairOcrText(normalizeUnicodeText(updatedTokens.join(" "))),
      };
      changed = true;
    } else if (suspectCount === 1) {
      const benTokens = await getLineBenTokens();
      const benFull = repairOcrText(normalizeUnicodeText(benTokens.join(" ")));
      if (benFull && !/[A-Za-z]{2,}/.test(benFull) && !isSootNoise(benFull) && bengaliLetters(benFull) >= bengaliLetters(line.text)) {
        out[index] = { ...line, text: benFull };
        changed = true;
      }
    }
  }
  return changed ? out : lines;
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
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  // pdf.js resets `imageSmoothingEnabled = false` on scanned PDFs lacking `/Interpolate true`,
  // producing nearest-neighbor staircase pixels at 2x/3x scale that degrade LSTM OCR.
  Object.defineProperty(context, "imageSmoothingEnabled", {
    configurable: true,
    get: () => true,
    set: () => {},
  });
  try {
    await page.render({ canvas, canvasContext: context, viewport }).promise;
  } finally {
    delete (context as unknown as Record<string, unknown>).imageSmoothingEnabled;
  }
  return canvas;
}

/** One-page read used when the PDF's own text layer turns out to be broken. */
export async function ocrPageImage(bytes: Uint8Array, pageNumber: number): Promise<OcrPageResult> {
  const pdf = await openPdf(bytes);
  const t0 = performance.now();
  const worker = await createOcrWorker();
  console.info(`[OCR-PROF] main worker init: ${(performance.now() - t0).toFixed(0)}ms`);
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

/**
 * Splits any Tesseract OcrLine whose words actually straddle two distinct vertical baselines
 * so adjacent tightly spaced rows (12-13pt pitch) never merge into one scrambled line.
 */
function splitOcrLinesByBaseline(rawLines: OcrLine[], scale: number): OcrLine[] {
  const split: OcrLine[] = [];
  for (const line of rawLines) {
    const words = (line.words ?? []).filter((w) => (w.text ?? "").trim() && w.bbox);
    if (words.length < 3) {
      split.push(line);
      continue;
    }
    const wordHeights = words.map((w) => Math.max(1, w.bbox!.y1 - w.bbox!.y0)).sort((a, b) => a - b);
    const medH = wordHeights[Math.floor(wordHeights.length / 2)] ?? 10 * scale;
    const rowTol = Math.max(5 * scale, medH * 0.78);
    const byTop = [...words].sort((a, b) => (a.bbox!.y0 + a.bbox!.y1) / 2 - (b.bbox!.y0 + b.bbox!.y1) / 2);
    const clusters: Array<typeof words> = [];
    for (const w of byTop) {
      const cy = (w.bbox!.y0 + w.bbox!.y1) / 2;
      const last = clusters[clusters.length - 1];
      const lastCy = last ? (last[0].bbox!.y0 + last[0].bbox!.y1) / 2 : cy;
      if (last && Math.abs(cy - lastCy) <= rowTol) {
        last.push(w);
      } else {
        clusters.push([w]);
      }
    }
    if (clusters.length <= 1) {
      split.push(line);
      continue;
    }
    for (const cluster of clusters) {
      const ordered = [...cluster].sort((a, b) => a.bbox!.x0 - b.bbox!.x0);
      const x0 = Math.min(...ordered.map((w) => w.bbox!.x0));
      const y0 = Math.min(...ordered.map((w) => w.bbox!.y0));
      const x1 = Math.max(...ordered.map((w) => w.bbox!.x1));
      const y1 = Math.max(...ordered.map((w) => w.bbox!.y1));
      split.push({
        text: ordered.map((w) => (w.text ?? "").trim()).join(" "),
        bbox: { x0, y0, x1, y1 },
        words: ordered,
      });
    }
  }
  return split;
}

export function toLines(
  data: unknown,
  canvasHeight: number,
  canvasWidth = 595 * RENDER_SCALE,
  scale = RENDER_SCALE,
): TextLine[] {
  const page = data as OcrPage;
  const rawLines: OcrLine[] =
    page.lines ?? page.blocks?.flatMap((block) => block.paragraphs?.flatMap((paragraph) => paragraph.lines ?? []) ?? []) ?? [];
  const lines = splitOcrLinesByBaseline(rawLines, scale);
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
      if (!text || !box || [...text].length < 3 || !/[\p{L}\p{N}]/u.test(text) || isLeaderWordSoot(text)) return null;
      const tokens = text.split(/\s+/);
      const avgTokenLen = text.replace(/\s+/g, "").length / Math.max(1, tokens.length);
      if (tokens.length >= 3 && avgTokenLen <= 2.3 && !/[\u0980-\u09FF]{3,}|[A-Za-z]{4,}/.test(text)) return null;
      if (/^[A-Za-z]{1,5}\)$/.test(text)) return null;
      if (bengaliLinesCount >= 6 && /^[A-Za-z.,:;)]{1,4}$/.test(text)) return null;
      if (bengaliLinesCount >= 6 && /^(?:[a-z]{1,4}|[A-Za-z]{2,4})\s+(?:[a-z]{1,4}|[০-৯0-9])$/.test(text)) return null;
      if (bengaliLinesCount >= 6 && /^[০-৯0-9]{1,2}[।.)]\s*[০-৯0-9]{0,2}$/.test(text)) return null;
      // Use median word baseline bottom when available so one drooping smudge/leader cannot shift line.y down.
      const wordBottoms = (line.words ?? [])
        .filter((w) => w.bbox && /[\u0980-\u09FFA-Za-z0-9০-৯]/.test(w.text ?? ""))
        .map((w) => w.bbox!.y1)
        .sort((a, b) => a - b);
      const effectiveY1 = wordBottoms.length >= 2 ? wordBottoms[Math.floor(wordBottoms.length / 2)] : box.y1;
      const yPt = canvasHeight / scale - effectiveY1 / scale;
      if (yPt < (canvasHeight / scale) * 0.08 && /^(?:cs\s+)?camscanner$/i.test(text.trim())) return null;
      if (bengaliLinesCount >= 6 && (/^\([০-৯0-9]{5,}[)\s]*$/.test(text.trim()) || /^[=+*]{1,3}[০-৯0-9.-]{2,}$/.test(text.trim()))) return null;
      if (
        text.length <= 20 &&
        bengaliLetters(text) <= 2 &&
        !EMAIL_ADDRESS.test(text) &&
        !/www\.|https?:/i.test(text) &&
        !LIST_ENTRY.test(text) &&
        !/^[A-Z]{2,8}$/.test(text.trim()) &&
        !/^[০-৯0-9]{1,2}[./-][০-৯0-9]{1,2}[./-][০-৯0-9]{2,4}$/.test(text.trim()) &&
        ((bengaliLinesCount >= 6 &&
          (/[A-Za-z]{2,}/.test(text) ||
            (yPt < (canvasHeight / scale) * 0.48 && tokens.length <= 4 && /[০-৯0-9]{2,}\s+[০-৯0-9]{4,}/.test(text)))) ||
          (yPt < (canvasHeight / scale) * 0.48 &&
            tokens.length <= 4 &&
            /^[\u0980-\u09FF]{1,2}\s+[০-৯0-9]{2,}\s+(?:[A-Z]{2,}|[০-৯0-9]{4,})$/.test(text)))
      ) {
        return null;
      }
      const height = lineHeight(line);
      const span: TextSpan = {
        text,
        x: box.x0 / scale,
        width: (box.x1 - box.x0) / scale,
        y: yPt,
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
