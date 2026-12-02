import type { Metadata } from "next";
import Link from "next/link";
import { FileDown, FolderOpen, Plus } from "lucide-react";
import { listDocuments } from "@/lib/documents";
import { formatBytes, formatDate, formatNumber } from "@/lib/format";
import { SourceLabel, StatusPill } from "@/components/status-pill";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "লাইব্রেরি",
  description: "রূপান্তর করা বাংলা PDF নথির তালিকা, ডেটাবেস থেকে।",
};

export default function LibraryPage() {
  const documents = listDocuments(100);

  return (
    <div className="shell">
      <header className="doc-head">
        <div className="crumbs">
          <Link href="/">স্টুডিও</Link>
          <span aria-hidden="true">/</span>
          <span>লাইব্রেরি</span>
        </div>
        <div className="doc-head__row">
          <div>
            <h1>নথির লাইব্রেরি</h1>
            <p style={{ color: "var(--muted)", marginTop: 8, maxWidth: "56ch", fontSize: 14 }}>
              এখানকার প্রতিটি সারি SQLite ডেটাবেসে সংরক্ষিত। নতুন করে রূপান্তর, প্রুফ শিট খোলা বা Word নামানো —
              সব পুরোনো নথি থেকেই।
            </p>
          </div>
          <div className="doc-head__actions">
            <Link className="btn btn--primary" href="/">
              <Plus size={17} aria-hidden="true" /> নতুন নথি
            </Link>
          </div>
        </div>
      </header>

      <div style={{ padding: "26px 0 60px" }}>
        {documents.length === 0 ? (
          <div className="empty-state">
            <FolderOpen size={24} style={{ color: "var(--accent)" }} aria-hidden="true" />
            <h3 style={{ marginTop: 10 }}>লাইব্রেরি ফাঁকা</h3>
            <p>স্টুডিওতে একটা PDF জমা দিন। রূপান্তরের পর নথিটি এখানে তারিখসহ জমা থাকবে।</p>
            <Link className="btn btn--primary btn--small" href="/" style={{ marginTop: 16 }}>
              স্টুডিওতে যান
            </Link>
          </div>
        ) : (
          <>
            <div className="section-head" style={{ marginBottom: 14 }}>
              <div>
                <span className="eyebrow">সংরক্ষিত</span>
                <h2 style={{ fontSize: "1.45rem" }}>{documents.length} নথি</h2>
              </div>
              <p>সর্বশেষ রূপান্তর উপরে</p>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <caption className="sr-only">সংরক্ষিত নথির তালিকা</caption>
                <thead>
                  <tr>
                    <th>নথি</th>
                    <th>অবস্থা</th>
                    <th>ধরন</th>
                    <th>পাতা</th>
                    <th>শব্দ</th>
                    <th>আকার</th>
                    <th>তারিখ</th>
                    <th>Word</th>
                  </tr>
                </thead>
                <tbody>
                  {documents.map((document) => (
                    <tr key={document.id}>
                      <td>
                        <Link href={`/d/${document.id}`} style={{ fontWeight: 600, textDecoration: "none" }}>
                          {document.filename}
                        </Link>
                        {document.error && (
                          <span style={{ display: "block", fontSize: 11.5, color: "var(--accent-deep)", marginTop: 2 }}>
                            {document.error}
                          </span>
                        )}
                      </td>
                      <td>
                        <StatusPill status={document.status} />
                      </td>
                      <td>
                        <SourceLabel source={document.source} />
                      </td>
                      <td className="num">{document.pageCount || "—"}</td>
                      <td className="num">{document.stats.words ? formatNumber(document.stats.words) : "—"}</td>
                      <td className="num">{formatBytes(document.bytes)}</td>
                      <td style={{ whiteSpace: "nowrap", fontSize: 12 }}>{formatDate(document.createdAt)}</td>
                      <td>
                        {document.hasDocx ? (
                          <a
                            href={`/api/documents/${document.id}/download`}
                            className="btn btn--quiet btn--small"
                            style={{ minHeight: 32, padding: "3px 9px" }}
                            aria-label={`${document.filename} Word ফাইল নামান`}
                          >
                            <FileDown size={14} /> .docx
                          </a>
                        ) : (
                          <span className="muted" style={{ fontSize: 12 }}>
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
