"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  Copy,
  FileText,
  Keyboard,
  Languages,
  RefreshCcw,
  Sigma,
  Sparkles,
  Type,
  Wrench,
} from "lucide-react";
import { transliterate, transliterateItrans } from "@/lib/bangla-kit";
import { BENGALI_FONTS, getBengaliFont, type BengaliFontId } from "@/lib/conversion/fonts";
import { NumeralsTool, RomanizerTool, StemmerTool, StopwordTool } from "./bengali-kit";
import { FontPicker } from "./font-picker";
import { ScriptCheck } from "./script-check";
import { TextTools } from "./text-tools";

type WorkbenchTab = "typing" | "proofing" | "bijoy" | "analysis";

const TABS: Array<{ id: WorkbenchTab; label: string; hint: string; icon: typeof Keyboard }> = [
  { id: "typing", label: "টাইপিং ও বাংলা ফন্ট", hint: "Avro/ITRANS + ৮টি ফন্ট", icon: Keyboard },
  { id: "proofing", label: "বানান, কণ্ঠ ও অনুবাদ", hint: "বাংলা একাডেমি · TTS · অনুবাদ", icon: Wrench },
  { id: "bijoy", label: "বিজয় ↔ ইউনিকোড", hint: "SutonnyMJ ও মিশ্র লিপি", icon: RefreshCcw },
  { id: "analysis", label: "সংখ্যা, রোমান ও বিশ্লেষণ", hint: "অঙ্ক · শব্দমূল · স্টপওয়ার্ড", icon: Sigma },
];

const SAMPLE_PROOF_TEXT =
  "সরকারী অফিসের সব কাজগুলা সঠিক সময়ে শেষ করা উচিৎ। আপনি কেমন আছেন ?";

const ROMAN_PRESETS = [
  { label: "পরিচিতি", value: "ami bangla likhi, amar desh bangladesh" },
  { label: "যুক্তাক্ষর", value: "kkhoma shikkha onnoshondhan bangla sahitto proshashon" },
  { label: "দাপ্তরিক", value: "gonoprojatontri bangladesh sorkar, mahakhali dhaka" },
];

