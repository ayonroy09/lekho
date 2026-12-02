import type { TextLine, TextSpan } from "./extract";
import { openPdf } from "./pdfjs";
import { normalizeUnicodeText } from "./text";

export type OcrPageResult = { pageNumber: number; lines: TextLine[]; text: string };
export type Progress = (message: string, ratio?: number) => void;

const RENDER_SCALE = 2;
const BENGALI = /[\u0980-\u09FF]/;

/**
 * Scanned pages have no text layer, so the page is rasterised and read by Tesseract's Bengali and
 * English models. Runs entirely in the browser: no upload, no server, no account.
 */
export async function ocrPages(
  bytes: Uint8Array,
  pageNumbers: number[],
  onProgress: Progress = () => {},
): Promise<OcrPageResult[]> {
  if (pageNumbers.length === 0) return [];
  const pdf = await openPdf(bytes);
  const { createWorker } = await import("tesseract.js");
  onProgress("OCR ইঞ্জিন প্রস্তুত হচ্ছে", 0.02);
  const worker = await createWorker(["ben", "eng"], 1, {
    logger: (event: { status: string; progress: number }) => {
      if (event.status === "recognizing text") onProgress("OCR চলছে", 0.05 + event.progress * 0.9);
    },
  });

  const results: OcrPageResult[] = [];
  try {
    for (const [index, pageNumber] of pageNumbers.entries()) {
      onProgress(`পাতা ${pageNumber} স্ক্যান করা হচ্ছে`, 0.05 + (index / pageNumbers.length) * 0.9);
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: RENDER_SCALE });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Canvas is unavailable in this browser.");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: context, viewport }).promise;

      const { data } = await worker.recognize(canvas, {}, { blocks: true });
      const lines = toLines(data, canvas.height);
      results.push({ pageNumber, lines, text: normalizeUnicodeText(lines.map((line) => line.text).join("\n")) });
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    await worker.terminate();
  }
  return results;
}

type OcrLine = { text?: string; bbox?: { x0: number; y0: number; x1: number; y1: number }; confidence?: number };
type OcrPage = { lines?: OcrLine[]; blocks?: Array<{ paragraphs?: Array<{ lines?: OcrLine[] }> }> };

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
      return {
        spans: [span],
        cells: [{ text, x0: span.x, x1: span.x + span.width }],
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
