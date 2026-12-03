"use client";

import { useMemo, useState } from "react";
import { Keyboard, ListFilter, Sigma, Type } from "lucide-react";
import {
  stem,
  stopwordCounts,
  toAsciiDigits,
  toBanglaDigits,
  transliterate,
} from "@/lib/bangla-kit";

const panel: React.CSSProperties = {
  border: "1px solid var(--line)",
  borderRadius: 14,
  background: "var(--paper)",
  padding: 16,
  display: "grid",
  gap: 10,
};

export function BengaliKit() {
  const [roman, setRoman] = useState("ami bangla likhi");
  const [words, setWords] = useState("বাংলাদেশের মানুষেরা বইগুলোকে পড়ছে");
  const [passage, setPassage] = useState("আমি এবং তুমি এই বইটি পড়ি, কিন্তু তারা এখনো আসেনি।");
  const [numbers, setNumbers] = useState("২০২৬ সালে ১২টি বই");

  const stems = useMemo(
    () => words.split(/[\s,;।!?]+/).filter(Boolean).map((word) => ({ word, root: stem(word) })),
    [words],
  );
  const stops = useMemo(() => stopwordCounts(passage), [passage]);

  return (
    <section aria-labelledby="bangla-kit" style={{ marginTop: 32 }}>
      <h2 id="bangla-kit" style={{ fontSize: "1.25rem", marginBottom: 6 }}>
        বাংলা লেখার টুল
      </h2>
      <p style={{ color: "var(--muted)", marginBottom: 14 }}>
        Avro-ধাঁচের ফোনেটিক টাইপিং, শব্দমূল, স্টপওয়ার্ড আর বাংলা সংখ্যা — সব ব্রাউজারেই।
      </p>

      <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
        <div style={panel}>
          <h3 style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "1rem" }}>
            <Keyboard size={16} /> ফোনেটিক টাইপিং
          </h3>
          <input
            className="textarea"
            aria-label="রোমান লেখা"
            value={roman}
            onChange={(event) => setRoman(event.target.value)}
          />
          <output aria-live="polite" style={{ fontSize: "1.15rem" }}>
            {transliterate(roman) || "…"}
          </output>
        </div>

        <div style={panel}>
          <h3 style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "1rem" }}>
            <ListFilter size={16} /> শব্দমূল
          </h3>
          <input
            className="textarea"
            aria-label="বাংলা শব্দ"
            value={words}
            onChange={(event) => setWords(event.target.value)}
          />
          <ul style={{ margin: 0, paddingInlineStart: 18, color: "var(--muted)" }}>
            {stems.map((item, index) => (
              <li key={`${item.word}-${index}`}>
                {item.word} → <strong style={{ color: "var(--ink)" }}>{item.root}</strong>
              </li>
            ))}
          </ul>
        </div>

        <div style={panel}>
          <h3 style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "1rem" }}>
            <Type size={16} /> সংখ্যা
          </h3>
          <input
            className="textarea"
            aria-label="সংখ্যা লেখা"
            value={numbers}
            onChange={(event) => setNumbers(event.target.value)}
          />
          <p style={{ margin: 0 }}>বাংলা: {toBanglaDigits(numbers)}</p>
          <p style={{ margin: 0 }}>ইংরেজি: {toAsciiDigits(numbers)}</p>
        </div>

        <div style={panel}>
          <h3 style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "1rem" }}>
            <Sigma size={16} /> স্টপওয়ার্ড
          </h3>
          <textarea
            className="textarea"
            rows={3}
            aria-label="অনুচ্ছেদ"
            value={passage}
            onChange={(event) => setPassage(event.target.value)}
          />
          <p style={{ margin: 0, color: "var(--muted)" }}>
            {stops.length
              ? stops.map((item) => `${item.word} (${item.count})`).join(" · ")
              : "কোনো স্টপওয়ার্ড পাওয়া যায়নি।"}
          </p>
        </div>
      </div>
    </section>
  );
}
