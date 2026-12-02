import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { DocxUnicode } from "@/components/docx-unicode";

export const metadata: Metadata = {
  title: "ANSI Word → ইউনিকোড",
  description: "SutonnyMJ, Bijoy বা Nikosh ফন্টে লেখা .docx ফাইল ব্রাউজারেই ইউনিকোড বাংলায় বদলান।",
};

export default function DocxUnicodePage() {
  return (
    <div className="shell" style={{ paddingBlock: 48 }}>
      <Link href="/tools/" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" />
        সব টুল
      </Link>
      <header style={{ marginBlock: "20px 26px" }}>
        <span className="eyebrow">লেখার টুল</span>
        <h1 style={{ fontSize: "clamp(1.6rem, 3vw, 2.2rem)" }}>পুরোনো Word ফাইল ইউনিকোডে</h1>
        <p style={{ color: "var(--muted)", marginTop: 10, maxWidth: "60ch" }}>
          Bijoy যুগের .docx ফাইল এখনো অনেক দপ্তরে চলে। এখানে ফাইলটি দিলে ভেতরের লেখা ইউনিকোড বাংলায়
          বদলে যাবে — কপি-পেস্ট, খোঁজা আর সম্পাদনা সবই তখন সহজ।
        </p>
      </header>
      <DocxUnicode />
    </div>
  );
}
