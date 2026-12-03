"use client";

import { useMemo, useState } from "react";
import { Keyboard, ListFilter, Sigma, Type } from "lucide-react";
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
  borderRadius: 14,
  background: "var(--paper)",
  padding: 16,
  display: "grid",
  gap: 10,
};

export function TypingTool() {
  const [roman, setRoman] = useState("ami bangla likhi");
  const [scheme, setScheme] = useState<"avro" | "itrans">("avro");
  const bengali = scheme === "avro" ? transliterate(roman) : transliterateItrans(roman);
  return (
    <div style={panel}>
      <label htmlFor="roman-typing" style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 600 }}>
        <Keyboard size={16} /> রোমানে লিখুন
      </label>
      <select
        aria-label="লেখার নিয়ম"
        className="input"
        value={scheme}
        onChange={(event) => setScheme(event.target.value === "itrans" ? "itrans" : "avro")}
      >
        <option value="avro">Avro ধাঁচ (ami, kemon acho)</option>
        <option value="itrans">ITRANS (rAma, saMskRRita)</option>
      </select>
      <textarea
        id="roman-typing"
        className="textarea"
        rows={4}
        value={roman}
        onChange={(event) => setRoman(event.target.value)}
        placeholder={scheme === "avro" ? "ami kemon acho — bangla hobe" : "rAma saMskRRita — bangla hobe"}
      />
      <p className="tools__hint" style={{ margin: 0 }}>
        বাংলায়
      </p>
      <output aria-live="polite" style={{ fontSize: "1.3rem", lineHeight: 1.7 }}>
        {bengali || "…"}
      </output>
      <button type="button" className="btn btn--quiet btn--small" onClick={() => navigator.clipboard?.writeText(bengali)}>
        কপি করুন
      </button>
    </div>
  );
}

export function RomanizerTool() {
  const [bengali, setBengali] = useState("আমি বাংলা লিখি");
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
        {toBanglish(bengali) || "…"}
      </output>
      <button type="button" className="btn btn--quiet btn--small" onClick={() => navigator.clipboard?.writeText(toBanglish(bengali))}>
        কপি করুন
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
  return (
    <div style={panel}>
      <label htmlFor="numeral-text" style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 600 }}>
        <Type size={16} /> সংখ্যা মেশানো লেখা
      </label>
      <textarea id="numeral-text" className="textarea" rows={4} value={numbers} onChange={(event) => setNumbers(event.target.value)} />
      <p style={{ margin: 0 }}>
        <span style={{ color: "var(--muted)" }}>বাংলা সংখ্যা:</span> {toBanglaDigits(numbers)}
      </p>
      <p style={{ margin: 0 }}>
        <span style={{ color: "var(--muted)" }}>ইংরেজি সংখ্যা:</span> {toAsciiDigits(numbers)}
      </p>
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
