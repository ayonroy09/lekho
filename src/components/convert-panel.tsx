"use client";

import { useState } from "react";
import { FileDown, Loader2, RefreshCcw, ScanText, Images } from "lucide-react";
import type { BengaliFontId } from "@/lib/conversion/fonts";
import type { SourceMode } from "@/lib/types";
import type { JobRecord } from "@/lib/store";
import { convertJob, DEFAULT_SETTINGS, downloadDocx } from "@/lib/jobs";
import { isBengaliSafeSource } from "@/lib/client-utils";
import { FontPicker } from "./font-picker";

export function ConvertPanel({
  job,
  onDone,
  font: controlledFont,
  onFontChange,
}: {
  job: JobRecord;
  onDone: (next: JobRecord) => void;
  font?: BengaliFontId;
  onFontChange?: (next: BengaliFontId) => void;
}) {
  const [source, setSource] = useState<SourceMode>(DEFAULT_SETTINGS.source);
  const [ocr, setOcr] = useState(DEFAULT_SETTINGS.ocr);
  const [pageImages, setPageImages] = useState(DEFAULT_SETTINGS.pageImages);
  const [attempts, setAttempts] = useState(DEFAULT_SETTINGS.ocrAttempts ?? 2);
  const [internalFont, setInternalFont] = useState<BengaliFontId>(DEFAULT_SETTINGS.font ?? "hind-siliguri");
  const font = controlledFont ?? internalFont;
  const setFont = (next: BengaliFontId) => {
    setInternalFont(next);
    onFontChange?.(next);
  };
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ message: string; ratio?: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ready = job.status === "ready";
  const weak = job.pages.filter((page) => typeof page.confidence === "number" && page.confidence < 62);

  async function convert(extraAttempts?: number) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setProgress({ message: "শুরু হচ্ছে" });
    const tries = extraAttempts ?? attempts;
    setAttempts(tries);
    try {
      const next = await convertJob(job.id, { source, ocr, pageImages, ocrAttempts: tries, font }, (message, ratio) =>
        setProgress({ message, ratio }),
      );
      onDone(next);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "রূপান্তর ব্যর্থ হয়েছে।");
      onDone({ ...job, status: "failed" });
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  return (
    <div className="stack">
      {error && (
        <p className="note-strip note-strip--error" role="alert">
          {error}
        </p>
      )}
      {job.error && !error && (
        <p className="note-strip note-strip--error" role="alert">
          {job.error}
        </p>
      )}

      {ready && (
        <>
          {isBengaliSafeSource(job.source) && (
            <p className="note-strip note-strip--info">
              লেখা {job.source === "bijoy" ? "ANSI গ্লিফ থেকে মেরামত করা" : "ইউনিকোড থেকে সরাসরি নেওয়া"} — মিলিয়ে দেখুন।
            </p>
          )}
          {typeof job.stats.confidence === "number" && (
            <p className="note-strip note-strip--info">
              OCR আত্মবিশ্বাস {job.stats.confidence}% · {job.pages.filter((page) => page.source === "ocr").length}টি পাতা
              OCR দিয়ে পড়া হয়েছে
            </p>
          )}
          {weak.length > 0 && (
            <div className="stack" style={{ gap: 8 }}>
              <p className="note-strip note-strip--warn">
                {weak.length}টি পাতার আত্মবিশ্বাস কম ({weak.map((page) => `${page.pageNumber}: ${page.confidence}%`).join(", ")})।
                আরও ধীরে, অন্য বিন্যাসে আবার পড়ে দেখা যাবে।
              </p>
              <button
                type="button"
                className="btn btn--quiet btn--small"
                onClick={() => void convert(3)}
                disabled={busy}
              >
                <RefreshCcw size={16} aria-hidden="true" />
                কঠিন স্ক্যান হিসেবে আবার পড়ুন
              </button>
            </div>
          )}
          <button type="button" className="btn btn--primary btn--wide" onClick={() => downloadDocx(job)}>
            <FileDown size={18} aria-hidden="true" />
            Word (.docx) নামান
          </button>
        </>
      )}

      {busy && progress && (
        <div className="stack" role="status" aria-live="polite">
          <p className="note-strip note-strip--info">{progress.message}</p>
          <div className="progress" aria-hidden="true">
            <span style={{ width: `${Math.round((progress.ratio ?? 0.05) * 100)}%` }} />
          </div>
        </div>
      )}

      <div className="source-choice">
        <label htmlFor="source-mode">লেখার ধরন</label>
        <select
          id="source-mode"
          className="select"
          value={source}
          onChange={(event) => setSource(event.target.value as SourceMode)}
          disabled={busy}
        >
          <option value="auto">স্বয়ংক্রিয় (সুপারিশ)</option>
          <option value="unicode">ইউনিকোড বাংলা</option>
          <option value="bijoy">SutonnyMJ / Bijoy ANSI</option>
        </select>
      </div>

      <FontPicker value={font} onChange={setFont} disabled={busy} />

      <label className="check">
        <input type="checkbox" checked={ocr} onChange={(event) => setOcr(event.target.checked)} disabled={busy} />
        <ScanText size={17} aria-hidden="true" />
        <span>
          স্ক্যান করা পাতায় OCR <small>বাংলা + ইংরেজি · ব্রাউজারেই চলে</small>
        </span>
      </label>

      <label className="check">
        <input
          type="checkbox"
          checked={pageImages}
          onChange={(event) => setPageImages(event.target.checked)}
          disabled={busy}
        />
        <Images size={17} aria-hidden="true" />
        <span>
          মূল পাতার ছবিও রাখুন <small>ডিজাইন ও ছবি অটুট থাকে · ফাইল বড় হয়</small>
        </span>
      </label>

      <button type="button" className="btn btn--primary btn--wide" onClick={() => void convert()} disabled={busy}>
        {busy ? <Loader2 className="spin" size={18} /> : ready ? <RefreshCcw size={18} /> : <ScanText size={18} />}
        {busy ? "রূপান্তর চলছে…" : ready ? "আবার রূপান্তর" : "Word-এ রূপান্তর করুন"}
      </button>
    </div>
  );
}
