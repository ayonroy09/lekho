import { describe, expect, it } from "vitest";
import { joinSpans } from "@/lib/conversion/extract";
import { analyzeText } from "@/lib/conversion/text";

const span = (text: string, x: number, width: number, size = 12) => ({ text, x, width, size, y: 700, bold: false });

describe("joinSpans", () => {
  it("keeps a glyph-by-glyph Bijoy run as one word", () => {
    // "evsjv‡`k" written one glyph per item with kerning gaps and no widths.
    const glyphs = ["e", "v", "s", "j", "v", "‡", "`", "k"];
    const spans = glyphs.map((text, index) => span(text, 100 + index * 5.2, 0));
    expect(joinSpans(spans, true)).toBe("evsjv‡`k");
    expect(analyzeText(joinSpans(spans, true)).text).toBe("বাংলাদেশ");
  });

  it("still splits real word gaps in Unicode text", () => {
    const spans = [span("বাংলা", 100, 34), span("ভাষা", 140, 26)];
    expect(joinSpans(spans)).toBe("বাংলা ভাষা");
  });

  it("falls back to a plausible advance when the PDF reports zero width", () => {
    const spans = [span("সংবাদ", 100, 0), span("প্রতিবেদন", 138, 52)];
    expect(joinSpans(spans)).toBe("সংবাদ প্রতিবেদন");
  });
});

describe("analyzeText", () => {
  it("leaves English prose alone instead of turning it into Bengali", () => {
    const english = "The report was prepared for the ministry and the auditors in this office.";
    const result = analyzeText(english);
    expect(result.source).toBe("unicode");
    expect(result.text).toContain("The report was prepared");
  });

  it("leaves accented European text alone", () => {
    const french = "Rapport général sur la coopération économique et financière";
    expect(analyzeText(french).source).toBe("unicode");
  });

  it("repairs a real Bijoy paragraph", () => {
    const bijoy = "Avwg evsjvq wjL‡Z cvwi|";
    const result = analyzeText(bijoy);
    expect(result.source).toBe("bijoy");
    expect(result.text).toContain("বাংলায়");
  });
});
