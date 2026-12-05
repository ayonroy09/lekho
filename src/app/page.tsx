import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  FileText,
  HardDrive,
  Keyboard,
  Mic,
  ShieldCheck,
  SpellCheck,
  Type,
} from "lucide-react";
import { UploadForm } from "@/components/upload-form";
import { BatchUpload } from "@/components/batch-upload";
import { RecentDocuments } from "@/components/recent-documents";

type Tool = { name: string; detail: string; href: string };
type Group = { title: string; note: string; icon: LucideIcon; tools: Tool[] };

const GROUPS: Group[] = [
  {
    title: "রূপান্তর",
    note: "PDF, স্ক্যান কপি, টেবিল — সব এডিটেবল Word-এ",
    icon: FileText,
    tools: [
      { name: "PDF → Word", detail: "লেখা, টেবিল আর পাতা — এডিটেবল .docx", href: "/studio/" },
      { name: "পুরনো Bijoy ফাইল", detail: "SutonnyMJ / ANSI লেখা ইউনিকোডে", href: "/tools/docx/" },
      { name: "একসাথে অনেক ফাইল", detail: "একবারে ৮টি PDF, একটা একটা করে", href: "#bulk" },
    ],
  },
  {
    title: "শুদ্ধি",
    note: "বানান, যুক্তাক্ষর, সংখ্যা ও তারিখ",
    icon: SpellCheck,
    tools: [
      { name: "বানান ও যুক্তাক্ষর", detail: "ভাঙা অক্ষর, ভুল চিহ্ন, পুরনো বানান", href: "/tools/spellcheck/" },
      { name: "সংখ্যা ও তারিখ", detail: "২০২৬ ↔ 2026, দুই দিকেই", href: "/tools/numerals/" },
      { name: "অক্ষর শুদ্ধি", detail: "মিশ্র লিপি আর নষ্ট কোড পরিষ্কার", href: "/tools/script/" },
    ],
  },
  {
    title: "টাইপিং",
    note: "অভ্র, ITRANS ও রোমান রূপান্তর",
    icon: Keyboard,
    tools: [
      { name: "ফোনেটিক টাইপিং", detail: "ami kemon acho → আমি কেমন আছো", href: "/tools/typing/" },
      { name: "বাংলা → রোমান", detail: "বাংলা লেখা ইংরেজি অক্ষরে", href: "/tools/roman/" },
      { name: "শব্দমূল ও স্টপওয়ার্ড", detail: "মানুষেরা → মানুষ; বারবার আসা শব্দ", href: "/tools/stemmer/" },
    ],
  },
  {
    title: "মুখে ও কানে",
    note: "পড়ে শোনান, বলে লিখুন, অনুবাদ করুন",
    icon: Mic,
    tools: [
      { name: "পড়ে শোনান", detail: "বাংলা ভয়েসে পাতা পড়ে দেয়", href: "/tools/read/" },
      { name: "বলে লিখুন", detail: "মুখের কথা সরাসরি লেখায়", href: "/tools/dictation/" },
      { name: "অনুবাদ", detail: "বাংলা ↔ ইংরেজি, বাক্য ধরে ধরে", href: "/tools/translate/" },
    ],
  },
];

export default function HomePage() {
  return (
    <div className="shell workspace">
      <section className="ws-hero" aria-labelledby="ws-title">
        <div className="ws-hero__copy">
          <span className="eyebrow">টুলবক্স</span>
          <h1 id="ws-title">
            কোন কাজটি করতে চান, <em>বেছে নিন</em>
          </h1>
          <p className="ws-hero__lead">
            প্রতিটি টুল আলাদা, ফলাফল এক জায়গায়। ফাইল কনভার্ট করুন, লেখা শুধরে নিন, টাইপ করুন বা পড়ে
            শোনান — কোনো ধাপেই অ্যাকাউন্ট খুলতে হবে না।
          </p>
          <div className="ws-hero__actions">
            <a className="btn btn--primary" href="#tools">
              টুল বেছে নিন
              <ArrowDown size={18} aria-hidden="true" />
            </a>
            <Link className="btn btn--quiet" href="/library/">
              আমার ডেস্ক
            </Link>
          </div>
          <ul className="ws-facts">
            <li>
              <Check size={16} aria-hidden="true" /> ১১টি টুল
            </li>
            <li>
              <ShieldCheck size={16} aria-hidden="true" /> সাইনআপ ছাড়াই
            </li>
            <li>
              <HardDrive size={16} aria-hidden="true" /> ফাইল ব্রাউজারেই
            </li>
          </ul>
        </div>

        <div className="ws-quick" id="quick-start">
          <div className="ws-quick__head">
            <h2>হাতের কাজ সেরে ফেলুন</h2>
            <span className="ws-chip">PDF → Word</span>
          </div>
          <UploadForm />
        </div>
      </section>

      <div className="ws-layout">
        <section className="ws-tools" id="tools" aria-labelledby="tools-title">
          <div className="ws-section-head">
            <div>
              <span className="eyebrow">টুলবক্স</span>
              <h2 id="tools-title">কাজ বেছে নিন</h2>
            </div>
            <Link href="/tools/" className="ws-more">
              সব টুল <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>

          <div className="ws-groups">
            {GROUPS.map((group) => {
              const Icon = group.icon;
              return (
                <section className="ws-group" key={group.title} aria-labelledby={`group-${group.title}`}>
                  <header className="ws-group__head">
                    <span className="ws-group__icon">
                      <Icon size={19} aria-hidden="true" />
                    </span>
                    <div>
                      <h3 id={`group-${group.title}`}>{group.title}</h3>
                      <p>{group.note}</p>
                    </div>
                  </header>
                  <ul className="ws-tool-list">
                    {group.tools.map((tool) => (
                      <li key={tool.name}>
                        <Link className="ws-tool" href={tool.href}>
                          <span className="ws-tool__text">
                            <span className="ws-tool__title">{tool.name}</span>
                            <span className="ws-tool__detail">{tool.detail}</span>
                          </span>
                          <ArrowUpRight className="ws-tool__arrow" size={16} aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </section>

        <aside className="ws-rail" aria-label="আপনার ডেস্ক">
          <section className="ws-panel">
            <div className="ws-panel__head">
              <h2>আপনার ডেস্ক</h2>
              <Link href="/library/">সব ফাইল</Link>
            </div>
            <RecentDocuments limit={4} />
          </section>

          <section className="ws-panel ws-panel--note">
            <h2>নথি কোথায় যায়?</h2>
            <p>
              কোথাও যায় না। রূপান্তর আপনার ব্রাউজারেই চলে, ফাইল কোনো সার্ভারে জমা হয় না। ডেস্কটি শুধু
              এই ডিভাইসে থাকে — ব্রাউজারের ডেটা মুছলে সেটিও মুছে যায়।
            </p>
            <Link href="/tools/" className="ws-panel__link">
              <Type size={16} aria-hidden="true" /> সব টুল দেখুন
            </Link>
          </section>
        </aside>
      </div>

      <section className="ws-bulk" id="bulk" aria-labelledby="bulk-title">
        <div className="ws-section-head">
          <div>
            <span className="eyebrow">দল বেঁধে</span>
            <h2 id="bulk-title">একসাথে অনেক নথি</h2>
          </div>
          <p className="ws-bulk__note">স্ক্যান করা ফাইলগুলো একবারে ছাড়ুন — প্রতিটির ফলাফল আলাদা থাকবে।</p>
        </div>
        <BatchUpload />
      </section>
    </div>
  );
}
