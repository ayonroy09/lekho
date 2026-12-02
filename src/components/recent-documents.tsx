"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { DocumentRow } from "@/components/document-row";
import { listJobs, type JobRecord } from "@/lib/store";

export function RecentDocuments({ limit = 6 }: { limit?: number }) {
  const [jobs, setJobs] = useState<JobRecord[] | null>(null);

  useEffect(() => {
    listJobs()
      .then((all) => setJobs(all.slice(0, limit)))
      .catch(() => setJobs([]));
  }, [limit]);

  if (jobs === null) {
    return (
      <p className="note-strip note-strip--info" role="status">
        ডেস্ক পড়া হচ্ছে…
      </p>
    );
  }

  if (jobs.length === 0) {
    return (
      <div className="empty-state">
        <Sparkles size={22} style={{ color: "var(--accent)" }} aria-hidden="true" />
        <h3 style={{ marginTop: 8 }}>ডেস্ক এখন ফাঁকা</h3>
        <p>উপরের বাক্সে একটা বাংলা PDF ছাড়ুন। রূপান্তরের পর নথিটি এখানেই থেকে যাবে, আবার খুলে দেখতে পারবেন।</p>
      </div>
    );
  }

  return (
    <div className="doc-list">
      {jobs.map((job) => (
        <DocumentRow key={job.id} document={job} />
      ))}
    </div>
  );
}
