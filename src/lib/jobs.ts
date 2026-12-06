import { convertPdf, ConversionError, type ConvertOptions } from "./conversion";
import type { BengaliFontId } from "./conversion/fonts";
import { appendDictation } from "./dictation";
import { appendParagraphXml, applyDocxFixes, type TextFix } from "./docx-edit";
import { applyIssue, proofread, type Issue } from "./proofing";
import { getJob, newId, putJob, type JobRecord } from "./store";
import type { DocumentReport, DocumentStats, PageView, PreviewBlock, SourceMode } from "./types";

export type ConvertSettings = {
  source: SourceMode;
  ocr: boolean;
  pageImages: boolean;
  /** OCR passes per page; the retry action raises this. */
  ocrAttempts?: number;
  /** Embedded & styled Bengali font for live preview and `.docx` export. */
  font?: BengaliFontId;
};

export const DEFAULT_SETTINGS: ConvertSettings = {
  source: "auto",
  ocr: true,
  pageImages: false,
  ocrAttempts: 2,
  font: "hind-siliguri",
};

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
    font: settings.font,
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
function retextBlock(block: PreviewBlock, fix: TextFix): PreviewBlock {
  const swap = (value: string) => value.split(fix.from).join(fix.to);
  if (block.kind === "table") return { ...block, rows: block.rows.map((row) => row.map(swap)) };
  return { ...block, text: swap(block.text) };
}

function withFixes(job: JobRecord, pageNumber: number, issues: Issue[], docx: Blob | null): JobRecord {
  const applying = issues.filter((issue) => issue.after !== null);
  const fixes: TextFix[] = applying.map((issue) => ({ from: issue.before, to: issue.after as string }));

  const pages = job.pages.map((page) => {
    if (page.pageNumber !== pageNumber) return page;
    let text = page.text;
    for (const issue of [...applying].sort((a, b) => b.index - a.index)) text = applyIssue(text, issue);
    return { ...page, text, words: text.split(/\s+/).filter(Boolean).length };
  });

  const reportPages = job.report.pages.map((report) => {
    if (report.page !== pageNumber || !report.blocks) return report;
    let blocks = report.blocks;
    for (const fix of fixes) blocks = blocks.map((block) => retextBlock(block, fix));
    return { ...report, blocks };
  });

  const words = pages.reduce((total, page) => total + page.words, 0);
  const characters = pages.reduce((total, page) => total + [...page.text.replace(/\s/g, "")].length, 0);

  return {
    ...job,
    pages,
    docx,
    report: { ...job.report, pages: reportPages, totals: { ...job.report.totals, words, characters } },
    stats: { ...job.stats, words, characters },
  };
}

async function rewriteDocx(job: JobRecord, issues: Issue[]): Promise<Blob | null> {
  if (!job.docx) return null;
  const fixes = issues
    .filter((issue) => issue.after !== null)
    .map((issue) => ({ from: issue.before, to: issue.after as string }));
  if (fixes.length === 0) return job.docx;
  try {
    return await applyDocxFixes(job.docx, fixes);
  } catch {
    // The page text still gets fixed; only the Word file keeps the old wording.
    return job.docx;
  }
}

/** Accepts one issue on one page and writes the same change into the .docx. */
export async function acceptIssue(id: string, pageNumber: number, issue: Issue): Promise<JobRecord> {
  const job = await getJob(id);
  if (!job) throw new Error("নথিটি খুঁজে পাওয়া যায়নি। আবার আপলোড করুন।");
  if (issue.after === null) return job;
  const docx = await rewriteDocx(job, [issue]);
  return putJob(withFixes(job, pageNumber, [issue], docx));
}

/** Accepts every fix that cannot change the meaning of a word, on one page. */
export async function acceptSafeIssues(id: string, pageNumber: number): Promise<JobRecord> {
  const job = await getJob(id);
  if (!job) throw new Error("নথিটি খুঁজে পাওয়া যায়নি। আবার আপলোড করুন।");
  const page = job.pages.find((candidate) => candidate.pageNumber === pageNumber);
  if (!page) return job;
  const safe = proofread(page.text).filter((issue) => issue.safe && issue.after !== null);
  if (safe.length === 0) return job;
  const docx = await rewriteDocx(job, safe);
  return putJob(withFixes(job, pageNumber, safe, docx));
}

export type PageProof = { pageNumber: number; issues: Issue[] };

export function proofPages(pages: PageView[]): PageProof[] {
  return pages.map((page) => ({ pageNumber: page.pageNumber, issues: proofread(page.text) }));
}
async function withAppendedParagraph(docx: Blob | null, text: string): Promise<Blob | null> {
  if (!docx) return null;
  try {
    const JSZip = (await import("jszip")).default;
    const zip = await JSZip.loadAsync(await docx.arrayBuffer());
    const file = zip.file("word/document.xml");
    if (!file) return docx;
    zip.file("word/document.xml", appendParagraphXml(await file.async("string"), text));
    const bytes = await zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
    return new Blob([bytes], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
  } catch {
    return docx;
  }
}

/** Adds dictated text to the end of a page and to the Word file, so both stay in step. */
export async function dictateIntoPage(id: string, pageNumber: number, dictated: string): Promise<JobRecord> {
  const job = await getJob(id);
  if (!job) throw new Error("নথিটি খুঁজে পাওয়া যায়নি। আবার আপলোড করুন।");
  const addition = dictated.trim();
  if (!addition) return job;

  const pages = job.pages.map((page) =>
    page.pageNumber === pageNumber
      ? (() => {
          const text = appendDictation(page.text, addition);
          return { ...page, text, words: text.split(/\s+/).filter(Boolean).length };
        })()
      : page,
  );

  const reportPages = job.report.pages.map((report) => {
    if (report.page !== pageNumber) return report;
    const blocks = [
      ...(report.blocks ?? []),
      { kind: "paragraph" as const, text: addition, align: "left", size: 11, indent: 0 },
    ];
    return { ...report, blocks };
  });

  const docx = await withAppendedParagraph(job.docx, addition);
  const words = pages.reduce((total, page) => total + page.words, 0);
  const characters = pages.reduce((total, page) => total + [...page.text.replace(/\s/g, "")].length, 0);

  return putJob({
    ...job,
    pages,
    docx,
    report: { ...job.report, pages: reportPages, totals: { ...job.report.totals, words, characters } },
    stats: { ...job.stats, words, characters },
  });
}
