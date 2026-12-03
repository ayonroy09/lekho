import { describe, expect, it } from "vitest";
import { joinSpans, type TextLine } from "@/lib/conversion/extract";
import { analyzeText } from "@/lib/conversion/text";
import { findGapBands, LIST_ENTRY, mergeLines, needsLowerBand, replaceEmailInLine } from "@/lib/conversion/ocr";

const line = (text: string, y: number): TextLine => ({
  spans: [{ text, x: 50, width: 200, y, size: 11, bold: false }],
  cells: [{ text, x0: 50, x1: 250 }],
  text,
  x0: 50,
  x1: 250,
  y,
  size: 11,
  bold: false,
  align: "justify",
});

describe("page completeness", () => {
  it("asks for the lower band when a read stops in the upper half", () => {
    expect(needsLowerBand([line("প্রথম লাইন", 700), line("নবম আইটেম", 380)], 842)).toBe(true);
  });

  it("leaves a page that reaches the footer alone", () => {
    expect(needsLowerBand([line("প্রথম লাইন", 700), line("শেষ লাইন", 80)], 842)).toBe(false);
  });

  it("merges the second read without repeating lines and keeps page order", () => {
    const merged = mergeLines([line("৯. চীফ একাউন্টস", 380)], [line("১০. নির্দেশনা", 330), line("৯. চীফ একাউন্টস", 379)]);
    expect(merged.map((item) => item.text)).toEqual(["৯. চীফ একাউন্টস", "১০. নির্দেশনা"]);
  });

  it("adds a list line a second pass found where the text differs slightly", () => {
    const merged = mergeLines(
      [line("১. সচিব, স্বাস্থ্য সেবা বিভাগ", 700), line("২. সচিব, স্বাস্থ্য শিক্ষা বিভাগ", 670)],
      [line("১. সচিব, স্বাস্থ্য সেবা বিভাগ, ঢাকা;", 699), line("ত. বিজ্ঞাপনী পরিচালক (স্বাস্থ্য)", 640)],
    );
    expect(merged.map((item) => item.text)).toEqual([
      "১. সচিব, স্বাস্থ্য সেবা বিভাগ",
      "২. সচিব, স্বাস্থ্য শিক্ষা বিভাগ",
      "ত. বিজ্ঞাপনী পরিচালক (স্বাস্থ্য)",
    ]);
  });

  it("keeps two separate lines that sit close together in different columns", () => {
    const left = { ...line("ঢাকা", 500), x0: 60, x1: 120 };
    const right = { ...line("চট্টগ্রাম", 500), x0: 300, x1: 400 };
    expect(mergeLines([left], [right]).map((item) => item.text)).toEqual(["ঢাকা", "চট্টগ্রাম"]);
  });

  it("finds the hole where a whole list entry was skipped", () => {
    const rows = [700, 687, 632, 619, 606].map((y, index) => line(`আইটেম ${index}`, y));
    const bands = findGapBands(rows, 842);
    expect(bands).toHaveLength(1);
    expect(bands[0].height).toBeGreaterThan(30);
  });

  it("does not invent gaps on evenly spaced lines", () => {
    const rows = [700, 687, 674, 661].map((y, index) => line(`আইটেম ${index}`, y));
    expect(findGapBands(rows, 842)).toEqual([]);
  });

  it("only accepts recovered lines that are numbered list entries", () => {
    expect(LIST_ENTRY.test("১২. সহকারী পরিচালক, নার্সিং কলেজ")).toBe(true);
    expect(LIST_ENTRY.test("গা 0 শী হা eg সা")).toBe(false);
  });

  it("restores the address on a ruined signature-email line", () => {
    expect(replaceEmailInLine("ই-মেইল-17)07)001117.00৬.)0", "info@dgnm.gov.bd")).toBe("ই-মেইল-info@dgnm.gov.bd");
  });
});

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
