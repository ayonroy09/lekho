"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, FileDown, Loader2 } from "lucide-react";
import type { BengaliFontId } from "@/lib/conversion/fonts";
import { ConvertPanel } from "@/components/convert-panel";
import { BeforeConvert } from "@/components/before-convert";
import { ProofSheet } from "@/components/proof-sheet";
import { ProofReader } from "@/components/proof-reader";
import { downloadDocx } from "@/lib/jobs";
import { getJob, type JobRecord } from "@/lib/store";
import { formatBytes } from "@/lib/format";
import { DocumentTools } from "@/components/document-tools";
import { ExportBar } from "@/components/export-bar";

export function Studio({ id }: { id: string }) {
  const [job, setJob] = useState<JobRecord | null | undefined>(undefined);
  const [font, setFont] = useState<BengaliFontId>("hind-siliguri");

  useEffect(() => {
    let cancelled = false;
    getJob(id)
      .then((found) => {
        if (!cancelled) setJob(found);
      })
      .catch(() => {
        if (!cancelled) setJob(null);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const pdf = job?.pdf ?? null;
  const fileUrl = useMemo(() => (pdf ? URL.createObjectURL(pdf) : null), [pdf]);
  useEffect(() => () => {
    if (fileUrl) URL.revokeObjectURL(fileUrl);
  }, [fileUrl]);

  if (job === undefined) {
    return (
      <div className="shell" style={{ padding: "80px 0" }}>
        <p className="note-strip note-strip--info" role="status">
          নথি খোলা হচ্ছে…
        </p>
      </div>
    );
  }

  if (job === null) {
    return (
      <div className="shell" style={{ padding: "60px 0" }}>
        <div className="empty-state">
          <h3>এই নথিটি খুঁজে পাওয়া যায়নি</h3>
          <p>
            নথিগুলো ব্রাউজারেই রাখা হয় — অন্য ব্রাউজারে, অন্য ফোনে বা ব্রাউজারের ডেটা মুছে ফেললে তালিকাটি খালি হয়ে
            যায়। PDF আবার জমা দিলে নতুন করে রূপান্তর হবে।
          </p>
          <Link className="btn btn--primary btn--small" href="/" style={{ marginTop: 16 }}>
            স্টুডিওতে যান
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="shell">
      <header className="doc-head">
        <div className="crumbs">
          <Link href="/">
            <ArrowLeft size={13} style={{ display: "inline", marginRight: 4 }} />
            স্টুডিও
          </Link>
          <span aria-hidden="true">/</span>
          <span>{job.filename}</span>
        </div>
        <div className="doc-head__row">
          <div>
            <h1 style={{ wordBreak: "break-word" }}>{job.filename}</h1>
            <p style={{ color: "var(--muted)", marginTop: 8, fontSize: 13.5 }}>
              {formatBytes(job.bytes)} · {job.pageCount ? `${job.pageCount} পাতা · ` : ""}
              {job.pageCount && job.stats.words ? `${job.stats.words} শব্দ · ` : ""}
              {job.report.engine}
            </p>
          </div>
          <div className="doc-head__actions">
            {job.hasDocx && (
              <button type="button" className="btn btn--quiet" onClick={() => downloadDocx(job)}>
                <FileDown size={17} aria-hidden="true" /> .docx
              </button>
            )}
            <Link className="btn btn--quiet" href="/library/">
              লাইব্রেরি
            </Link>
          </div>
        </div>
      </header>

      <div className="studio">
        <div className="studio__side">
          <ConvertPanel
            job={job}
            font={font}
            onFontChange={setFont}
            onDone={async (next) => {
              const fresh = await getJob(next.id);
              setJob(fresh ?? next);
            }}
          />
          {job.status === "ready" && (
            <>
              <DocumentTools
                filename={job.filename}
                pages={job.pages.map((page) => ({ pageNumber: page.pageNumber, text: page.text }))}
              />
              <ProofReader job={job} onCorrected={setJob} />
            </>
          )}
        </div>

        <div className="studio__main">
          {job.status === "ready" && job.pages.length > 0 && fileUrl ? (
            <>
              <ProofSheet
                document={job}
                pages={job.pages}
                fileUrl={fileUrl}
                onDownload={() => downloadDocx(job)}
                font={font}
                onFontChange={setFont}
              />
              <ExportBar
                filename={job.filename}
                pages={job.pages.map((page) => ({ pageNumber: page.pageNumber, text: page.text }))}
              />
            </>
          ) : fileUrl ? (
            <BeforeConvert document={job} fileUrl={fileUrl} />
          ) : (
            <div className="empty-state">
              <Loader2 className="spin" size={20} aria-hidden="true" />
              <p style={{ marginTop: 8 }}>PDF প্রস্তুত হচ্ছে…</p>
            </div>
          )}

          {job.report.warnings.length > 0 && (
            <div className="warnings">
              {job.report.warnings.map((warning) => (
                <p key={warning} className="note-strip note-strip--warn">
                  {warning}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
