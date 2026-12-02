"use client";

import { useState } from "react";
import { BookOpen, Copy, FileDown, Link2, Loader2 } from "lucide-react";
import { encodeShare, fileStem, SHARE_LIMIT, toEpub, toMarkdown } from "@/lib/exports";

export type ExportPage = { pageNumber: number; text: string };

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Export and sharing for a converted document. The share link carries the text in its fragment,
 * so it needs no account, no upload and no server — and stops working if the text is too long to
 * fit in a link, which the panel says plainly instead of truncating.
 */
export function ExportBar({ filename, pages }: { filename: string; pages: ExportPage[] }) {
  const stem = fileStem(filename);
  const [busy, setBusy] = useState<"epub" | "share" | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function downloadEpub() {
    setBusy("epub");
    setNote(null);
    try {
      saveBlob(await toEpub({ name: filename, pages }), `${stem}.epub`);
      setNote("EPUB ডাউনলোড হয়েছে — মোবাইলের রিডারেও খুলবে।");
    } catch {
      setNote("EPUB তৈরি করা যায়নি।");
    } finally {
      setBusy(null);
    }
  }

  function downloadMarkdown() {
    saveBlob(new Blob([toMarkdown({ name: filename, pages })], { type: "text/markdown;charset=utf-8" }), `${stem}.md`);
  }

  async function copyShareLink() {
    setBusy("share");
    setNote(null);
    try {
      const payload = await encodeShare({ name: filename, pages });
      const prefix = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
      const url = `${window.location.origin}${prefix}/share/#d=${payload}`;
      if (url.length > SHARE_LIMIT) {
        setNote(
          `নথিটি লিংকের জন্য বড় (${Math.round(url.length / 1000)} হাজার অক্ষর) — EPUB বা Word ফাইল পাঠান, অথবা কম পাতা নিয়ে শেয়ার করুন।`,
        );
        return;
      }
      await navigator.clipboard.writeText(url);
      setNote("পাঠযোগ্য লিংক কপি হয়েছে — যে কেউ ব্রাউজারে খুলতে পারবে, অ্যাকাউন্ট লাগবে না।");
    } catch {
      setNote("লিংক কপি করা যায়নি; ব্রাউজার ক্লিপবোর্ডের অনুমতি দিন।");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="export" aria-labelledby="export-title">
      <div className="export__head">
        <span className="eyebrow" id="export-title">
          রপ্তানি ও শেয়ার
        </span>
      </div>
      <div className="export__actions">
        <button type="button" className="btn btn--quiet btn--small" onClick={downloadMarkdown}>
          <FileDown size={15} /> Markdown
        </button>
        <button type="button" className="btn btn--quiet btn--small" onClick={downloadEpub} disabled={busy !== null}>
          {busy === "epub" ? <Loader2 className="spin" size={15} /> : <BookOpen size={15} />} EPUB
        </button>
        <button type="button" className="btn btn--quiet btn--small" onClick={copyShareLink} disabled={busy !== null}>
          {busy === "share" ? <Loader2 className="spin" size={15} /> : <Link2 size={15} />} লিংক কপি
        </button>
      </div>
      {note && (
        <p className="note-strip note-strip--info" role="status">
          {note}
        </p>
      )}
      <p className="tools__hint">
        <Copy size={12} aria-hidden="true" /> শেয়ার লিংকে লেখাটি লিংকের ভেতরেই থাকে; কোনো সার্ভারে জমা হয় না।
      </p>
    </section>
  );
}
