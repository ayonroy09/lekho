import Link from "next/link";

export default function NotFound() {
  return (
    <div className="shell" style={{ padding: "80px 28px", maxWidth: 720 }}>
      <span className="eyebrow">৪০৪</span>
      <h1 style={{ fontFamily: "var(--font-display)", fontWeight: 400, fontSize: "2.4rem", margin: "14px 0 8px" }}>
        এই পাতা খুঁজে পাওয়া গেল না
      </h1>
      <p style={{ color: "var(--muted)", maxWidth: "48ch" }}>
        নথিটি হয়তো মুছে ফেলা হয়েছে, অথবা ঠিকানাটি ভুল। লাইব্রেরিতে ফিরে দেখুন।
      </p>
      <div style={{ display: "flex", gap: 10, marginTop: 20, flexWrap: "wrap" }}>
        <Link className="btn btn--primary" href="/">
          স্টুডিও
        </Link>
        <Link className="btn btn--quiet" href="/library/">
          লাইব্রেরি
        </Link>
      </div>
    </div>
  );
}
