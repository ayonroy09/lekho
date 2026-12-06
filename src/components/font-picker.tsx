"use client";

import { BENGALI_FONTS, getBengaliFont, type BengaliFontId } from "@/lib/conversion/fonts";

const SAMPLE = "আমার সোনার বাংলা — কখগঘ যুক্তাক্ষর · ১২৩৪৫";

export function FontPicker({
  id = "font-choice",
  value,
  onChange,
  disabled = false,
  compact = false,
  showSample = true,
}: {
  id?: string;
  value: BengaliFontId;
  onChange: (next: BengaliFontId) => void;
  disabled?: boolean;
  compact?: boolean;
  showSample?: boolean;
}) {
  const spec = getBengaliFont(value);

  if (compact) {
    return (
      <select
        id={id}
        aria-label="বাংলা ফন্ট বাছাই"
        className="select"
        style={{ width: "auto", minWidth: 165, padding: "5px 10px", fontSize: 13 }}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value as BengaliFontId)}
      >
        {BENGALI_FONTS.map((font) => (
          <option key={font.id} value={font.id}>
            {font.label}
          </option>
        ))}
      </select>
    );
  }

  return (
    <div className="source-choice" style={{ gap: 6 }}>
      <label htmlFor={id}>বাংলা ফন্ট (Word ও প্রিভিউ)</label>
      <select
        id={id}
        className="select"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value as BengaliFontId)}
      >
        {BENGALI_FONTS.map((font) => (
          <option key={font.id} value={font.id}>
            {font.label}
          </option>
        ))}
      </select>
      {showSample && (
        <div className="font-sample" aria-live="polite">
          <p className="font-sample__line" style={{ fontFamily: spec.cssFamily }}>
            {SAMPLE}
          </p>
          <span className="font-sample__note">
            {spec.name} · {spec.note} (SIL OFL)
          </span>
        </div>
      )}
    </div>
  );
}
