"use client";

import { useRef, useState, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, FileText, FileUp, Loader2, X } from "lucide-react";
import { formatBytes } from "@/lib/format";

const MAX_BYTES = 20 * 1024 * 1024;

export function UploadForm() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function pick(next: File | undefined) {
    setError(null);
    if (!next) return;
    const isPdf = next.type === "application/pdf" || next.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setError("শুধু PDF ফাইল নেওয়া হয়।");
      return;
    }
    if (next.size > MAX_BYTES) {
      setError("ফাইলটি ২০ MB-এর বেশি। ছোট করে আবার চেষ্টা করুন।");
      return;
    }
    setFile(next);
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    pick(event.dataTransfer.files?.[0]);
  }

  async function upload() {
    if (!file || busy) return;
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/documents", { method: "POST", body });
      const payload = (await response.json()) as { document?: { id: string }; error?: string };
      if (!response.ok || !payload.document) {
        throw new Error(payload.error ?? "আপলোড ব্যর্থ হয়েছে।");
      }
      router.push(`/d/${payload.document.id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "আপলোড ব্যর্থ হয়েছে।");
      setBusy(false);
    }
  }

  return (
    <div className="upload-docket">
      <div className="docket-head">
        <h2>নথি জমা দিন</h2>
        <span>০১ / PDF</span>
      </div>

      <input
        ref={inputRef}
        id="pdf-upload"
        className="sr-only"
        type="file"
        accept="application/pdf,.pdf"
        onChange={(event) => pick(event.target.files?.[0])}
        disabled={busy}
      />

      {!file ? (
        <label
          htmlFor="pdf-upload"
          className={`drop${dragging ? " is-dragging" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <FileUp className="drop__icon" size={30} strokeWidth={1.5} aria-hidden="true" />
          <span className="drop__title">PDF এখানে ছাড়ুন</span>
          <span className="drop__hint">বা ক্লিক করে ফাইল বাছুন · সর্বোচ্চ ২০ MB</span>
        </label>
      ) : (
        <div className="file-picked">
          <FileText size={22} strokeWidth={1.5} aria-hidden="true" />
          <div>
            <p className="file-picked__name">{file.name}</p>
            <p className="file-picked__meta">{formatBytes(file.size)} · PDF</p>
          </div>
          <button
            type="button"
            aria-label="নির্বাচিত ফাইল সরান"
            onClick={() => {
              setFile(null);
              if (inputRef.current) inputRef.current.value = "";
            }}
            disabled={busy}
          >
            <X size={18} />
          </button>
        </div>
      )}

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="upload-actions">
        <button type="button" className="btn btn--primary" onClick={upload} disabled={!file || busy}>
          {busy ? <Loader2 className="spin" size={18} aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}
          {busy ? "আপলোড হচ্ছে…" : "জমা দিয়ে এগিয়ে যান"}
        </button>
      </div>

      <div className="upload-fineprint">
        <span>শুধু PDF · লেখার স্তর থাকলে সবচেয়ে ভালো</span>
        <span>ফাইল এই মেশিনেই থাকে</span>
      </div>
    </div>
  );
}
