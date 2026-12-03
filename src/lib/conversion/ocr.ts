import type { TextLine, TextSpan } from "./extract";
import { repairOcrText } from "./ocr-repair";
import { openPdf } from "./pdfjs";
import { detectTables, toDetectedTable, type DetectedTable, type GrayImage, type GridWord, type TableGrid } from "./rules";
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
  /** Tries per page when the first pass reads badly. Default 2 (normal, then dense-page mode). */
  attempts?: number;
};

/** 2× A4 is about 144 dpi; measured better than 216 dpi on a real Bangla scan, so it stays. */
export const RENDER_SCALE = 2;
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
  try {
    for (const [index, pageNumber] of pageNumbers.entries()) {
      progress(`পাতা ${pageNumber} পড়া হচ্ছে`, 0.05 + (index / pageNumbers.length) * 0.9);
      const canvas = await renderPage(pdf, pageNumber);
      const readCrop = async (crop: HTMLCanvasElement): Promise<unknown> => {
        await worker.setParameters({ tessedit_pageseg_mode: SPARSE_TEXT, preserve_interword_spaces: "1" });
        const { data } = await worker.recognize(crop, {}, { blocks: true });
        await worker.setParameters(PASSES[0].options);
        return data;
      };
      let best: OcrPageResult | null = null;
      let bestGood = false;
      const readings: OcrPageResult[] = [];
      const raws: unknown[] = [];
      for (let attempt = 0; attempt < maxAttempts && !bestGood; attempt += 1) {
        await worker.setParameters(PASSES[attempt].options);
        const { data } = await worker.recognize(canvas, {}, { blocks: true });
        const lines = toLines(data, canvas.height).map((line) => ({
          ...line,
          text: repairOcrText(line.text),
          spans: line.spans.map((span) => ({ ...span, text: repairOcrText(span.text) })),
          cells: line.cells.map((cell) => ({ ...cell, text: repairOcrText(cell.text) })),
        }));
        const text = repairOcrText(normalizeUnicodeText(lines.map((line) => line.text).join("\n")));
        const score = pageScore(text, Math.round(data.confidence ?? 0));
        const coverage = score.coverage ?? 0;
        // Faint print can make a confident pass stop halfway down the page. A fuller read wins;
        // confidence only breaks a near tie.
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
        if (better) {
          best = { ...reading, tables: await tablesOnCanvas(canvas, data, readCrop) };
          readings[readings.length - 1] = best;
        }
        bestGood = score.good;
      }
      if (best) {
        const index = readings.indexOf(best);
        // A pass that loses on coverage can still be the only one that sees the ruled table. Look
        // for the table in the other readings before the merged lines are used.
        if (best.tables.length === 0) {
          for (let other = 0; other < readings.length; other += 1) {
            if (other === index) continue;
            const tables = await tablesOnCanvas(canvas, raws[other], readCrop);
            if (tables.length > 0) {
              best = { ...best, tables };
              break;
            }
          }
        }
        // Both passes read the same print. Keep the winning reading as the base and add only the
        // lines it missed, so a fuller pass never costs the lines the shorter pass did read.
        const missed = readings.filter((_, other) => other !== index).flatMap((reading) => reading.lines);
        if (missed.length > 0) {
          const lines = mergeLines(best.lines, missed);
          if (lines.length !== best.lines.length) {
            best = {
              ...best,
              lines,
              text: repairOcrText(normalizeUnicodeText(lines.map((line) => line.text).join("\n"))),
            };
          }
        }
      }
      if (best && needsLowerBand(best.lines, canvas.height / RENDER_SCALE)) {
        const extra = await readLowerBand(canvas, best.lines, worker);
        if (extra.length > 0) {
          const lines = mergeLines(
            best.lines,
            extra.map((line) => ({ ...line, text: repairOcrText(line.text) })),
          );
          best = {
            ...best,
            lines,
            text: repairOcrText(normalizeUnicodeText(lines.map((line) => line.text).join("\n"))),
          };
        }
      }
      if (best) {
        // Whole entries go missing where faint print sits between the lines a pass did read.
        // Re-read those holes and keep the numbered entries they contain.
        const recovered: TextLine[] = [];
        for (const band of findGapBands(best.lines, canvas.height / RENDER_SCALE)) {
          const lines = await readGapBand(canvas, band, worker);
          recovered.push(...lines.filter((line) => LIST_ENTRY.test(line.text)));
        }
        if (recovered.length > 0) {
          const lines = mergeLines(
            best.lines,
            recovered.map((line) => ({ ...line, text: repairOcrText(line.text) })),
          );
          if (lines.length !== best.lines.length) {
            best = {
              ...best,
              lines,
              text: repairOcrText(normalizeUnicodeText(lines.map((line) => line.text).join("\n"))),
            };
          }
        }
      }
      if (best) {
        const lines = await repairEmailLines(canvas, best.lines, worker);
        if (lines !== best.lines) {
          best = {
            ...best,
            lines,
            text: normalizeUnicodeText(lines.map((line) => line.text).join("\n")),
          };
        }
      }
      if (best) {
        // The Word file is built from the lines, so run the list renumbering on them as well: the
        // per-line repair never sees the block, and "81" would reach Word where the page text shows
        // "৪।".
        const texts = best.lines.map((line) => line.text);
        const numbered = repairOcrText(normalizeUnicodeText(texts.join("\n"))).split("\n");
        if (numbered.length === texts.length && numbered.some((text, at) => text !== texts[at])) {
          best = {
            ...best,
            lines: best.lines.map((line, at) => ({ ...line, text: numbered[at] })),
            text: repairOcrText(normalizeUnicodeText(numbered.join("\n"))),
          };
        }
      }
      if (best) results.push(best);
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    await worker.terminate();
  }
  return results;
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

/** Joins a second read of the page's lower band, dropping lines the first pass already had. */
export function mergeLines(first: TextLine[], extra: TextLine[]): TextLine[] {
  const seen = new Set(first.map((line) => line.text.replace(/\s+/g, " ").trim()));
  const merged = [...first];
  for (const line of extra) {
    const key = line.text.replace(/\s+/g, " ").trim();
    if (!key || seen.has(key)) continue;
    // Two passes rarely agree on the text of a faint line; the same physical line must still count
    // once. Compare the place on the page, not only the string, and keep the fuller reading.
    const same = merged.findIndex((item) => samePlace(item, line));
    if (same >= 0) continue;
    seen.add(key);
    merged.push(line);
  }
  return merged.sort((left, right) => right.y - left.y);
}

/**
 * True when two readings name the same printed line. Line spacing on these documents is at least a
 * full point size, so anything within ~0.4 of the font size is the same line; the horizontal
 * overlap keeps two neighbouring table cells from collapsing into one.
 */
function samePlace(left: TextLine, right: TextLine): boolean {
  const tolerance = Math.max(3, Math.max(left.size || 10, right.size || 10) * 0.7);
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
): Promise<TextLine[]> {
  const scale = RENDER_SCALE;
  const lowest = Math.min(...lines.map((line) => line.y));
  const top = Math.max(0, Math.round(canvas.height - (lowest + 8) * scale));
  const height = canvas.height - top;
  if (height < 48) return [];
  const band = document.createElement("canvas");
  band.width = canvas.width;
  band.height = height;
  const context = band.getContext("2d", { willReadFrequently: true });
  if (!context) return [];
  context.drawImage(canvas, 0, top, canvas.width, height, 0, 0, canvas.width, height);
  await worker.setParameters({ tessedit_pageseg_mode: 6 as never, preserve_interword_spaces: "1" });
  const { data } = await worker.recognize(band, {}, { blocks: true });
  await worker.setParameters(PASSES[0].options);
  const shift = (canvas.height - top - height) / scale;
  band.width = 0;
  band.height = 0;
  return toLines(data, height).map((line) => ({ ...line, y: line.y + shift }));
}

/** One numbered entry of a government distribution list, e.g. "১২. সহকারী পরিচালক…". */
export const LIST_ENTRY = /^\s*[০-৯0-9]{1,2}\s*[।.)]\s*\S/;

