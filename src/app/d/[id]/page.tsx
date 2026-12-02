import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileDown, Info } from "lucide-react";
import { BeforeConvert } from "@/components/before-convert";
import { ConvertPanel } from "@/components/convert-panel";
import { Pipeline } from "@/components/pipeline";
import { ProofSheet } from "@/components/proof-sheet";
import { QualityStamp, SourceLabel, StatusPill } from "@/components/status-pill";
import { documentExists, findDocument, findPages, toPublic } from "@/lib/documents";
import { formatBytes, formatDate, formatDuration, formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!documentExists(id)) return { title: "নথি পাওয়া যায়নি" };
  const row = findDocument(id);
  return { title: row?.filename ?? "নথি" };
}

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!documentExists(id)) notFound();
  const row = findDocument(id);
  if (!row) notFound();

  const document = toPublic(row);
  const pages = findPages(id).map((page) => ({
    pageNumber: page.pageNumber,
    text: page.text,
    source: page.source,
    quality: page.quality,
    lines: page.lines,
    words: page.words,
    tables: page.tables,
    note: page.note,
  }));

  return (
    <div className="shell">
      <header className="doc-head">
        <nav className="crumbs" aria-label="ব্রেডক্রাম্ব">
          <Link href="/library">লাইব্রেরি</Link>
          <span aria-hidden="true">/</span>
          <span>নথি</span>
        </nav>
        <div className="doc-head__row">
          <div>
            <h1>{document.filename}</h1>
            <div className="doc-head__meta">
              <StatusPill status={document.status} />
              <span className="mono">{formatBytes(document.bytes)}</span>
              <span aria-hidden="true">·</span>
              <span className="mono">{document.pageCount ? `${document.pageCount} পাতা` : "পাতা অজানা"}</span>
              <span aria-hidden="true">·</span>
              <span>{formatDate(document.createdAt)}</span>
              <span aria-hidden="true">·</span>
              <SourceLabel source={document.source} />
            </div>
          </div>
          <div className="doc-head__actions">
            {document.status === "ready" && (
              <a className="btn btn--ink" href={`/api/documents/${document.id}/download`}>
                <FileDown size={17} aria-hidden="true" /> Word নামান
              </a>
            )}
            <Link className="btn btn--quiet" href="/">
              <ArrowLeft size={17} aria-hidden="true" /> নতুন নথি
            </Link>
          </div>
        </div>
      </header>

      <div className="doc-layout">
        <aside className="rail">
          <div className="rail-block" style={{ borderTop: 0, paddingTop: 0 }}>
            <p className="rail-block__title">
              <span>রূপান্তর</span>
              <span>০২ / DOCX</span>
            </p>
            <ConvertPanel document={document} />
          </div>

          <div className="rail-block">
            <p className="rail-block__title">
              <span>ধাপ</span>
              <span>{document.status === "ready" ? "সম্পন্ন" : "চলমান"}</span>
            </p>
            <Pipeline document={document} />
          </div>

          <div className="rail-block">
            <p className="rail-block__title">
              <span>নথির তথ্য</span>
              <span className="mono">{formatBytes(document.bytes)}</span>
            </p>
            <dl className="facts">
              <div>
                <dt>পাতা</dt>
                <dd>{document.pageCount || "—"}</dd>
              </div>
              <div>
                <dt>শব্দ</dt>
                <dd>{document.stats.words ? formatNumber(document.stats.words) : "—"}</dd>
              </div>
              <div>
                <dt>টেবিল</dt>
                <dd>{document.status === "ready" ? document.stats.tables : "—"}</dd>
              </div>
              <div>
                <dt>সময়</dt>
                <dd>{document.status === "ready" ? formatDuration(document.report.timings.totalMs) : "—"}</dd>
              </div>
              <div>
                <dt>লেখার ধরন</dt>
                <dd style={{ fontSize: 12.5, fontFamily: "var(--font-sans)" }}>
                  <SourceLabel source={document.source} />
                </dd>
              </div>
              <div>
                <dt>তৈরি</dt>
                <dd style={{ fontSize: 12, fontFamily: "var(--font-sans)" }}>{formatDate(document.createdAt)}</dd>
              </div>
            </dl>
          </div>
        </aside>

        <div className="stack" style={{ gap: 22 }}>
          {document.status === "failed" && document.error && (
            <p className="note-strip note-strip--error" role="alert">
              {document.error}
            </p>
          )}

          {document.status === "ready" && pages.length > 0 ? (
            <ProofSheet document={document} pages={pages} />
          ) : (
            <BeforeConvert document={document} />
          )}

          {document.status === "uploaded" && (
            <p className="note-strip note-strip--info">
              বাঁয়ের PDF দেখা যাচ্ছে। “Word-এ রূপান্তর করুন” চাপলে লেখা পড়া হবে — লেখার স্তর নেই এমন পাতাও জমা থাকবে,
              যাতে পরে OCR দিয়ে পড়া যায়।
            </p>
          )}

          {document.report.warnings.length > 0 && (
            <div className="stack" style={{ gap: 8 }}>
              {document.report.warnings.map((warning) => (
                <p key={warning} className="note-strip">
                  <Info size={15} style={{ flex: "none", marginTop: 2 }} aria-hidden="true" />
                  <span>{warning}</span>
                </p>
              ))}
            </div>
          )}

          {document.report.pages.length > 0 && (
            <section aria-labelledby="page-report">
              <div className="section-head" style={{ paddingBottom: 10, marginBottom: 14 }}>
                <div>
                  <span className="eyebrow">যাচাই</span>
                  <h2 id="page-report" style={{ fontSize: "1.45rem" }}>
                    পাতায় কী পাওয়া গেল
                  </h2>
                </div>
                <p>
                  {document.stats.pages} পাতা · {formatNumber(document.stats.words)} শব্দ · {document.stats.tables} টেবিল
                </p>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <caption className="sr-only">প্রতিটি পৃষ্ঠার লেখার মান ও পরিসংখ্যান</caption>
                  <thead>
                    <tr>
                      <th>পাতা</th>
                      <th>লেখার ধরন</th>
                      <th>শব্দ</th>
                      <th>লাইন</th>
                      <th>টেবিল</th>
                      <th>মান</th>
                    </tr>
                  </thead>
                  <tbody>
                    {document.report.pages.map((page) => (
                      <tr key={page.page}>
                        <td className="page-cell">{String(page.page).padStart(2, "0")}</td>
                        <td>
                          <SourceLabel source={page.source} />
                        </td>
                        <td className="num">{formatNumber(page.words)}</td>
                        <td className="num">{page.lines}</td>
                        <td className="num">{page.tables}</td>
                        <td>
                          <QualityStamp quality={page.quality} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {document.status === "ready" && (
            <p className="scope-note">
              <Info size={15} aria-hidden="true" />
              <span>
                এখন .docx-এ লেখা, শিরোনাম, অনুচ্ছেদ, সাধারণ টেবিল ও পৃষ্ঠা-বিভাজন যায়। ছবি, শেপ, স্ক্যান করা
                পাতার OCR ও বানান পরীক্ষা পরের ধাপে। Word-এ বাংলা দেখাতে “Nirmala UI” ব্যবহার করা হয়েছে।
              </span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
