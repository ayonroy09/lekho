import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "টুলগুলো",
  description: "বাংলা লেখার টুল — টাইপিং, বানান, পড়া, অনুবাদ, সংখ্যা — প্রতিটা আলাদা পাতা, সব ব্রাউজারেই।",
};

const TOOLS = [
  {
    href: "/tools/typing/",
    title: "ফোনেটিক টাইপিং",
    tag: "Avro · ITRANS",
    blurb: "ami kemon acho লিখলে কেমন আছো হয়ে যাবে — Avro ও ITRANS নিয়মে, যুক্তাক্ষরসহ।",
  },
  {
    href: "/tools/roman/",
    title: "বাংলা → রোমান",
    tag: "Romanize",
    blurb: "বাংলা লেখা ইংরেজি অক্ষরে — ami bangla likhi। খোঁজা বা শেখার জন্য।",
  },
  {
    href: "/tools/spellcheck/",
    title: "বানান যাচাই",
    tag: "বাংলা একাডেমি",
    blurb: "ভাঙা যুক্তাক্ষর, ভুল চিহ্ন আর পুরনো বানান ধরে মেরামতের পরামর্শ দেয়।",
  },
  {
    href: "/tools/read/",
    title: "পড়ে শোনান",
    tag: "Web Speech",
    blurb: "লেখা ফোনের বাংলা ভয়েসে শুনুন। লেখা কোথাও আপলোড হয় না।",
  },
  {
    href: "/tools/dictation/",
    title: "বলে লিখুন",
    tag: "Dictation",
    blurb: "মাইকে বাংলা বলুন, লেখা হয়ে যাবে।",
  },
  {
    href: "/tools/translate/",
    title: "অনুবাদ",
    tag: "bn ↔ en",
    blurb: "বাংলা ↔ ইংরেজি — শুধু অনুবাদ চাপলেই লেখাটুকু যায়।",
  },
  {
    href: "/tools/stemmer/",
    title: "শব্দমূল",
    tag: "Stemmer",
    blurb: "মানুষেরা → মানুষ, বইগুলোকে → বই, পড়ছে → পড়। নিয়মভিত্তিক, অভিধান ছাড়াই।",
  },
  {
    href: "/tools/numerals/",
    title: "সংখ্যা",
    tag: "২০২৬ ↔ 2026",
    blurb: "২০২৬ ↔ 2026 — বাংলা আর ইংরেজি অঙ্ক দুই দিকেই।",
  },
  {
    href: "/tools/stopwords/",
    title: "স্টপওয়ার্ড",
    tag: "Frequency",
    blurb: "লেখায় কোন সাধারণ শব্দগুলো সবচেয়ে বেশি, গুনে দেখুন।",
  },
  {
    href: "/tools/script/",
    title: "কোন লেখা কেমন",
    tag: "Classifier",
    blurb: "কোন লাইন পুরনো Bijoy আর কোনটা ইংরেজি, আলাদা করে চেনায় ও বদলায়।",
  },
  {
    href: "/tools/docx/",
    title: "ANSI .docx মেরামত",
    tag: "Bijoy → Unicode",
    blurb: "Bijoy/SutonnyMJ ফন্টের পুরনো Word ফাইল ইউনিকোডে বদলে দেয়।",
  },
];

export default function ToolsPage() {
  return (
    <div className="shell" style={{ paddingBlock: 48 }}>
      <header style={{ marginBottom: 28 }}>
        <span className="eyebrow">টুলগুলো</span>
        <h1 style={{ fontSize: "clamp(1.7rem, 3.2vw, 2.35rem)", marginTop: 8 }}>এক টুল, এক পাতা</h1>
        <p style={{ color: "var(--muted)", marginTop: 10, maxWidth: "60ch" }}>
          যা দরকার সেটাই খুলুন। সব টুল ব্রাউজারেই চলে — অ্যাকাউন্ট লাগে না, ফাইল কোথাও যায় না।
        </p>
      </header>

      <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(265px, 1fr))" }}>
        {TOOLS.map((tool) => (
          <Link
            key={tool.href}
            href={tool.href}
            style={{
              border: "1px solid var(--line)",
              borderRadius: "var(--r-lg)",
              background: "var(--surface)",
              padding: 18,
              display: "grid",
              gap: 8,
              color: "inherit",
              textDecoration: "none",
              boxShadow: "var(--shadow-1)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <strong style={{ fontSize: "1.05rem" }}>{tool.title}</strong>
              <span className="ws-chip">{tool.tag}</span>
            </div>
            <span style={{ color: "var(--muted)", fontSize: ".92rem", lineHeight: 1.55 }}>{tool.blurb}</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 13, fontWeight: 600, color: "var(--accent-deep)" }}>
              খুলুন <ArrowRight size={14} aria-hidden="true" />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