/**
 * Finds the holes in a column of printed text: places where line spacing is much wider than the
 * page's usual spacing, which is where a full-page pass dropped one or more short list entries.
 * Returns crops in page points measured from the top, ready to hand to a canvas.
 */
export function findGapBands(lines: TextLine[], pageHeight: number): Array<{ top: number; height: number }> {
  if (lines.length < 3 || pageHeight <= 0) return [];
  const ordered = [...lines].sort((left, right) => right.y - left.y);
  const steps = ordered
    .slice(1)
    .map((line, index) => ordered[index].y - line.y)
    .filter((step) => step > 0)
    .sort((left, right) => left - right);
  if (steps.length === 0) return [];
  const spacing = steps[Math.floor(steps.length / 2)];
  const bands: Array<{ top: number; height: number }> = [];
  for (let index = 1; index < ordered.length; index += 1) {
    const upper = ordered[index - 1];
    const lower = ordered[index];
    const step = upper.y - lower.y;
    if (step < spacing * 1.7 || step > pageHeight * 0.3) continue;
    const from = lower.y + (lower.size || 10) * 1.2;
    const to = upper.y - (upper.size || 10) * 0.2;
    if (to - from < spacing * 0.5) continue;
    bands.push({ top: pageHeight - to, height: to - from });
  }
  return bands;
}

