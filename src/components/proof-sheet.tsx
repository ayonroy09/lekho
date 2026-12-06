"use client";

import { useState } from "react";
import { Check, ChevronLeft, ChevronRight, Copy, FileDown } from "lucide-react";
import { getBengaliFont, type BengaliFontId } from "@/lib/conversion/fonts";
import type { DocumentView, PageView } from "@/lib/types";
import { FontPicker } from "./font-picker";
import { QualityStamp, SourceLabel } from "./status-pill";
import { PdfPageCanvas } from "./pdf-page-canvas";
import { StructurePreview } from "./structure-preview";

export function ProofSheet({
  document,
  pages,
  fileUrl,
  onDownload,
  initialPage = 0,
  font = "hind-siliguri",
  onFontChange,
}: {
  document: DocumentView;
  pages: PageView[];
  fileUrl: string;
  onDownload: () => void;
  initialPage?: number;
  font?: BengaliFontId;
  onFontChange?: (next: BengaliFontId) => void;
}) {
  const [index, setIndex] = useState(Math.min(initialPage, Math.max(0, pages.length - 1)));
  const [copied, setCopied] = useState(false);
  const page = pages[index];
  const blocks = document.report.pages.find((entry) => entry.page === page?.pageNumber)?.blocks;

  if (!page) {
    return (
      <div className="empty-state">
        <h3>কোনো পাতার লেখা পাওয়া যায়নি</h3>
        <p>আবার রূপান্তর করে দেখুন।</p>
      </div>
    );
  }

  const move = (delta: number) => {
    setCopied(false);
    setIndex((current) => Math.min(pages.length - 1, Math.max(0, current + delta)));
  };

  async function copyText() {
    try {
      await navigator.clipboard.writeText(page.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="proof" aria-label="মূল ও রূপান্তরিত পৃষ্ঠার তুলনা">
      <div className="proof__bar">
        <h2 className="proof__title">প্রুফ শিট</h2>
        <QualityStamp quality={page.quality} />
        <div className="pager" role="group" aria-label="পৃষ্ঠা বদল">
          <button type="button" onClick={() => move(-1)} disabled={index === 0} aria-label="আগের পৃষ্ঠা">
            <ChevronLeft size={18} />
          </button>
          <span>
            {index + 1} / {pages.length}
          </span>
          <button
            type="button"
            onClick={() => move(1)}
            disabled={index === pages.length - 1}
            aria-label="পরের পৃষ্ঠা"
          >
            <ChevronRight size={18} />
          </button>
        </div>
        {onFontChange && <FontPicker id="proof-font" value={font} onChange={onFontChange} compact showSample={false} />}
        <button type="button" className="btn btn--quiet btn--small" onClick={copyText}>
          {copied ? <Check size={15} /> : <Copy size={15} />}
          {copied ? "কপি হয়েছে" : "লেখা কপি"}
        </button>
        <button type="button" className="btn btn--ink btn--small" onClick={onDownload}>
          <FileDown size={15} aria-hidden="true" />
          .docx
        </button>
      </div>

      <div className="proof__panes">
        <div className="pane">
          <div className="pane__label">
            <b>মূল PDF</b>
            <span>পৃষ্ঠা {page.pageNumber}</span>
          </div>
          <div className="pane__body">
            <PdfPageCanvas documentId={document.id} fileUrl={fileUrl} pageNumber={page.pageNumber} />
          </div>
        </div>

        <div className="pane">
          <div className="pane__label">
            <b>Word-এ যাওয়া লেখা</b>
            <span>
              <SourceLabel source={page.source} /> · {page.words} শব্দ
            </span>
          </div>
          <div className="pane__body">
            {page.quality === "empty" ? (
              <div className="preview-page" lang="bn">
                <div className="preview-page__head">
                  <span>পৃষ্ঠা {page.pageNumber}</span>
                  <span>লেখার স্তর নেই</span>
                </div>
                <p style={{ color: "#7d7466" }}>
                  এই পাতায় কোনো লেখা পাওয়া যায়নি। স্ক্যান করা পাতা হলে “OCR” চালু করে আবার রূপান্তর করুন।
                </p>
              </div>
            ) : (
              <StructurePreview
                blocks={blocks}
                pageNumber={page.pageNumber}
                lines={page.lines}
                fallback={page.text}
                fontFamily={getBengaliFont(font).cssFamily}
              />
            )}
          </div>
        </div>
      </div>

      <div className="proof__foot">
        <span>Word ফাইলে লেআউট নতুন করে সাজানো হয় — লেখা, ক্রম ও টেবিল ধরে রাখা হয়।</span>
        <span className="mono">
          {page.tables} টেবিল · {page.lines} লাইন
        </span>
      </div>
    </section>
  );
}
