"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Studio } from "@/components/studio";
import { UploadForm } from "@/components/upload-form";

export function StudioRoute() {
  const params = useSearchParams();
  const id = params.get("id");
  if (!id) {
    return (
      <div className="shell" style={{ paddingBlock: 48 }}>
        <header style={{ marginBottom: 24 }}>
          <span className="eyebrow">লেখো স্টুডিও · PDF → Word</span>
          <h1 style={{ fontSize: "clamp(1.6rem, 3vw, 2.2rem)", marginTop: 6 }}>নতুন PDF রূপান্তর করুন</h1>
          <p style={{ color: "var(--muted)", marginTop: 8, maxWidth: "60ch" }}>
            ইউনিকোড, পুরনো Bijoy/SutonnyMJ কিংবা স্ক্যান করা PDF দিন — ব্রাউজারেই এডিটেবল Word (.docx) তৈরি
            হবে। আগের কাজ দেখতে চাইলে{" "}
            <Link href="/library/">লাইব্রেরিতে যান</Link>।
          </p>
        </header>
        <div style={{ maxWidth: 560 }}>
          <UploadForm />
        </div>
      </div>
    );
  }
  return <Studio id={id} />;
}
