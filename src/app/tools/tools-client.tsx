"use client";

import { useState } from "react";
import Link from "next/link";
import { TextTools } from "@/components/text-tools";
import { BengaliKit } from "@/components/bengali-kit";

export function ToolsPageClient() {
  const [text, setText] = useState("");
  const [committed, setCommitted] = useState("");

  return (
    <div className="shell" style={{ paddingBlock: 48 }}>
      <header style={{ marginBottom: 24 }}>
        <span className="eyebrow">লেখার টুল</span>
        <h1 style={{ fontSize: "clamp(1.6rem, 3vw, 2.2rem)" }}>লেখা যাচাই, পড়া আর অনুবাদ</h1>
        <p style={{ color: "var(--muted)", marginTop: 10, maxWidth: "60ch" }}>
          যেকোনো বাংলা লেখা এখানে পেস্ট করুন। এগুলোও ব্রাউজারেই চলে — কোনো অ্যাকাউন্ট নেই, কোনো আপলোড নেই।
        </p>
        <p style={{ marginTop: 14 }}>
          <Link href="/tools/docx/" className="btn btn--quiet btn--small">
            ANSI/Bijoy .docx ফাইল ইউনিকোডে বদলান
          </Link>
        </p>
      </header>

      {!committed ? (
        <div className="stack">
          <textarea
            className="textarea"
            rows={10}
            aria-label="লেখা"
            placeholder="এখানে বাংলা লেখা দিন…"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <button
            type="button"
            className="btn btn--primary"
            disabled={text.trim().length < 2}
            onClick={() => setCommitted(text)}
          >
            টুল খুলুন
          </button>
        </div>
      ) : (
        <div className="stack">
          <TextTools text={committed} filename="আপনার লেখা" />
          <button type="button" className="btn btn--quiet btn--small" onClick={() => setCommitted("")}>
            অন্য লেখা দিন
          </button>
        </div>
      )}

      <BengaliKit />
    </div>
  );
}
