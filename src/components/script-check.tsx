"use client";

import { useMemo, useState } from "react";
import { convertBijoy } from "@/lib/conversion/bijoy";
import { classifyScript } from "@/lib/conversion/classify";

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
            converted: verdict.script === "bijoy" ? convertBijoy(line) : line,
          };
        }),
    [text],
  );
  const converted = useMemo(
    () =>
      text
        .split("\n")
        .map((line) => (line.trim() && classifyScript(line).script === "bijoy" ? convertBijoy(line) : line))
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
              borderRadius: 12,
              padding: "10px 12px",
              background: "var(--paper)",
            }}
          >
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "baseline" }}>
              <span style={{ fontSize: ".8rem", color: "var(--muted)" }}>{LABELS[item.verdict.script]}</span>
              <code style={{ fontSize: ".85rem" }}>{item.line}</code>
            </div>
            {item.verdict.script === "bijoy" && (
              <p style={{ margin: "6px 0 0", fontSize: "1.05rem" }}>{item.converted}</p>
            )}
          </div>
        ))}
      </div>
      <div>
        <p className="tools__hint" style={{ marginBottom: 6 }}>
          Bijoy অংশটুকু বদলালে পুরো লেখা এমন দেখাবে:
        </p>
        <textarea className="textarea" rows={5} readOnly value={converted} />
      </div>
    </div>
  );
}
