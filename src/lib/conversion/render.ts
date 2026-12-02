import type { PageImage } from "./docx";
import { openPdf } from "./pdfjs";

const SCALE = 1.6;

/** Rasterises every page so a converted Word file can keep the original design beside the editable text. */
export async function renderPageImages(bytes: Uint8Array, limit = 200): Promise<Array<PageImage | undefined>> {
  const pdf = await openPdf(bytes);
  const images: Array<PageImage | undefined> = [];
  const total = Math.min(pdf.numPages, limit);
  for (let pageNumber = 1; pageNumber <= total; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const view = page.view as number[];
    const viewport = page.getViewport({ scale: SCALE });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable in this browser.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    const data = await toPng(canvas);
    images.push({ data, width: (view[2] ?? 595) - (view[0] ?? 0), height: (view[3] ?? 842) - (view[1] ?? 0) });
    canvas.width = 0;
    canvas.height = 0;
  }
  return images;
}

async function toPng(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The page could not be rendered to an image.");
  return new Uint8Array(await blob.arrayBuffer());
}
