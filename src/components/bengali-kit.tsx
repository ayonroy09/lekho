"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Keyboard, ListFilter, Sigma, Type } from "lucide-react";
import { getBengaliFont, type BengaliFontId } from "@/lib/conversion/fonts";
import { FontPicker } from "./font-picker";
import {
  stem,
  stopwordCounts,
  toAsciiDigits,
  toBanglaDigits,
  toBanglish,
  transliterate,
  transliterateItrans,
} from "@/lib/bangla-kit";

const panel: React.CSSProperties = {
  border: "1px solid var(--line)",
  borderRadius: "var(--r-lg)",
  background: "var(--surface)",
  padding: 20,
  display: "grid",
  gap: 12,
  boxShadow: "var(--shadow-1)",
};

export function TypingTool() {
  const [roman, setRoman] = useState("ami bangla likhi");
  const [scheme, setScheme] = useState<"avro" | "itrans">("avro");
  const [font, setFont] = useState<BengaliFontId>("kalpurush");
  const [copied, setCopied] = useState(false);
  const bengali = scheme === "avro" ? transliterate(roman) : transliterateItrans(roman);
  const fontSpec = getBengaliFont(font);
  return (
    <div style={panel}>
      <label htmlFor="roman-typing" style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 600 }}>
        <Keyboard size={16} /> রোমানে লিখুন
      </label>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <select
          aria-label="লেখার নিয়ম"
          className="select"
          style={{ flex: "1 1 220px" }}
          value={scheme}
          onChange={(event) => setScheme(event.target.value === "itrans" ? "itrans" : "avro")}
        >
          <option value="avro">Avro ধাঁচ (ami, kemon acho)</option>
          <option value="itrans">ITRANS (rAma, saMskRRita)</option>
        </select>
        <FontPicker id="typing-font" value={font} onChange={setFont} compact showSample={false} />
      </div>
      <textarea
        id="roman-typing"
        className="textarea"
        rows={4}
        value={roman}
        onChange={(event) => setRoman(event.target.value)}
        placeholder={scheme === "avro" ? "ami kemon acho — bangla hobe" : "rAma saMskRRita — bangla hobe"}
      />
      <p className="tools__hint" style={{ margin: 0 }}>
        বাংলায় ({fontSpec.name})
      </p>
      <output className="bangla-book" aria-live="polite" style={{ fontFamily: fontSpec.cssFamily, fontSize: "1.4rem", lineHeight: 1.75 }}>
        {bengali || "…"}
      </output>
      <button
        type="button"
        className="btn btn--quiet btn--small"
        onClick={() => {
          navigator.clipboard?.writeText(bengali);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }}
      >
        {copied ? <Check size={15} /> : <Copy size={15} />}
        {copied ? "কপি হয়েছে" : "কপি করুন"}
      </button>
    </div>
  );
}

export function RomanizerTool() {
  const [bengali, setBengali] = useState("আমি বাংলা লিখি");
  const [copied, setCopied] = useState(false);
  const roman = toBanglish(bengali);
  return (
    <div style={panel}>
      <label htmlFor="bengali-roman" style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 600 }}>
        <Type size={16} /> বাংলা লিখুন
      </label>
      <textarea
        id="bengali-roman"
        className="textarea"
        rows={4}
        value={bengali}
        onChange={(event) => setBengali(event.target.value)}
      />
      <p className="tools__hint" style={{ margin: 0 }}>
        রোমানে
      </p>
      <output aria-live="polite" style={{ fontSize: "1.3rem", lineHeight: 1.7 }}>
        {roman || "…"}
      </output>
      <button
        type="button"
        className="btn btn--quiet btn--small"
        onClick={() => {
          navigator.clipboard?.writeText(roman);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }}
      >
        {copied ? <Check size={15} /> : <Copy size={15} />}
        {copied ? "কপি হয়েছে" : "কপি করুন"}
      </button>
    </div>
  );
}

export function StemmerTool() {
  const [words, setWords] = useState("বাংলাদেশের মানুষেরা বইগুলোকে পড়ছে");
  const stems = useMemo(
    () => words.split(/[\s,;।!?]+/).filter(Boolean).map((word) => ({ word, root: stem(word) })),
    [words],
  );
  return (
    <div style={panel}>
      <label htmlFor="stem-words" style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 600 }}>
        <ListFilter size={16} /> শব্দ লিখুন
      </label>
      <textarea id="stem-words" className="textarea" rows={4} value={words} onChange={(event) => setWords(event.target.value)} />
      <ul style={{ margin: 0, paddingInlineStart: 18, color: "var(--muted)" }}>
        {stems.map((item, index) => (
          <li key={`${item.word}-${index}`}>
            {item.word} → <strong style={{ color: "var(--ink)" }}>{item.root}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function NumeralsTool() {
  const [numbers, setNumbers] = useState("২০২৬ সালে ১২টি বই, 7 September 2026");
  const bangla = toBanglaDigits(numbers);
  const ascii = toAsciiDigits(numbers);
  return (
    <div style={panel}>
      <label htmlFor="numeral-text" style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 600 }}>
        <Type size={16} /> সংখ্যা মেশানো লেখা
      </label>
      <textarea id="numeral-text" className="textarea" rows={4} value={numbers} onChange={(event) => setNumbers(event.target.value)} />
      <p style={{ margin: 0 }}>
        <span style={{ color: "var(--muted)" }}>বাংলা সংখ্যা:</span> {bangla}
      </p>
      <p style={{ margin: 0 }}>
        <span style={{ color: "var(--muted)" }}>ইংরেজি সংখ্যা:</span> {ascii}
      </p>
      <div className="docx-tool__actions">
        <button type="button" className="btn btn--quiet btn--small" onClick={() => navigator.clipboard?.writeText(bangla)}>
          <Copy size={14} /> বাংলা কপি
        </button>
        <button type="button" className="btn btn--quiet btn--small" onClick={() => navigator.clipboard?.writeText(ascii)}>
          <Copy size={14} /> ইংরেজি কপি
        </button>
      </div>
    </div>
  );
}

export function StopwordTool() {
  const [passage, setPassage] = useState("আমি এবং তুমি এই বইটি পড়ি, কিন্তু তারা এখনো আসেনি।");
  const stops = useMemo(() => stopwordCounts(passage), [passage]);
  return (
    <div style={panel}>
      <label htmlFor="stopword-passage" style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 600 }}>
        <Sigma size={16} /> অনুচ্ছেদ
      </label>
      <textarea
        id="stopword-passage"
        className="textarea"
        rows={5}
        value={passage}
        onChange={(event) => setPassage(event.target.value)}
      />
      <p style={{ margin: 0, color: "var(--muted)" }}>
        {stops.length
          ? stops.map((item) => `${item.word} (${item.count})`).join(" · ")
          : "কোনো পরিচিত স্টপওয়ার্ড পাওয়া যায়নি।"}
      </p>
    </div>
  );
}
