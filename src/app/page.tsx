import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  FileSearch,
  FileSpreadsheet,
  Keyboard,
  Languages,
  ListFilter,
  Mic,
  RefreshCcw,
  ScanText,
  Sigma,
  Sparkles,
  Type,
  Volume2,
  Wrench,
} from "lucide-react";

function RefreshCcwIcon() {
  return <RefreshCcw size={18} className="quick-card__icon" aria-hidden="true" />;
}
import { BatchUpload } from "@/components/batch-upload";
import { HomeWorkbench } from "@/components/home-workbench";
import { RecentDocuments } from "@/components/recent-documents";
import { UploadForm } from "@/components/upload-form";

const GROUPS = [
  {
    name: "নথি ও লিপি রূপান্তর",
    badge: "PDF · Word · Bijoy",
    items: [
      {
        href: "/tools/docx/",
        title: "পুরনো .docx → ইউনিকোড",
        detail: "SutonnyMJ / Bijoy ফন্টে লেখা Word ফাইল বিন্যাস না ভেঙে ইউনিকোড বাংলা করে",
        icon: FileSpreadsheet,
      },
      {
        href: "/tools/script/",
        title: "কোন লেখা কেমন যাচাই",
        detail: "মিশ্র Bijoy, ইউনিকোড ও ইংরেজি লাইন আলাদা করে চিনে মেরামত করে",
        icon: FileSearch,
      },
      {
        href: "/tools/numerals/",
        title: "বাংলা ↔ ইংরেজি সংখ্যা",
        detail: "১২৩৪ ও 1234 এক ক্লিকে উল্টে নিন",
        icon: Type,
      },
    ],
  },
  {
    name: "লেখা ও বানান",
    badge: "Avro · Bangla Academy",
    items: [
      {
        href: "/tools/typing/",
        title: "ফোনেটিক টাইপিং ও ফন্ট",
        detail: "Avro বা ITRANS ছাঁচে রোমানে টাইপ করুন এবং ৮টি ওপেন-সোর্স ফন্টে দেখুন",
        icon: Keyboard,
      },
      {
        href: "/tools/spellcheck/",
        title: "বাংলা বানান ও শৈলী যাচাই",
        detail: "যুক্তাক্ষর-ত্রুটি, দাঁড়ি-ফাঁকা ও বাংলা একাডেমির রীতি ধরে সংশোধন",
        icon: Wrench,
      },
      {
        href: "/tools/roman/",
        title: "বাংলা → রোমান / বাংলিশ",
        detail: "বাংলা লেখা সহজ ইংরেজি বর্ণে লিপ্যন্তর",
        icon: Sparkles,
      },
    ],
  },
  {
    name: "কণ্ঠ ও অনুবাদ",
    badge: "Voice · Translate",
    items: [
      {
        href: "/tools/read/",
        title: "বাংলা লেখা পড়ে শোনানো",
        detail: "আপনার ব্রাউজারের নিজস্ব কণ্ঠ ব্যবহার করে পাতা বা অনুচ্ছেদ পড়ে শোনায়",
        icon: Volume2,
      },
      {
        href: "/tools/dictation/",
        title: "বলে বাংলা লেখা (Dictation)",
        detail: "মাইক্রোফোনে বাংলা বলে সরাসরি এডিটেবল টেক্সট বা নোট তৈরি",
        icon: Mic,
      },
      {
        href: "/tools/translate/",
        title: "বাংলা ↔ ইংরেজি অনুবাদ",
        detail: "প্রয়োজন হলে শুধু অনুচ্ছেদটুকু পাঠিয়ে দ্রুত বাংলা বা ইংরেজি অনুবাদ",
        icon: Languages,
      },
    ],
  },
  {
    name: "ভাষা বিশ্লেষণ ও গবেষণা",
    badge: "NLP · Tokens",
    items: [
      {
        href: "/tools/stemmer/",
        title: "বাংলা শব্দমূল (Stemmer)",
        detail: "বিভক্তি, প্রত্যয় ও ক্রিয়া-রূপ বাদ দিয়ে শব্দের মূল রূপ আলাদা করে",
        icon: ListFilter,
      },
      {
        href: "/tools/stopwords/",
        title: "স্টপওয়ার্ড গণনা",
        detail: "অনুচ্ছেদে পুনরাবৃত্ত অব্যয়, সর্বনাম ও সহায়ক শব্দ খুঁজে বের করে",
        icon: Sigma,
      },
      {
        href: "/library/",
        title: "নথি লাইব্রেরি ও রপ্তানি",
        detail: "ব্রাউজারে সংরক্ষিত নথি, Markdown ও EPUB রিডার এক্সপোর্ট",
        icon: BookOpen,
      },
    ],
  },
];

