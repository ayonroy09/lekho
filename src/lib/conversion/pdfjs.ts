export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

let loading: Promise<typeof import("pdfjs-dist/legacy/build/pdf.mjs")> | null = null;

/** pdf.js needs its worker for both text extraction and page rendering; the file is copied to public/ at install. */
export function loadPdfjs() {
  loading ??= import("pdfjs-dist/legacy/build/pdf.mjs").then((pdfjs) => {
    if (typeof window !== "undefined") {
      pdfjs.GlobalWorkerOptions.workerSrc = `${BASE_PATH}/pdf.worker.min.mjs`;
    }
    return pdfjs;
  });
  return loading;
}

export async function openPdf(bytes: Uint8Array) {
  const pdfjs = await loadPdfjs();
  return pdfjs.getDocument({
    data: Uint8Array.from(bytes),
    useSystemFonts: true,
    disableFontFace: true,
  }).promise;
}
