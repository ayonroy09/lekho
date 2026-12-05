"use client";

import { useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import { classifyScript } from "@/lib/conversion/classify";
import { convertMixedBijoy } from "@/lib/conversion/text";

const SAMPLE = [
  "evsjv‡`k miKvi",
  "Department of Environment",
  "Ministry of Environment, Forest and Climate Change",
  "†k‡l Av‡Q jÿ¨ K‡i †`Lyb",
].join("\n");

const LABELS: Record<string, string> = {
  bijoy: "পুরনো ANSI / Bijoy",
  bengali: "ইউনিকোড বাংলা",
  latin: "ইংরেজি",
  ambiguous: "সন্দেহজনক — হাত দিইনি",
};

export function ScriptCheck() {
  const [text, setText] = useState(SAMPLE);
  const [copied, setCopied] = useState(false);
  const lines = useMemo(
    () =>
      text
        .split("\n")
        .filter((line) => line.trim())
        .map((line) => {
          const verdict = classifyScript(line);
          return {
            line,
            verdict,
            converted: verdict.script === "bijoy" ? convertMixedBijoy(line).text : line,
          };
        }),
    [text],
  );
  const converted = useMemo(
    () =>
      text
        .split("\n")
        .map((line) => (line.trim() && classifyScript(line).script === "bijoy" ? convertMixedBijoy(line).text : line))
        .join("\n"),
    [text],
  );

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <textarea
        className="textarea"
        rows={7}
        aria-label="যাচাই করার লেখা"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div style={{ display: "grid", gap: 10 }}>
        {lines.map((item, index) => (
          <div
            key={`${index}-${item.line}`}
            style={{
              border: "1px solid var(--line)",
              borderRadius: "var(--r-sm)",
              padding: "12px 14px",
              background: "var(--surface)",
            }}
          >
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "baseline" }}>
              <span className={`pill pill--${item.verdict.script === "bijoy" ? "converting" : item.verdict.script === "bengali" ? "ready" : "uploaded"}`}>
                {LABELS[item.verdict.script]}
              </span>
              <code style={{ fontSize: ".85rem" }}>{item.line}</code>
            </div>
            {item.verdict.script === "bijoy" && (
              <p className="bangla-book" style={{ margin: "8px 0 0", fontSize: "1.05rem" }}>
                {item.converted}
              </p>
            )}
          </div>
        ))}
      </div>
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <p className="tools__hint" style={{ margin: 0 }}>
            Bijoy অংশটুকু বদলালে পুরো লেখা এমন দেখাবে:
          </p>
          <button
            type="button"
            className="btn btn--quiet btn--small"
            onClick={() => {
              navigator.clipboard?.writeText(converted);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? "কপি হয়েছে" : "কপি করুন"}
          </button>
        </div>
        <textarea className="textarea" rows={5} readOnly value={converted} />
      </div>
    </div>
  );
}