/**
 * Reads one gap from a cropped, contrast-boosted and doubled copy of the page. Faint 8–9pt print
 * between dotted leaders only becomes readable at that size.
 */
async function readGapBand(
  canvas: HTMLCanvasElement,
  band: { top: number; height: number },
  worker: OcrWorker,
): Promise<TextLine[]> {
  const scale = RENDER_SCALE;
  const top = Math.max(0, Math.round(band.top * scale) - 4);
  const height = Math.min(canvas.height - top, Math.round(band.height * scale) + 8);
  if (height < 24) return [];
  const crop = document.createElement("canvas");
  crop.width = canvas.width * 2;
  crop.height = height * 2;
  const context = crop.getContext("2d", { willReadFrequently: true });
  if (!context) return [];
  context.filter = "grayscale(1) contrast(1.9)";
  context.drawImage(canvas, 0, top, canvas.width, height, 0, 0, crop.width, crop.height);
  await worker.setParameters({ tessedit_pageseg_mode: 6 as never, preserve_interword_spaces: "1" });
  const { data } = await worker.recognize(crop, {}, { blocks: true });
  await worker.setParameters(PASSES[0].options);
  const shift = (canvas.height - top - height) / scale;
  crop.width = 0;
  crop.height = 0;
  return toLines(data, height * 2).map((line) => ({ ...line, y: line.y + shift }));
}

const EMAIL_LINE = /(ই[- ]?মেইল|e-?mail)/i;
const EMAIL_ADDRESS = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

/** Keeps the line's label and swaps its ruined tail for an address the line read actually gave. */
export function replaceEmailInLine(text: string, email: string): string {
  const label = /^(.*?(?:ই[- ]?মেইল|e-?mail)\s*[:\-–—]?\s*)/i.exec(text);
  if (!label) return text;
  return `${label[1]}${email.toLowerCase()}`;
}

/**
 * A form's signature block prints "ই-মেইল: info@…", and a full-page pass can return that line as
 * "ই-মেইল-17)07)…". Re-reading just that line at 2× recovers the address; a line that still has no
 * valid address keeps its original text rather than guessing one.
 */
