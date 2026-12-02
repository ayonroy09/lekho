"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Files, Loader2 } from "lucide-react";
import { convertForQueue, runQueue, batchSummary, type BatchItem } from "@/lib/batch";
import { saveUpload } from "@/lib/jobs";

const MAX_FILES = 8;
const MAX_BYTES = 20 * 1024 * 1024;

/**
 * Several PDFs at once. Files are queued, converted one after another, and each result links to
 * its own studio page; the queue lives only in this tab.
 */
export function BatchUpload() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<BatchItem[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(files: FileList | null) {
    if (!files || files.length === 0 || running) return;
    const chosen = [...files].filter((file) => file.type === "application/pdf" || /\.pdf$/i.test(file.name));
    if (chosen.length === 0) {
      setError("শুধু PDF ফাইল নেওয়া হয়।");
      return;
    }
    if (chosen.length > MAX_FILES) {
      setError(`একসাথে সর্বোচ্চ ${MAX_FILES}টি ফাইল।`);
      return;
    }
    if (chosen.some((file) => file.size > MAX_BYTES)) {
      setError("একটি ফাইল ২০ MB-এর বেশি।");
      return;
    }
    setError(null);
    setRunning(true);
    try {
      const jobs = [];
      for (const file of chosen) {
        const job = await saveUpload(file);
        jobs.push({ id: job.id, name: job.filename });
      }
      await runQueue(jobs, {
        convert: (id, onProgress) => convertForQueue(id, onProgress),
        onUpdate: setItems,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ব্যাচ চালানো যায়নি।");
    } finally {
      setRunning(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="batch">
      <div className="batch__head">
        <div>
          <span className="eyebrow">একসাথে কয়েকটি</span>
          <h2>ব্যাচ রূপান্তর</h2>
        </div>
        <span className="tools__hint">সর্বোচ্চ {MAX_FILES}টি PDF · একটার পর একটা</span>
      </div>

      <input
        ref={inputRef}
        id="batch-upload"
        className="sr-only"
        type="file"
        accept="application/pdf,.pdf"
        multiple
        onChange={(event) => void start(event.target.files)}
        disabled={running}
      />

      <label htmlFor="batch-upload" className={`btn btn--quiet${running ? " is-busy" : ""}`}>
        {running ? <Loader2 className="spin" size={16} /> : <Files size={16} />}
        {running ? "সারি চলছে…" : "ফাইল বাছুন"}
      </label>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {items.length > 0 && (
        <>
          <p className="tools__hint" role="status">
            {batchSummary(items)}
          </p>
          <ul className="batch__list">
            {items.map((item) => (
              <li key={item.id} className={`batch__item batch__item--${item.status}`}>
                <span className="batch__name">{item.name}</span>
                <span className="batch__state">
                  {item.status === "queued" && "সারিতে"}
                  {item.status === "working" && (item.progress || "চলছে…")}
                  {item.status === "failed" && (item.error ?? "ব্যর্থ")}
                  {item.status === "ready" && `${item.pages} পাতা · ${item.words} শব্দ`}
                </span>
                {item.status === "ready" && (
                  <Link className="batch__open" href={`/studio/?id=${item.id}`}>
                    খুলুন <ArrowRight size={13} />
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
