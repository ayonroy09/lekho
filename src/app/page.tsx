import Link from "next/link";
import { ArrowRight, Check, Clock3, ShieldCheck, Sparkles, Type } from "lucide-react";
import { UploadForm } from "@/components/upload-form";
import { DocumentRow } from "@/components/document-row";
import { listDocuments } from "@/lib/documents";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const documents = listDocuments(6);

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
                <ShieldCheck size={15} aria-hidden="true" /> টেবিল থেকে টেবিল
              </li>
            </ul>
            <p className="hero__footnote">
              এখন লেখার স্তরসহ PDF-এ সবচেয়ে ভালো কাজ করে। স্ক্যান করা কপির OCR, ছবি ও বানান পরীক্ষা পরের ধাপে —
              যা নেই, তার প্রতিশ্রুতি দিই না।
            </p>
          </div>
          <UploadForm />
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
            <p>PDF বাছুন বা টেনে ছাড়ুন। ২০ MB পর্যন্ত, ফাইল আপনার মেশিনেই থাকে — কোনো তৃতীয় পক্ষে যায় না।</p>
          </li>
          <li>
            <div className="step__num">০২</div>
            <h3>লেখা পড়া ও মেরামত</h3>
            <p>
              প্রতি পাতার লেখা, ফন্ট ও অবস্থান পড়া হয়। পুরোনো Bijoy/SutonnyMJ হলে ANSI গ্লিফ ইউনিকোডে ফেরে —
              পাশাপাশি মিলিয়ে দেখা যায়।
            </p>
          </li>
          <li>
            <div className="step__num">০৩</div>
            <h3>Word ও প্রুফ</h3>
            <p>
              শিরোনাম, অনুচ্ছেদ, টেবিল ও পৃষ্ঠা-বিভাজনসহ .docx নামান। Word-এ লেখা সম্পাদনাযোগ্য টেক্সট, ছবির
              টুকরো নয়।
            </p>
          </li>
        </ol>
        <p className="scope-note">
          <Clock3 size={15} aria-hidden="true" />
          <span>
            এই সংস্করণে আছে: লেখার স্তরসহ PDF → DOCX, টেবিল শনাক্তকরণ, ANSI মেরামত, পাশাপাশি প্রুফ। পরের ধাপে
            আসছে: OCR, ছবি/শেপ, বাংলা বানান ও ব্যাকরণ, অনুবাদ, ভয়েস।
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
          {documents.length > 0 ? <Link href="/library">সব নথি দেখুন →</Link> : <p>প্রথম নথি জমা দিলে এখানে জমা থাকবে।</p>}
        </div>

        {documents.length === 0 ? (
          <div className="empty-state">
            <Sparkles size={22} style={{ color: "var(--accent)" }} aria-hidden="true" />
            <h3 style={{ marginTop: 8 }}>ডেস্ক এখন ফাঁকা</h3>
            <p>উপরের বাক্সে একটা বাংলা PDF ছাড়ুন। রূপান্তরের পর নথিটি এখানেই থেকে যাবে, আবার খুলে দেখতে পারবেন।</p>
          </div>
        ) : (
          <div className="doc-list">
            {documents.map((document) => (
              <DocumentRow key={document.id} document={document} />
            ))}
          </div>
        )}
        {documents.length > 0 && (
          <p style={{ marginTop: 16, fontSize: 12.5, color: "var(--muted)" }}>
            সব নথি এই মেশিনের SQLite ডেটাবেসে থাকে।{" "}
            <Link href="/library" style={{ color: "var(--accent-deep)" }}>
              লাইব্রেরি খুলুন <ArrowRight size={12} style={{ display: "inline" }} />
            </Link>
          </p>
        )}
      </section>
    </div>
  );
}
