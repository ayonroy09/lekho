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
            <span className="eyebrow">PDF → Word · বাংলা ডকুমেন্ট স্টুডিও</span>
            <h1>
              PDF-এর বাংলা, <em>এডিটযোগ্য</em>।
            </h1>
            <p className="hero__lead">
              যুক্তাক্ষর ভাঙে, টেবিল হারায়, শেষে পুরোটা নতুন করে টাইপ — এই ঝামেলা থাক। লেখো PDF-এর লেখার স্তর পড়ে,
              দরকারে SutonnyMJ/Bijoy-এর ANSI গ্লিফ মেরামত করে, একটা সত্যিকারের <b>.docx</b> বানায়। তারপর মূল পাতার
              পাশে রেখে মিলিয়ে দেখায়।
            </p>
            <ul className="hero__points">
              <li>
                <Check size={15} aria-hidden="true" /> যুক্তাক্ষর অটুট
              </li>
              <li>
                <Type size={15} aria-hidden="true" /> ANSI → ইউনিকোড
              </li>
              <li>
                <ShieldCheck size={15} aria-hidden="true" /> ফাইল ডিভাইস ছাড়ে না
              </li>
            </ul>
            <p className="hero__footnote">
              কোনো অ্যাকাউন্ট নেই, কোনো সার্ভার নেই — পুরো রূপান্তর আপনার ব্রাউজারেই চলে। স্ক্যান করা পাতা OCR দিয়ে
              পড়া হয়, আর বানান যাচাই, পড়ে শোনানো ও অনুবাদ আলাদা টুলে আছে।
            </p>
          </div>
          <UploadForm />
          <BatchUpload />
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <span className="eyebrow">কার্যপ্রণালী</span>
            <h2>তিন ধাপ, কোনো জাদু নয়</h2>
          </div>
          <p>প্রতিটি ধাপে যা ঘটছে তা দেখা যায় — কোন পাতা ইউনিকোড, কোনটা মেরামত করা, কোনটায় লেখা নেই।</p>
        </div>
        <ol className="steps">
          <li>
            <div className="step__num">০১</div>
            <h3>নথি জমা</h3>
            <p>PDF বাছুন বা টেনে ছাড়ুন। ফাইল আপনার ব্রাউজারেই থাকে — কোনো সার্ভারে আপলোড হয় না।</p>
          </li>
          <li>
            <div className="step__num">০২</div>
            <h3>লেখা পড়া ও মেরামত</h3>
            <p>
              প্রতি পাতার লেখা, ফন্ট ও অবস্থান পড়া হয়। পুরোনো Bijoy/SutonnyMJ হলে ANSI গ্লিফ ইউনিকোডে ফেরে,
              স্ক্যান করা পাতা হলে OCR পড়ে — পাশাপাশি মিলিয়ে দেখা যায়।
            </p>
          </li>
          <li>
            <div className="step__num">০৩</div>
            <h3>Word ও প্রুফ</h3>
            <p>
              শিরোনাম, অনুচ্ছেদ, টেবিল ও পৃষ্ঠা-বিভাজনসহ .docx নামান — চাইলে মূল পাতার ছবিও সঙ্গে। Word-এ লেখা
              সম্পাদনাযোগ্য টেক্সট, ছবির টুকরো নয়।
            </p>
          </li>
        </ol>
        <p className="scope-note">
          <Clock3 size={15} aria-hidden="true" />
          <span>
            যা আছে: লেখার স্তরসহ PDF → DOCX, টেবিল, ANSI মেরামত, পাশাপাশি প্রুফ, OCR (বাংলা+ইংরেজি), মূল পাতার ছবি,
            বানান-কাঠামো যাচাই, পড়ে শোনানো, ভয়েস ইনপুট ও অনুবাদ। যা এখনো নেই: হাতে আঁকা ছবি/শেপ আলাদা করে
            সম্পাদনাযোগ্য করা, আর পূর্ণ ব্যাকরণ পরীক্ষা।
          </span>
        </p>
      </section>

      <div className="manifesto">
        <div className="shell manifesto__inner">
          <blockquote>
            আমরা ছবি নয়, <span>পড়া লেখা</span> নিই। তাই Word-এ লেখা আসে টেক্সট হয়েই।
          </blockquote>
          <div className="manifesto__aside">
            <b>কেন আলাদা</b>
            PDF-এর ভেতরের লেখার স্তর, গ্লিফ আর অবস্থান পড়ে আমরা অনুচ্ছেদ ও টেবিল নতুন করে সাজাই। ফলে অক্ষর খোদাই
            করা ছবি নয় — Word-এ বানান বদলানো, খোঁজা, অনুবাদ করা যায়।
          </div>
        </div>
      </div>

      <section className="section">
        <div className="section-head">
          <div>
            <span className="eyebrow">ডেস্ক</span>
            <h2>সাম্প্রতিক নথি</h2>
          </div>
          <Link href="/library">সব নথি দেখুন →</Link>
        </div>
        <RecentDocuments />
        <p style={{ marginTop: 16, fontSize: 12.5, color: "var(--muted)" }}>
          নথিগুলো এই ব্রাউজারের IndexedDB-তে থাকে — অ্যাপটি কেবল স্ট্যাটিক ফাইল, তাই কোনো সার্ভারে কিছু জমা হয় না।{" "}
          <Link href="/library" style={{ color: "var(--accent-deep)" }}>
            লাইব্রেরি খুলুন <ArrowRight size={12} style={{ display: "inline" }} />
          </Link>
        </p>
        <p style={{ marginTop: 8, fontSize: 12.5, color: "var(--muted)" }}>
          <Sparkles size={12} style={{ display: "inline", marginRight: 4 }} aria-hidden="true" />
          লেখা নিয়ে আরও:{" "}
          <Link href="/tools/" style={{ color: "var(--accent-deep)" }}>
            বানান যাচাই, পড়ে শোনানো, ভয়েস ইনপুট ও অনুবাদ
          </Link>
        </p>
      </section>
    </div>
  );
}
