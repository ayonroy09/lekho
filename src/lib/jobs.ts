import { convertPdf, ConversionError, type ConvertOptions } from "./conversion";
import { getJob, newId, putJob, type JobRecord } from "./store";
import type { DocumentReport, DocumentStats, PageView, SourceMode } from "./types";

export type ConvertSettings = {
  source: SourceMode;
  ocr: boolean;
  pageImages: boolean;
  /** OCR passes per page; the retry action raises this. */
  ocrAttempts?: number;
};

export const DEFAULT_SETTINGS: ConvertSettings = { source: "auto", ocr: true, pageImages: true, ocrAttempts: 2 };

const emptyStats: DocumentStats = { pages: 0, words: 0, characters: 0, lines: 0, tables: 0 };
export const emptyReport: DocumentReport = {
  engine: "lekho-pdfjs-docx/0.2",
  source: "unicode",
  pageCount: 0,
  totals: emptyStats,
  timings: { extractMs: 0, typesetMs: 0, totalMs: 0 },
  warnings: [],
  pages: [],
};

export async function saveUpload(file: File): Promise<JobRecord> {
  const job: JobRecord = {
    id: newId(),
    filename: file.name,
    bytes: file.size,
    pageCount: 0,
    source: "unknown",
    status: "uploaded",
    stats: emptyStats,
    report: emptyReport,
    error: null,
    createdAt: Date.now(),
    convertedAt: null,
    hasDocx: false,
    pdf: file,
    docx: null,
    pages: [],
  };
  return putJob(job);
}

export async function convertJob(
  id: string,
  settings: ConvertSettings = DEFAULT_SETTINGS,
  onProgress: (message: string, ratio?: number) => void = () => {},
): Promise<JobRecord> {
  const job = await getJob(id);
  if (!job) throw new Error("নথিটি খুঁজে পাওয়া যায়নি। আবার আপলোড করুন।");

  const bytes = new Uint8Array(await job.pdf.arrayBuffer());
  const options: ConvertOptions = {
    source: settings.source,
    ocr: settings.ocr,
    pageImages: settings.pageImages,
    ocrAttempts: settings.ocrAttempts,
    onProgress,
  };

  try {
    const result = await convertPdf(job.filename, bytes, options);
    const docx = new Blob([result.docx], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    const pages: PageView[] = result.pages.map((page) => ({
      pageNumber: page.pageNumber,
      text: page.text,
      source: page.source,
      quality: page.quality,
      lines: page.lines,
      words: page.words,
      tables: page.tables,
      note: page.note ?? null,
      confidence: page.confidence,
      attempts: page.attempts,
    }));
    const done: JobRecord = {
      ...job,
      status: "ready",
      source: result.source,
      pageCount: result.stats.pages,
      stats: result.stats,
      report: result.report,
      pages,
      docx,
      hasDocx: true,
      error: null,
      convertedAt: Date.now(),
    };
    return putJob(done);
  } catch (error) {
    const message =
      error instanceof ConversionError
        ? error.message
        : error instanceof Error
          ? `রূপান্তর ব্যর্থ: ${error.message}`
          : "রূপান্তর ব্যর্থ হয়েছে।";
    const failed: JobRecord = { ...job, status: "failed", error: message };
    await putJob(failed);
    throw new Error(message);
  }
}

export function downloadName(filename: string) {
  return `${filename.replace(/\.pdf$/i, "")}.docx`;
}

export function downloadDocx(job: JobRecord) {
  if (!job.docx) throw new Error("এই নথির Word ফাইল এখনো তৈরি হয়নি।");
  const url = URL.createObjectURL(job.docx);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = downloadName(job.filename);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
