import type { ConvertSettings } from "@/lib/jobs";
import { convertJob, DEFAULT_SETTINGS } from "@/lib/jobs";

/**
 * Converts PDFs one after another and reports each result as it finishes.
 *
 * Consecutive pages of a scan share one OCR pass's worth of memory, so the queue deliberately runs
 * one file at a time instead of starting them together and exhausting the browser tab.
 */
export type BatchItem = {
  id: string;
  name: string;
  status: "queued" | "working" | "ready" | "failed";
  progress: string;
  error: string | null;
  pages: number;
  words: number;
  tables: number;
};

export type BatchJob = { id: string; name: string };

export type BatchResult = { id: string; pages: number; words: number; tables: number };

export type BatchHooks = {
  convert: (id: string, onProgress: (message: string) => void) => Promise<BatchResult>;
  onUpdate: (items: BatchItem[]) => void;
};

export function shouldReadAloudFirst(name: string): boolean {
  return !/\.pdf$/i.test(name);
}

export async function runQueue(items: BatchJob[], hooks: BatchHooks): Promise<BatchItem[]> {
  const state: BatchItem[] = items.map((job) => ({
    id: job.id,
    name: job.name,
    status: "queued",
    progress: "",
    error: null,
    pages: 0,
    words: 0,
    tables: 0,
  }));
  const emit = () => hooks.onUpdate(state.map((item) => ({ ...item })));
  emit();

  for (const item of state) {
    if (item.status !== "queued") continue;
    item.status = "working";
    item.progress = "শুরু হচ্ছে…";
    emit();
    try {
      const result = await hooks.convert(item.id, (message) => {
        item.progress = message;
        emit();
      });
      item.status = "ready";
      item.pages = result.pages;
      item.words = result.words;
      item.tables = result.tables;
      item.progress = "";
    } catch (error) {
      item.status = "failed";
      item.error = error instanceof Error ? error.message : "রূপান্তর ব্যর্থ হয়েছে।";
      item.progress = "";
    }
    emit();
  }
  return state;
}

export function batchSummary(items: BatchItem[]): string {
  const ready = items.filter((item) => item.status === "ready").length;
  const failed = items.filter((item) => item.status === "failed").length;
  const pages = items.reduce((total, item) => total + item.pages, 0);
  const done = ready + failed;
  if (done === 0) return `${items.length}টি নথি সারিতে আছে।`;
  const parts = [`${done}/${items.length} শেষ`, `${ready}টি তৈরি`, `${pages} পাতা`];
  if (failed) parts.push(`${failed}টি ব্যর্থ`);
  return parts.join(" · ");
}

export type BatchSettings = Pick<ConvertSettings, "source">;

/** One conversion, typed the way the queue wants it. */
export async function convertForQueue(
  id: string,
  onProgress: (message: string) => void,
): Promise<BatchResult> {
  const job = await convertJob(id, DEFAULT_SETTINGS, (message) => onProgress(message));
  return {
    id,
    pages: job.pages.length,
    words: job.stats.words,
    tables: job.report.pages.reduce((total, page) => total + (page.tables ?? 0), 0),
  };
}
