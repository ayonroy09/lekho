import { loadPdfjs } from "./pdfjs";

/**
 * Raster figures embedded in a PDF page (photos, logos, charts), lifted out as PNG so the Word
 * file keeps them. A picture that covers most of the page is a scan of the page itself, not a
 * figure: it is skipped, otherwise every scanned page would appear twice.
 */
export type PageFigure = {
  /** Vertical position in page points, measured from the bottom like PDF itself. */
  y: number;
  x: number;
  width: number;
  height: number;
  data: Uint8Array;
};

const MAX_PAGE_SHARE = 0.6;
const MIN_SIDE = 12;

type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

type RawImage = { width: number; height: number; kind: number; data: Uint8Array };

function toPng(image: RawImage): Uint8Array | null {
  if (typeof document === "undefined") return null;
  const { width, height, kind, data } = image;
  if (!width || !height || !data) return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const pixels = context.createImageData(width, height);
  if (kind === 3 || data.length >= width * height * 4) {
    pixels.data.set(data.subarray(0, width * height * 4));
  } else if (kind === 2 || data.length >= width * height * 3) {
    for (let i = 0, j = 0; i < width * height; i += 1, j += 3) {
      pixels.data[i * 4] = data[j];
      pixels.data[i * 4 + 1] = data[j + 1];
      pixels.data[i * 4 + 2] = data[j + 2];
      pixels.data[i * 4 + 3] = 255;
    }
  } else {
    for (let i = 0; i < width * height; i += 1) {
      const byte = data[Math.floor(i / 8)] ?? 0;
      const bit = (byte >> (7 - (i % 8))) & 1;
      const value = bit ? 255 : 0;
      pixels.data[i * 4] = value;
      pixels.data[i * 4 + 1] = value;
      pixels.data[i * 4 + 2] = value;
      pixels.data[i * 4 + 3] = 255;
    }
  }
  context.putImageData(pixels, 0, 0);
  const url = canvas.toDataURL("image/png");
  const base64 = url.slice(url.indexOf(",") + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  canvas.width = 0;
  canvas.height = 0;
  return bytes;
}

function resolveImage(page: { objs: { get: (name: string, callback?: (image: RawImage) => void) => RawImage } }, name: string) {
  return new Promise<RawImage | null>((resolve) => {
    try {
      const image = page.objs.get(name, (loaded: RawImage) => resolve(loaded ?? null));
      if (image) resolve(image);
    } catch {
      resolve(null);
    }
  });
}

export async function extractFigures(
  bytes: Uint8Array,
  pageNumbers: number[],
): Promise<Map<number, PageFigure[]>> {
  const figures = new Map<number, PageFigure[]>();
  if (typeof document === "undefined" || pageNumbers.length === 0) return figures;
  const pdfjs = await loadPdfjs();
  const ops = (pdfjs as unknown as { OPS: Record<string, number> }).OPS;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, disableFontFace: true }).promise;

  for (const pageNumber of pageNumbers) {
    const page = await pdf.getPage(pageNumber);
    const view = page.view as number[];
    const pageWidth = view[2] - view[0];
    const pageHeight = view[3] - view[1];
    const operatorList = await page.getOperatorList();
    const found: PageFigure[] = [];
    const seen = new Set<string>();
    let ctm: Matrix = IDENTITY;
    const stack: Matrix[] = [];

    for (let i = 0; i < operatorList.fnArray.length; i += 1) {
      const fn = operatorList.fnArray[i];
      const args = operatorList.argsArray[i] as unknown[];
      if (fn === ops.save) stack.push(ctm);
      else if (fn === ops.restore) ctm = stack.pop() ?? IDENTITY;
      else if (fn === ops.transform) ctm = multiply(ctm, args as unknown as Matrix);
      else if (fn === ops.paintImageXObject || fn === ops.paintJpegXObject) {
        const name = String(args[0]);
        if (seen.has(name)) continue;
        const raw = await resolveImage(page as never, name);
        if (!raw) continue;
        const width = Math.abs(ctm[0]) || pageWidth;
        const height = Math.abs(ctm[3]) || pageHeight;
        if (width < MIN_SIDE || height < MIN_SIDE) continue;
        if ((width * height) / (pageWidth * pageHeight) > MAX_PAGE_SHARE) continue;
        const png = toPng(raw);
        if (!png) continue;
        seen.add(name);
        found.push({ x: ctm[4], y: ctm[5], width, height, data: png });
      }
    }
    if (found.length) figures.set(pageNumber, found);
  }
  return figures;
}
