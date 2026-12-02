"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FileDown, FolderOpen, Plus, Trash2 } from "lucide-react";
import { downloadDocx } from "@/lib/jobs";
import { listJobs, removeJob, type JobRecord } from "@/lib/store";
import { formatBytes, formatDate, formatNumber } from "@/lib/format";
import { SourceLabel, StatusPill } from "@/components/status-pill";

export function LibraryClient() {
  const [jobs, setJobs] = useState<JobRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listJobs()
      .then(setJobs)
      .catch((cause: unknown) => {
        setJobs([]);
        setError(cause instanceof Error ? cause.message : "লাইব্রেরি খোলা যায়নি।");
      });
  }, []);

  async function remove(id: string) {
    await removeJob(id);
    setJobs((current) => (current ? current.filter((job) => job.id !== id) : current));
  }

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
              নথিগুলো আপনার ব্রাউজারের নিজের স্টোরেজে (IndexedDB) থাকে — কোনো সার্ভারে যায় না, কোনো অ্যাকাউন্ট লাগে
              না। এই ব্রাউজার বা এই ফোনেই আবার খুলতে পারবেন।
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
        {error && (
          <p className="note-strip note-strip--error" role="alert">
            {error}
          </p>
        )}
        {jobs === null ? (
          <p className="note-strip note-strip--info" role="status">
            লাইব্রেরি পড়া হচ্ছে…
          </p>
        ) : jobs.length === 0 ? (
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
                <h2 style={{ fontSize: "1.45rem" }}>{jobs.length} নথি</h2>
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
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((job) => (
                    <tr key={job.id}>
                      <td>
                        <Link href={`/studio/?id=${job.id}`} style={{ fontWeight: 600, textDecoration: "none" }}>
                          {job.filename}
                        </Link>
                        {job.error && (
                          <span style={{ display: "block", fontSize: 11.5, color: "var(--accent-deep)", marginTop: 2 }}>
                            {job.error}
                          </span>
                        )}
                      </td>
                      <td>
                        <StatusPill status={job.status} />
                      </td>
                      <td>
                        <SourceLabel source={job.source} />
                      </td>
                      <td className="num">{job.pageCount || "—"}</td>
                      <td className="num">{job.stats.words ? formatNumber(job.stats.words) : "—"}</td>
                      <td className="num">{formatBytes(job.bytes)}</td>
                      <td style={{ whiteSpace: "nowrap", fontSize: 12 }}>{formatDate(job.createdAt)}</td>
                      <td>
                        {job.hasDocx ? (
                          <button
                            type="button"
                            onClick={() => downloadDocx(job)}
                            className="btn btn--quiet btn--small"
                            style={{ minHeight: 32, padding: "3px 9px" }}
                            aria-label={`${job.filename} Word ফাইল নামান`}
                          >
                            <FileDown size={14} /> .docx
                          </button>
                        ) : (
                          <span className="muted" style={{ fontSize: 12 }}>
                            —
                          </span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn--quiet btn--small"
                          style={{ minHeight: 32, padding: "3px 7px" }}
                          aria-label={`${job.filename} মুছে ফেলুন`}
                          onClick={() => remove(job.id)}
                        >
                          <Trash2 size={14} />
                        </button>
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
