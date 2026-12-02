"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileDown, Loader2, RefreshCcw, Wand2 } from "lucide-react";
import type { DocumentView, SourceMode } from "@/lib/types";
import { isBengaliSafeSource } from "@/lib/client-utils";

export function ConvertPanel({ document }: { document: DocumentView }) {
  const router = useRouter();
  const [source, setSource] = useState<SourceMode>("auto");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const converting = document.status === "converting";

  async function convert() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/documents/${document.id}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "রূপান্তর ব্যর্থ হয়েছে।");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "রূপান্তর ব্যর্থ হয়েছে।");
    } finally {
      setBusy(false);
    }
  }

  const disabled = busy || converting;

  return (
    <div className="stack">
      {document.source === "empty" && <p className="note-strip note-strip--error">এই PDF-এ লেখার স্তর নেই। OCR পরবর্তী ধাপে যুক্ত হবে।</p>}
      {error && (
        <p className="note-strip note-strip--error" role="alert">
          {error}
        </p>
      )}

      {document.status !== "ready" && (
        <>
          <div className="source-choice">
            <label htmlFor="source-mode">লেখার ধরন</label>
            <select
              id="source-mode"
              className="select"
              value={source}
              onChange={(event) => setSource(event.target.value as SourceMode)}
              disabled={disabled}
            >
              <option value="auto">স্বয়ংক্রিয় (সুপারিশ)</option>
              <option value="unicode">ইউনিকোড বাংলা</option>
              <option value="bijoy">SutonnyMJ / Bijoy ANSI</option>
            </select>
          </div>
          <button type="button" className="btn btn--primary btn--wide" onClick={convert} disabled={disabled}>
            {disabled ? <Loader2 className="spin" size={18} /> : <Wand2 size={18} />}
            {converting || busy ? "রূপান্তর চলছে…" : "Word-এ রূপান্তর করুন"}
          </button>
        </>
      )}

      {document.status === "ready" && (
        <>
          {isBengaliSafeSource(document.source) && (
            <p className="note-strip note-strip--info">
              লেখা {document.source === "bijoy" ? "ANSI গ্লিফ থেকে মেরামত করা" : "ইউনিকোড থেকে সরাসরি নেওয়া"} — মিলিয়ে দেখুন।
            </p>
          )}
          <a className="btn btn--primary btn--wide" href={`/api/documents/${document.id}/download`}>
            <FileDown size={18} aria-hidden="true" />
            Word (.docx) নামান
          </a>
          <button type="button" className="btn btn--quiet btn--wide" onClick={convert} disabled={busy}>
            {busy ? <Loader2 className="spin" size={17} /> : <RefreshCcw size={17} />}
            আবার রূপান্তর
          </button>
        </>
      )}
    </div>
  );
}
