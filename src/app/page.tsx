import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { UploadForm } from "@/components/upload-form";
import { BatchUpload } from "@/components/batch-upload";
import { RecentDocuments } from "@/components/recent-documents";

type Tool = { name: string; detail: string; href: string };
type Group = { title: string; tools: Tool[] };

const GROUPS: Group[] = [
  {
    title: "ডকুমেন্ট ও OCR",
    tools: [
      { name: "PDF → Word স্টুডিও", detail: "লেখা, মার্জড টেবিল ও অনুচ্ছেদসহ এডিটেবল .docx", href: "/studio/" },
      { name: "পুরনো Bijoy .docx মেরামত", detail: "SutonnyMJ / ANSI ফাইল অক্ষত ফরম্যাটে ইউনিকোডে", href: "/tools/docx/" },
      { name: "একসাথে একাধিক PDF (ব্যাচ)", detail: "সর্বোচ্চ ৮টি PDF কিউ করে একটার পর একটা রূপান্তর", href: "#bulk" },
    ],
  },
  {
    title: "শুদ্ধি ও লিপি যাচাই",
    tools: [
      { name: "বানান ও যুক্তাক্ষর যাচাই", detail: "বাংলা একাডেমি বানান, ভেঙে যাওয়া কার ও যতিচিহ্ন", href: "/tools/spellcheck/" },
      { name: "সংখ্যা ও তারিখ রূপান্তর", detail: "২০২৬ ↔ 2026 দুই দিকেই বাংলা-ইংরেজি অঙ্ক বদলানো", href: "/tools/numerals/" },
      { name: "মিশ্র লিপি নির্ণয় ও মেরামত", detail: "একই লেখায় Bijoy, ইউনিকোড ও ইংরেজি আলাদা করা", href: "/tools/script/" },
    ],
  },
  {
    title: "টাইপিং ও শব্দ বিশ্লেষণ",
    tools: [
      { name: "ফোনেটিক টাইপিং (Avro · ITRANS)", detail: "ami kemon acho → আমি কেমন আছো (যুক্তাক্ষরসহ)", href: "/tools/typing/" },
      { name: "বাংলা → রোমান লিপ্যন্তর", detail: "বাংলা অনুচ্ছেদ সহজ ইংরেজি উচ্চারণে রূপান্তর", href: "/tools/roman/" },
      { name: "শব্দমূল ও স্টপওয়ার্ড গণনা", detail: "মানুষেরা → মানুষ ও অনুচ্ছেদের মূল শব্দ নির্ণয়", href: "/tools/stemmer/" },
    ],
  },
  {
    title: "ভয়েস ও অনুবাদ",
    tools: [
      { name: "বাংলা পড়ে শোনান", detail: "ডিভাইসের বাংলা ভয়েসে সরাসরি পাঠ (Web Speech)", href: "/tools/read/" },
      { name: "মুখে বলে লিখুন", detail: "মাইক্রোফোনে বাংলা বলে সরাসরি লেখায় রূপান্তর", href: "/tools/dictation/" },
      { name: "বাংলা ↔ ইংরেজি অনুবাদ", detail: "শুধু অনুবাদ বোতামে চাপলে MyMemory-তে পাঠায়", href: "/tools/translate/" },
    ],
  },
];

export default function HomePage() {
  return (
    <div className="workbench">
      <section className="hero-stage" aria-labelledby="ws-title">
        <div className="shell hero-stage__grid">
          <div className="hero-stage__copy">
            <h1 id="ws-title">বাংলা PDF থেকে নির্ভুল Word (.docx)</h1>
            <p className="hero-stage__lead">
              স্ক্যান করা সরকারি সার্কুলার (বাংলা + ইংরেজি OCR), মার্জড সেলসহ টেবিল এবং পুরনো Bijoy/SutonnyMJ
              নথি এডিটেবল Word-এ রূপান্তর করুন — সরাসরি আপনার ব্রাউজারে, কোনো সার্ভারে আপলোড ছাড়াই।
            </p>
            <div className="hero-stage__actions">
              <a className="btn btn--emerald" href="#tools">
                সব ভাষা টুল দেখুন
                <ArrowRight size={17} aria-hidden="true" />
              </a>
              <Link className="btn btn--ghost-light" href="/library/">
                আমার ডেস্ক
              </Link>
            </div>
            <p className="hero-stage__facts">
              সর্বোচ্চ ২০ MB PDF · টেবিল ও মার্জড ঘর রক্ষা · IndexedDB-তে শুধু এই ডিভাইসে সংরক্ষণ
            </p>
          </div>

          <div className="hero-stage__dock" id="quick-start">
            <div className="hero-dock__head">
              <h2>PDF → Word রূপান্তর</h2>
            </div>
            <UploadForm />
          </div>
        </div>
      </section>

      <section className="shell desk-dock" aria-label="সাম্প্রতিক কাজ ও ব্যাচ রূপান্তর">
        <div className="ws-panel">
          <div className="ws-panel__head">
            <h2>আমার ডেস্ক</h2>
            <Link href="/library/">সব ফাইল দেখুন</Link>
          </div>
          <RecentDocuments limit={5} />
        </div>

        <div className="desk-dock__bulk" id="bulk">
          <BatchUpload />
        </div>
      </section>

      <section className="shell ledger-section" id="tools" aria-labelledby="tools-title">
        <div className="ws-section-head">
          <h2 id="tools-title">কোন কাজটি করবেন, বেছে নিন</h2>
          <Link href="/tools/" className="ws-more">
            ১১টি টুলের পূর্ণ তালিকা <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>

        <div className="ledger-grid">
          {GROUPS.map((group) => (
            <section className="ledger-group" key={group.title}>
              <h3>{group.title}</h3>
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
          ))}
        </div>
      </section>
    </div>
  );
}
