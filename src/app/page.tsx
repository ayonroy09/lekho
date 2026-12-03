import Link from "next/link";
import { ArrowRight, Check, Clock3, ShieldCheck, Sparkles, Type } from "lucide-react";
import { UploadForm } from "@/components/upload-form";
import { BatchUpload } from "@/components/batch-upload";
import { RecentDocuments } from "@/components/recent-documents";

export default function HomePage() {
  return (
    <div className="shell">
      <section className="hero">
        <div className="hero__grid">
          <div>
            <span className="eyebrow">বাংলা লেখার সব টুল · এক সাইটে</span>
            <h1 className="bangla-book">
              বাংলা লেখার সব কিছু, <em>এক জায়গায়</em>।
            </h1>
            <p className="hero__lead bangla-book">
              PDF-এর লেখা এডিটেবল Word বানাও, পুরনো SutonnyMJ/Bijoy লেখা ফিক্স করো, রোমানে লিখে বাংলা টাইপ করো,
              বানান আর যতিচিহ্নের ভুল ধরো, লেখা শুনো বা নিজে বলে লেখো। সাইনআপ নেই, ফাইল কোথাও যায় না — সব তোমার
              ব্রাউজারেই।
            </p>
            <ul className="hero__points">
              <li>
                <Check size={15} aria-hidden="true" /> PDF → Word
              </li>
              <li>
                <Type size={15} aria-hidden="true" /> টাইপিং + ANSI ফিক্স
              </li>
              <li>
                <ShieldCheck size={15} aria-hidden="true" /> সব ডিভাইসেই · নো আপলোড
              </li>
            </ul>
            <p className="hero__footnote">
              নিচে PDF ফেললেই Word রেডি। টাইপিং, বানান, ভয়েস, রোমান, অনুবাদ — সব{" "}
              <Link href="/tools/">লেখার টুল</Link> পাতায়।
            </p>
          </div>
          <UploadForm />
          <BatchUpload />
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <span className="eyebrow">কীভাবে কাজ করে</span>
            <h2 className="bangla-book">তিন ধাপ, কোনো ম্যাজিক নেই</h2>
          </div>
          <p>প্রতিটা ধাপে দেখতে পাবেন কী হচ্ছে — কোন পাতা ইউনিকোড, কোনটা ঠিক করা হচ্ছে, কোথায় লেখাই নেই।</p>
        </div>
        <ol className="steps">
          <li>
            <div className="step__num">০১</div>
            <h3>PDF দিন</h3>
            <p>PDF বেছে নিন বা টেনে ছেড়ে দিন। ফাইল আপনার ব্রাউজারেই থাকে — কোথাও আপলোড হয় না।</p>
          </li>
          <li>
            <div className="step__num">০২</div>
            <h3>লেখা পড়া আর ঠিক করা</h3>
            <p>
              প্রতি পাতার লেখা, ফন্ট আর কোথায় বসানো আছে — সব পড়া হয়। পুরনো Bijoy/SutonnyMJ হলে ANSI গ্লিফ আবার
              ইউনিকোডে ফেরে, স্ক্যান করা পাতা হলে OCR পড়ে। পাশাপাশি রেখে মিলিয়ে দেখতে পারবেন।
            </p>
          </li>
          <li>
            <div className="step__num">০৩</div>
            <h3>Word নামান, মিলিয়ে দেখুন</h3>
            <p>
              শিরোনাম, প্যারাগ্রাফ, টেবিল আর পৃষ্ঠা-বিভাজনসহ .docx নামান — চাইলে মূল পাতার ছবিও সাথে। Word-এ লেখা
              থাকবে টেক্সট হিসেবেই, ছবির টুকরো নয়।
            </p>
          </li>
        </ol>
        <p className="scope-note">
          <Clock3 size={15} aria-hidden="true" />
          <span>
            যা আছে: লেখার স্তরসহ PDF → DOCX, টেবিল, ANSI মেরামত, পাশাপাশি প্রুফ, OCR (বাংলা+ইংরেজি), মূল পাতার ছবি,
            বানান আর গঠন যাচাই, পড়ে শোনানো, ভয়েস ইনপুট, অনুবাদ। যা এখনো নেই: হাতে আঁকা ছবি/শেপ আলাদা করে
            এডিটযোগ্য করা, আর পুরো ব্যাকরণ পরীক্ষা।
          </span>
        </p>
      </section>

      <div className="manifesto">
        <div className="shell manifesto__inner">
          <blockquote className="bangla-book">
            আমরা ছবি নিই না — <span>PDF-এর ভেতরের লেখাটাই</span> নিই। তাই Word-এ লেখা আসে টেক্সট হিসেবেই।
          </blockquote>
          <div className="manifesto__aside">
            <b>কেন আলাদা</b>
            PDF-এর ভেতরের লেখার স্তর, গ্লিফ আর পজিশন পড়ে আমরা প্যারাগ্রাফ আর টেবিল নতুন করে সাজাই। ফলে Word-এ
            অক্ষর খোদাই করা ছবি নয় — বানান বদলানো, খোঁজা, অনুবাদ করা সবই চলে।
          </div>
        </div>
      </div>

      <section className="section">
        <div className="section-head">
          <div>
            <span className="eyebrow">আপনার ডেস্ক</span>
            <h2 className="bangla-book">এই ব্রাউজারের ফাইলগুলো</h2>
          </div>
          <Link href="/library">সব দেখুন →</Link>
        </div>
        <RecentDocuments />
        <p style={{ marginTop: 16, fontSize: 12.5, color: "var(--muted)" }}>
          ফাইলগুলো এই ব্রাউজারের IndexedDB-তে জমা থাকে — অ্যাপটা শুধু স্ট্যাটিক ফাইল, তাই কোনো সার্ভারে কিছু যায়
          না।{" "}
          <Link href="/library" style={{ color: "var(--accent-deep)" }}>
            লাইব্রেরি খুলুন <ArrowRight size={12} style={{ display: "inline" }} />
          </Link>
        </p>
        <p style={{ marginTop: 8, fontSize: 12.5, color: "var(--muted)" }}>
          <Sparkles size={12} style={{ display: "inline", marginRight: 4 }} aria-hidden="true" />
          লেখা নিয়ে আরও:{" "}
          <Link href="/tools/" style={{ color: "var(--accent-deep)" }}>
            টাইপিং, বানান, পড়ে শোনানো, ভয়েস ইনপুট আর অনুবাদ
          </Link>
        </p>
      </section>
    </div>
  );
}
