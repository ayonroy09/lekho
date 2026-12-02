import type { TextLine, TextSpan } from "./extract";
import { openPdf } from "./pdfjs";
import { normalizeUnicodeText } from "./text";

export type Progress = (message: string, ratio?: number) => void;

export type OcrPageResult = {
  pageNumber: number;
  lines: TextLine[];
  text: string;
  /** Tesseract's mean confidence for the page, 0-100. */
  confidence: number;
  attempts: number;
};

export type OcrOptions = {
  onProgress?: Progress;
  /** Tries per page when the first pass reads badly. Default 2 (normal, then dense-page mode). */
  attempts?: number;
};

/** 2× A4 is about 144 dpi; measured better than 216 dpi on a real Bangla scan, so it stays. */
const RENDER_SCALE = 2;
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
const PASSES: Array<{ options: Record<string, string> }> = [
  { options: { tessedit_pageseg_mode: "3", preserve_interword_spaces: "1" } },
  { options: { tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" } },
  { options: { tessedit_pageseg_mode: "4" } },
];

function pageScore(text: string, confidence: number) {
  const bengali = (text.match(/[\u0980-\u09FF]/g) ?? []).length;
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  const letters = bengali + latin;
  const bengaliRatio = letters === 0 ? 0 : bengali / letters;
  const good = confidence >= MIN_CONFIDENCE && (bengali === 0 || bengaliRatio >= MIN_BENGALI_RATIO);
  return { confidence, bengaliRatio, good };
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
      let best: OcrPageResult | null = null;
      let bestGood = false;
      for (let attempt = 0; attempt < maxAttempts && !bestGood; attempt += 1) {
        await worker.setParameters(PASSES[attempt].options);
        const { data } = await worker.recognize(canvas, {}, { blocks: true });
        const lines = toLines(data, canvas.height);
        const text = normalizeUnicodeText(lines.map((line) => line.text).join("\n"));
        const score = pageScore(text, Math.round(data.confidence ?? 0));
        if (!best || score.confidence > best.confidence || (score.good && !bestGood)) {
          best = { pageNumber, lines, text, confidence: score.confidence, attempts: attempt + 1 };
        }
        bestGood = score.good;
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
    const lines = toLines(data, canvas.height);
    return {
      pageNumber,
      lines,
      text: normalizeUnicodeText(lines.map((line) => line.text).join("\n")),
      confidence: Math.round(data.confidence ?? 0),
      attempts: 1,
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

function toLines(data: unknown, canvasHeight: number): TextLine[] {
  const page = data as OcrPage;
  const lines: OcrLine[] =
    page.lines ?? page.blocks?.flatMap((block) => block.paragraphs?.flatMap((paragraph) => paragraph.lines ?? []) ?? []) ?? [];
  return lines
    .map((line): TextLine | null => {
      const text = (line.text ?? "").replace(/\s+/g, " ").trim();
      const box = line.bbox;
      if (!text || !box) return null;
      const height = Math.max(1, box.y1 - box.y0);
      const span: TextSpan = {
        text,
        x: box.x0 / RENDER_SCALE,
        width: (box.x1 - box.x0) / RENDER_SCALE,
        y: canvasHeight / RENDER_SCALE - box.y1 / RENDER_SCALE,
        size: Math.max(7, (height / RENDER_SCALE) * 0.82),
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
