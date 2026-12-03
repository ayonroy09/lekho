import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "টুলগুলো",
  description: "বাংলা লেখার টুল — টাইপিং, বানান, পড়া, অনুবাদ, সংখ্যা — প্রতিটা আলাদা পাতা, সব ব্রাউজারেই।",
};

const TOOLS = [
  {
    href: "/tools/typing",
    title: "ফোনেটিক টাইপিং",
    blurb: "ami kemon acho লিখলে কেমন আছো হয়ে যাবে — Avro-ধাঁচে, যুক্তাক্ষরসহ।",
  },
  {
    href: "/tools/roman",
    title: "বাংলা → রোমান",
    blurb: "বাংলা লেখা ইংরেজি অক্ষরে — ami bangla likhi। খোঁজা বা শেখার জন্য।",
  },
  {
    href: "/tools/spellcheck",
    title: "বানান যাচাই",
    blurb: "ভাঙা যুক্তাক্ষর, ভুল চিহ্ন আর পুরনো বানান ধরে মেরামতের পরামর্শ দেয়।",
  },
  {
    href: "/tools/read",
    title: "পড়ে শোনান",
    blurb: "লেখা ফোনের ভয়েসে শুনুন। লেখা কোথাও আপলোড হয় না।",
  },
  {
    href: "/tools/dictation",
    title: "বলে লিখুন",
    blurb: "মাইকে বাংলা বলুন, লেখা হয়ে যাবে।",
  },
  {
    href: "/tools/translate",
    title: "অনুবাদ",
    blurb: "বাংলা ↔ ইংরেজি — শুধু বোতাম চাপলেই লেখাটুকু যায়।",
  },
  {
    href: "/tools/stemmer",
    title: "শব্দমূল",
    blurb: "পড়ছে → পড়া, বইগুলোকে → বই। নিয়মভিত্তিক, অভিধান ছাড়াই।",
  },
  {
    href: "/tools/numerals",
    title: "সংখ্যা",
    blurb: "২০২৬ ↔ 2026 — বাংলা আর ইংরেজি অঙ্ক দুই দিকেই।",
  },
  {
    href: "/tools/stopwords",
    title: "স্টপওয়ার্ড",
    blurb: "লেখায় কোন শব্দগুলো সবচেয়ে বেশি, গুনে দেখুন।",
  },
  {
    href: "/tools/script",
    title: "কোন লেখা কেমন",
    blurb: "কোন লাইন পুরনো Bijoy আর কোনটা ইংরেজি, আলাদা করে দেখায়।",
  },
  {
    href: "/tools/docx",
    title: "ANSI .docx মেরামত",
    blurb: "Bijoy/SutonnyMJ ফন্টের পুরনো Word ফাইল ইউনিকোডে বদলে দেয়।",
  },
];

export default function ToolsPage() {
  return (
    <div className="shell" style={{ paddingBlock: 48 }}>
      <header style={{ marginBottom: 26 }}>
        <span className="eyebrow">টুলগুলো</span>
        <h1 style={{ fontSize: "clamp(1.6rem, 3vw, 2.2rem)", marginTop: 6 }}>এক টুল, এক পাতা</h1>
        <p style={{ color: "var(--muted)", marginTop: 10, maxWidth: "60ch" }}>
          যা দরকার সেটাই খুলুন। সব টুল ব্রাউজারেই চলে — অ্যাকাউন্ট লাগে না, ফাইল কোথাও যায় না।
        </p>
      </header>

      <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
        {TOOLS.map((tool) => (
          <Link
            key={tool.href}
            href={`${tool.href}/`}
            style={{
              border: "1px solid var(--line)",
              borderRadius: 14,
              background: "var(--paper)",
              padding: 16,
              display: "grid",
              gap: 6,
              color: "inherit",
              textDecoration: "none",
            }}
          >
            <strong style={{ fontSize: "1.02rem" }}>{tool.title}</strong>
            <span style={{ color: "var(--muted)", fontSize: ".92rem", lineHeight: 1.55 }}>{tool.blurb}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