export default function HomePage() {
  return (
    <>
      <section className="hero-stage" aria-labelledby="hero-title">
        <div className="shell hero-stage__grid">
          <div className="hero-stage__copy">
            <span className="eyebrow" style={{ color: "#34d399" }}>
              এক জায়গায় বাংলা PDF, OCR, ফন্ট ও ভাষা স্টুডিও
            </span>
            <h1 id="hero-title">বাংলা PDF, ফন্ট, টাইপিং ও লেখার পূর্ণাঙ্গ স্টুডিও</h1>
            <p className="hero-stage__lead">
              স্ক্যান করা বা Bijoy ফন্টে লেখা <strong style={{ color: "#ffffff" }}>বাংলা PDF</strong> থেকে টেবিল-ছবিসহ{" "}
              <strong style={{ color: "#ffffff" }}>Word (.docx)</strong> বানান; পাশাপাশি ফোনেটিক টাইপিং,{" "}
              <strong style={{ color: "#ffffff" }}>৮টি ওপেন-সোর্স বাংলা ফন্ট</strong> প্রিভিউ ও এম্বেডিং, বানান যাচাই,
              বিজয় রূপান্তর এবং কণ্ঠ টুল — সবকিছু আপনার ব্রাউজারেই।
            </p>
            <div className="hero-stage__actions">
              <a href="#workbench" className="btn btn--emerald">
                বাংলা ওয়ার্কবেঞ্চ চালু করুন <ArrowRight size={17} aria-hidden="true" />
              </a>
              <Link href="/tools/" className="btn btn--ghost-light">
                সব ১১টি টুল <ArrowUpRight size={17} aria-hidden="true" />
              </Link>
              <a href="#desk" className="btn btn--ghost-light">
                ব্যাচ ও সংরক্ষিত ডেস্ক
              </a>
            </div>
            <div className="hero-pillars" aria-label="মূল সক্ষমতা">
              <span className="hero-pillar">
                <ScanText size={14} aria-hidden="true" /> দ্বৈত বাংলা+ইংরেজি OCR ও সরাসরি PDF ইঞ্জিন
              </span>
              <span className="hero-pillar">৮টি SIL OFL ফন্ট এম্বেডিং</span>
              <span className="hero-pillar">শতভাগ ব্রাউজারে চলে · কোন ফাইল আপলোড হয় না</span>
            </div>
          </div>

          <div className="hero-stage__dock">
            <div className="hero-dock__head">
              <h2>PDF → Word (.docx) ও OCR স্টুডিও</h2>
              <p className="tools__hint" style={{ margin: "4px 0 0" }}>
                ইউনিকোড, Bijoy/SutonnyMJ কিংবা স্ক্যান করা PDF বেছে নিন — টেবিল ও প্রুফ শিটসহ Word পাবেন।
              </p>
            </div>
            <UploadForm />
          </div>
        </div>
      </section>

      <section className="quick-strip" aria-label="দ্রুত প্রবেশ">
        <div className="shell quick-strip__grid">
          <Link href="/studio/" className="quick-card">
            <ScanText size={18} className="quick-card__icon" aria-hidden="true" />
            <div>
              <strong>PDF → Word স্টুডিও</strong>
              <span>স্ক্যান OCR + সরাসরি লিপি</span>
            </div>
          </Link>
          <a href="#workbench" className="quick-card">
            <Keyboard size={18} className="quick-card__icon" aria-hidden="true" />
            <div>
              <strong>টাইপিং ও ৮টি বাংলা ফন্ট</strong>
              <span>Avro / ITRANS + লাইভ তুলনা</span>
            </div>
          </a>
          <Link href="/tools/spellcheck/" className="quick-card">
            <Wrench size={18} className="quick-card__icon" aria-hidden="true" />
            <div>
              <strong>বানান, কণ্ঠ ও অনুবাদ</strong>
              <span>বাংলা একাডেমি রীতি ও TTS</span>
            </div>
          </Link>
          <Link href="/tools/docx/" className="quick-card">
            <RefreshCcwIcon />
            <div>
              <strong>Bijoy ↔ ইউনিকোড</strong>
              <span>SutonnyMJ টেক্সট ও .docx</span>
            </div>
          </Link>
        </div>
      </section>

      <HomeWorkbench />

      <section className="ledger-section" aria-labelledby="suite-title">
        <div className="shell">
          <div className="ws-section-head">
            <div>
              <span className="eyebrow">সম্পূর্ণ টুল ডিরেক্টরি</span>
              <h2 id="suite-title">প্রতিটি কাজের আলাদা ও মনোযোগী পাতা</h2>
            </div>
            <Link href="/credits/" className="ws-more">
              লাইসেন্স ও ওপেন-সোর্স ঋণ <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>

          <div className="ledger-grid">
            {GROUPS.map((group) => (
              <div key={group.name} className="ledger-group">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                  <h3>{group.name}</h3>
                  <span className="mono" style={{ fontSize: 11, color: "var(--muted)" }}>
                    {group.badge}
                  </span>
                </div>
                <ul className="ws-tool-list">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <li key={item.href}>
                        <Link href={item.href} className="ws-tool">
                          <Icon size={18} style={{ color: "var(--accent)", flex: "none" }} aria-hidden="true" />
                          <span className="ws-tool__text">
                            <span className="ws-tool__title">{item.title}</span>
                            <span className="ws-tool__detail">{item.detail}</span>
                          </span>
                          <ArrowUpRight size={16} className="ws-tool__arrow" aria-hidden="true" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="desk" className="shell desk-dock" aria-label="ব্যাচ রূপান্তর এবং সাম্প্রতিক নথি">
        <BatchUpload />
        <div className="ws-panel">
          <div className="ws-panel__head">
            <div>
              <span className="eyebrow">আপনার ব্রাউজারে জমা</span>
              <h2>সাম্প্রতিক নথি</h2>
            </div>
            <Link href="/library/">সব নথি দেখুন →</Link>
          </div>
          <RecentDocuments limit={5} />
        </div>
      </section>
    </>
  );
}
