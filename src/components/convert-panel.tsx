"use client";

import { useState } from "react";
import { FileDown, Loader2, RefreshCcw, ScanText, Images } from "lucide-react";
import type { SourceMode } from "@/lib/types";
import type { JobRecord } from "@/lib/store";
import { convertJob, DEFAULT_SETTINGS, downloadDocx } from "@/lib/jobs";
import { isBengaliSafeSource } from "@/lib/client-utils";

export function ConvertPanel({ job, onDone }: { job: JobRecord; onDone: (next: JobRecord) => void }) {
  const [source, setSource] = useState<SourceMode>(DEFAULT_SETTINGS.source);
  const [ocr, setOcr] = useState(DEFAULT_SETTINGS.ocr);
  const [pageImages, setPageImages] = useState(DEFAULT_SETTINGS.pageImages);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ message: string; ratio?: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ready = job.status === "ready";

  async function convert() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setProgress({ message: "শুরু হচ্ছে" });
    try {
      const next = await convertJob(job.id, { source, ocr, pageImages }, (message, ratio) =>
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

      <button type="button" className="btn btn--primary btn--wide" onClick={convert} disabled={busy}>
        {busy ? <Loader2 className="spin" size={18} /> : ready ? <RefreshCcw size={18} /> : <ScanText size={18} />}
        {busy ? "রূপান্তর চলছে…" : ready ? "আবার রূপান্তর" : "Word-এ রূপান্তর করুন"}
      </button>
    </div>
  );
}