export function HomeWorkbench() {
  const [tab, setTab] = useState<WorkbenchTab>("typing");
  const [roman, setRoman] = useState(ROMAN_PRESETS[0].value);
  const [scheme, setScheme] = useState<"avro" | "itrans">("avro");
  const [font, setFont] = useState<BengaliFontId>("kalpurush");
  const [fontSize, setFontSize] = useState(23);
  const [showAllFonts, setShowAllFonts] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onSwitchTab = (event: Event) => {
      const detail = (event as CustomEvent<WorkbenchTab>).detail;
      if (detail) setTab(detail);
    };
    window.addEventListener("lekho:workbench-tab", onSwitchTab);
    return () => window.removeEventListener("lekho:workbench-tab", onSwitchTab);
  }, []);

  const bengali = scheme === "avro" ? transliterate(roman) : transliterateItrans(roman);
  const fontSpec = getBengaliFont(font);

  async function copyTyping() {
    if (!bengali) return;
    try {
      await navigator.clipboard.writeText(bengali);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section id="workbench" className="workbench-band" aria-labelledby="workbench-title">
      <div className="shell">
        <div className="ws-section-head">
          <div>
            <span className="eyebrow">এক পাতায় বাংলার সব কাজ</span>
            <h2 id="workbench-title">সরাসরি ব্যবহারের বাংলা ওয়ার্কবেঞ্চ</h2>
          </div>
          <Link href="/tools/" className="ws-more">
            আলাদা পাতায় ১১টি টুল <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>

        <div className="wb-card">
          <div className="wb-tabs" role="tablist" aria-label="বাংলা কাজের বিভাগ">
            {TABS.map((entry) => {
              const Icon = entry.icon;
              const active = tab === entry.id;
              return (
                <button
                  key={entry.id}
                  id={`wb-tab-${entry.id}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`wb-panel-${entry.id}`}
                  className={`wb-tab${active ? " is-active" : ""}`}
                  onClick={() => setTab(entry.id)}
                >
                  <Icon size={17} aria-hidden="true" />
                  <span>
                    <b>{entry.label}</b>
                    <small>{entry.hint}</small>
                  </span>
                </button>
              );
            })}
          </div>

          <div
            id="wb-panel-typing"
            role="tabpanel"
            aria-labelledby="wb-tab-typing"
            hidden={tab !== "typing"}
            className="wb-panel"
          >
            <div className="wb-split">
              <div className="stack">
                <div className="wb-row-head">
                  <label htmlFor="home-roman-typing" style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
                    <Type size={16} aria-hidden="true" /> রোমানে লিখুন — সাথে সাথে বাংলায় রূপান্তর
                  </label>
                  <select
                    aria-label="লেখার নিয়ম"
                    className="select wb-compact-select"
                    value={scheme}
                    onChange={(event) => setScheme(event.target.value === "itrans" ? "itrans" : "avro")}
                  >
                    <option value="avro">Avro ফোনেটিক (ami bangla likhi)</option>
                    <option value="itrans">ITRANS (rAma, saMskRRita)</option>
                  </select>
                </div>

                <textarea
                  id="home-roman-typing"
                  className="textarea"
                  rows={4}
                  value={roman}
                  onChange={(event) => setRoman(event.target.value)}
                  placeholder="ami bangla likhi — এখানে ইংরেজি অক্ষরে লিখুন"
                />

                <div className="wb-presets" aria-label="নমুনা বাক্য বেছে নিন">
                  <span className="tools__hint" style={{ margin: 0 }}>নমুনা:</span>
                  {ROMAN_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className={`wb-preset-btn${roman === preset.value ? " is-active" : ""}`}
                      onClick={() => setRoman(preset.value)}
                    >
                      {preset.label}
                    </button>
                  ))}
                  <label className="wb-size-ctrl" htmlFor="home-font-size">
                    <span>আকার {fontSize}px</span>
                    <input
                      id="home-font-size"
                      type="range"
                      min={17}
                      max={34}
                      value={fontSize}
                      onChange={(event) => setFontSize(Number(event.target.value))}
                    />
                  </label>
                </div>

                <div className="wb-output-box">
                  <div className="wb-row-head">
                    <span className="tools__hint" style={{ margin: 0 }}>
                      নির্বাচিত ফন্ট: <strong>{fontSpec.name}</strong> ({fontSpec.label})
                    </span>
                    <button type="button" className="btn btn--quiet btn--small" onClick={copyTyping} disabled={!bengali}>
                      {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                      {copied ? "কপি হয়েছে" : "বাংলা কপি"}
                    </button>
                  </div>
                  <output
                    aria-live="polite"
                    className="wb-output-text"
                    style={{ fontFamily: fontSpec.cssFamily, fontSize: `${fontSize}px` }}
                  >
                    {bengali || "…"}
                  </output>
                </div>
              </div>

              <div className="stack">
                <FontPicker id="home-font-picker" value={font} onChange={setFont} showSample={false} />
                <div className="wb-font-note">
                  <span>
                    <Sparkles size={15} aria-hidden="true" /> এখানে বা স্টুডিওতে বাছা প্রতিটি ফন্টই SIL OFL ওপেন-সোর্স — রপ্তানি করা{" "}
                    <code>.docx</code> ফাইলেও সরাসরি এম্বেড থাকে।
                  </span>
                  <button
                    type="button"
                    className="btn btn--quiet btn--small"
                    onClick={() => setShowAllFonts((current) => !current)}
                  >
                    {showAllFonts ? "ফন্ট গ্যালারি লুকান" : "সব ৮টি ফন্ট পাশাপাশি দেখুন"}
                  </button>
                </div>

                {showAllFonts && (
                  <div className="wb-font-grid" aria-label="সব বাংলা ফন্টের সরাসরি তুলনা">
                    {BENGALI_FONTS.map((item) => {
                      const selected = item.id === font;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`wb-font-tile${selected ? " is-selected" : ""}`}
                          onClick={() => setFont(item.id)}
                          aria-pressed={selected}
                        >
                          <div className="wb-font-tile__head">
                            <strong>{item.label}</strong>
                            <span>{item.name}</span>
                          </div>
                          <p className="wb-font-tile__preview" style={{ fontFamily: item.cssFamily }}>
                            {(bengali || "আমার সোনার বাংলা, আমি তোমায় ভালোবাসি।").slice(0, 72)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div
            id="wb-panel-proofing"
            role="tabpanel"
            aria-labelledby="wb-tab-proofing"
            hidden={tab !== "proofing"}
            className="wb-panel"
          >
            <div className="wb-proof-wrap">
              <div className="wb-subhead">
                <div>
                  <h3>বাংলা বানান যাচাই, ভয়েস পড়া, ডিকটেশন ও অনুবাদ</h3>
                  <p>
                    নিচের বাক্সে আপনার নিজের বাংলা লেখা পেস্ট করুন — সাথে সাথে বানান পরীক্ষা, ব্রাউজারে শোনা বা বলা এবং বাংলা ↔ ইংরেজি অনুবাদ করতে পারবেন।
                  </p>
                </div>
                <span className="pill pill--ready">
                  <Languages size={13} aria-hidden="true" /> ব্রাউজারে চলে
                </span>
              </div>
              <TextTools text={SAMPLE_PROOF_TEXT} filename="lekho-workbench.txt" />
            </div>
          </div>

          <div
            id="wb-panel-bijoy"
            role="tabpanel"
            aria-labelledby="wb-tab-bijoy"
            hidden={tab !== "bijoy"}
            className="wb-panel"
          >
            <div className="wb-split">
              <div className="stack">
                <div className="wb-subhead">
                  <div>
                    <h3>পুরনো Bijoy / SutonnyMJ লেখা → ইউনিকোড বাংলা</h3>
                    <p>মিশ্র ইংরেজি ও ANSI লেখা পেস্ট করলে লাইন ধরে লিপি চিনে শুধু Bijoy অংশটুকু ঠিক করে দেয়।</p>
                  </div>
                </div>
                <ScriptCheck />
              </div>
              <aside className="wb-aside-card">
                <FileText size={20} style={{ color: "var(--accent)" }} aria-hidden="true" />
                <h3>পুরো Bijoy Word (.docx) ফাইল আছে?</h3>
                <p>
                  পুরনো SutonnyMJ বা Bijoy-এ তৈরি সম্পূর্ণ <code>.docx</code> নথি একবারে আপলোড করলে টেবিল ও ফরম্যাটিং অটুট রেখে ইউনিকোডে রূপান্তর করা যাবে।
                </p>
                <Link href="/tools/docx/" className="btn btn--primary btn--small">
                  .docx ইউনিকোড কনভার্টার খুলুন <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </aside>
            </div>
          </div>

          <div
            id="wb-panel-analysis"
            role="tabpanel"
            aria-labelledby="wb-tab-analysis"
            hidden={tab !== "analysis"}
            className="wb-panel"
          >
            <div className="wb-analysis-grid">
              <div className="stack">
                <h3 className="wb-col-title">বাংলা ও ইংরেজি সংখ্যা রূপান্তর</h3>
                <NumeralsTool />
              </div>
              <div className="stack">
                <h3 className="wb-col-title">বাংলা → রোমান লিপ্যন্তর</h3>
                <RomanizerTool />
              </div>
              <div className="stack">
                <h3 className="wb-col-title">বাংলা শব্দমূল (Stemmer)</h3>
                <StemmerTool />
              </div>
              <div className="stack">
                <h3 className="wb-col-title">স্টপওয়ার্ড (Stopwords) যাচাই</h3>
                <StopwordTool />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