async function repairEmailLines(
  canvas: HTMLCanvasElement,
  lines: TextLine[],
  worker: OcrWorker,
): Promise<TextLine[]> {
  const targets = lines.filter((line) => EMAIL_LINE.test(line.text) && !EMAIL_ADDRESS.test(line.text));
  if (targets.length === 0) return lines;
  const scale = RENDER_SCALE;
  const repaired = [...lines];
  let changed = false;
  for (const line of targets) {
    const left = Math.max(0, Math.round(line.x0 * scale) - 6);
    const right = Math.min(canvas.width, Math.round(line.x1 * scale) + 6);
    const top = Math.max(0, Math.round(canvas.height - (line.y + line.size * 1.6) * scale));
    const bottom = Math.min(canvas.height, Math.round(canvas.height - (line.y - line.size * 0.7) * scale));
    const width = right - left;
    const height = bottom - top;
    if (width < 20 || height < 8) continue;
    const crop = document.createElement("canvas");
    crop.width = width * 2;
    crop.height = height * 2;
    const context = crop.getContext("2d", { willReadFrequently: true });
    if (!context) continue;
    context.imageSmoothingEnabled = true;
    context.drawImage(canvas, left, top, width, height, 0, 0, width * 2, height * 2);
    await worker.setParameters({ tessedit_pageseg_mode: 7 as never, preserve_interword_spaces: "1" });
    const { data } = await worker.recognize(crop, {}, { blocks: true });
    await worker.setParameters(PASSES[0].options);
    crop.width = 0;
    crop.height = 0;
    const found = EMAIL_ADDRESS.exec(data.text ?? "")?.[0];
    if (!found) continue;
    const index = lines.indexOf(line);
    if (index < 0) continue;
    repaired[index] = { ...line, text: replaceEmailInLine(line.text, found) };
    changed = true;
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

function lineCells(words: NonNullable<OcrLine["words"]>, height: number): Array<{ text: string; x0: number; x1: number }> {
  const boxes = words
    .filter((word) => (word.text ?? "").trim() && word.bbox)
    .map((word) => ({
      text: (word.text ?? "").trim(),
      x0: word.bbox!.x0 / RENDER_SCALE,
      x1: word.bbox!.x1 / RENDER_SCALE,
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

export function toLines(data: unknown, canvasHeight: number): TextLine[] {
  const page = data as OcrPage;
  const lines: OcrLine[] =
    page.lines ?? page.blocks?.flatMap((block) => block.paragraphs?.flatMap((paragraph) => paragraph.lines ?? []) ?? []) ?? [];
  const usable = lines.filter((line) => (line.text ?? "").trim() && line.bbox);
  // A speck of dust or a stray signature stroke comes back as a line with a huge box. Judging a
  // line's size against the page's median line keeps those from turning into giant headings.
  const heights = usable.map((line) => Math.max(1, line.bbox!.y1 - line.bbox!.y0)).sort((a, b) => a - b);
  const medianHeight = heights.length > 0 ? heights[Math.floor(heights.length / 2)] : 20;
  const sizeOf = (height: number): number => {
    const ratio = Math.min(1.5, Math.max(0.75, height / medianHeight));
    return Math.max(7, (medianHeight / RENDER_SCALE) * 0.82 * ratio);
  };
  return usable
    .map((line): TextLine | null => {
      const text = stripLeaders((line.text ?? "").replace(/\s+/g, " "));
      const box = line.bbox;
      // A one- or two-letter speck beside a signature is scan noise, not a line of the document.
      if (!text || !box || [...text].length < 3 || !/[\p{L}\p{N}]/u.test(text)) return null;
      const height = Math.max(1, box.y1 - box.y0);
      const span: TextSpan = {
        text,
        x: box.x0 / RENDER_SCALE,
        width: (box.x1 - box.x0) / RENDER_SCALE,
        y: canvasHeight / RENDER_SCALE - box.y1 / RENDER_SCALE,
        size: sizeOf(height),
        bold: false,
      };
      const bangla = BENGALI.test(text);
      // Words carry their own boxes, so a table row becomes real cells instead of one long line.
      const cells = line.words && line.words.length > 1 ? lineCells(line.words, height / RENDER_SCALE) : [{ text, x0: span.x, x1: span.x + span.width }];
      return {
        spans: [span],
        cells,
        text,
        x0: span.x,
        x1: span.x + span.width,
        y: span.y,
        size: span.size,
        bold: false,
        align: bangla ? "justify" : "left",
      };
    })
    .filter((line): line is TextLine => line !== null);
}
