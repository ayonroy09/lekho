"use client";

import { useRef, useState } from "react";
import { Check, Copy, FileDown, FileUp, Loader2 } from "lucide-react";
import { repairDocx, type DocxRepair } from "@/lib/conversion/from-docx";

function save(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function DocxUnicode() {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DocxRepair | null>(null);
  const [sourceName, setSourceName] = useState("");
  const [copied, setCopied] = useState(false);

  async function repair(file: File) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    setSourceName(file.name);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      setResult(await repairDocx(bytes, file.name));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ফাইলটি পড়া যায়নি।");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function copy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("ক্লিপবোর্ডে লেখা যায়নি; ফাইলটি নামিয়ে নিন।");
    }
  }

  return (
    <section className="docx-tool" aria-labelledby="docx-unicode-title">
      <div className="docx-tool__card">
        <div>
          <span className="eyebrow">পুরোনো ফাইল</span>
          <h2 id="docx-unicode-title" style={{ fontSize: "1.35rem", marginTop: 6 }}>
            ANSI/Bijoy Word ফাইল → ইউনিকোড
          </h2>
          <p style={{ color: "var(--muted)", marginTop: 8, maxWidth: "62ch" }}>
            SutonnyMJ, Bijoy বা Nikosh ফন্টে লেখা .docx ফাইল দিন। ফাইলের ভেতরের গ্লিফ কোড ইউনিকোড বাংলায়
            বদলে দেওয়া হবে, বিন্যাস আগের মতোই থাকবে। ফাইলটি ব্রাউজার থেকে কোথাও যায় না।
          </p>
        </div>

        <input
          ref={input}
          type="file"
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="visually-hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void repair(file);
          }}
        />
        <button type="button" className="btn btn--primary" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? <Loader2 size={18} className="spin" aria-hidden="true" /> : <FileUp size={18} aria-hidden="true" />}
          {busy ? "বদলানো হচ্ছে…" : ".docx ফাইল বাছুন"}
        </button>
      </div>

      {error && (
        <p className="note-strip note-strip--error" role="alert">
          {error}
        </p>
      )}

      {result && (
        <div className="docx-tool__card">
          <p className="note-strip note-strip--info">
            {result.source === "bijoy"
              ? `${sourceName}: ${result.changedRuns}টি রান ANSI থেকে ইউনিকোডে বদলানো হয়েছে।`
              : `${sourceName}: লেখা আগেই ইউনিকোড ছিল।`}
          </p>
          {result.warnings.map((warning) => (
            <p key={warning} className="note-strip note-strip--warn">
              {warning}
            </p>
          ))}
          <div className="docx-tool__actions">
            <button type="button" className="btn btn--primary" onClick={() => save(result.blob, result.filename)}>
              <FileDown size={18} aria-hidden="true" />
              ইউনিকোড .docx নামান
            </button>
            <button type="button" className="btn btn--quiet" onClick={copy}>
              {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
              {copied ? "কপি হয়েছে" : "লেখা কপি করুন"}
            </button>
          </div>
          <pre className="docx-tool__preview">
            {result.text.slice(0, 4000)}
          </pre>
        </div>
      )}
    </section>
  );
}
