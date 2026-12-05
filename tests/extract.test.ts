import { describe, expect, it } from "vitest";
import { joinSpans, pageIsLegacy, toSpans, type TextLine } from "@/lib/conversion/extract";
import { analyzeText, normalizeUnicodeText } from "@/lib/conversion/text";
import { findGapBands, holeLines, LIST_ENTRY, maskLeaders, mergeLines, needsLowerBand, preferMaskedLines, replaceEmailInLine } from "@/lib/conversion/ocr";

const line = (text: string, y: number, size = 11): TextLine => ({
  spans: [{ text, x: 50, width: 200, y, size, bold: false }],
  cells: [{ text, x0: 50, x1: 250 }],
  text,
  x0: 50,
  x1: 250,
  y,
  size,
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

describe("masked leader merge", () => {
  const entry = (text: string, y: number): TextLine => line(text, y);

  it("prints one copy of an entry that two first-pass fragments sit beside", () => {
    const merged = preferMaskedLines(
      [entry("২৪. নার্সিং ইনচার্জ, নার্সিং ইনস্টিটিউট/", 30), entry(". কো-অর্ডিনেটর, --", 21.5)],
      [entry("২৪. নার্সিং ইনচার্জ, নার্সিং ইনস্টিটিউট/ নার্সিং কলেজ", 34)],
    );
    expect(merged.filter((item) => item.text.startsWith("২৪."))).toHaveLength(1);
  });

  it("never pastes the number of the entry beside it onto a leader fragment", () => {
    const fragment = { ...entry("ys Pee roy", 228), x0: 65, x1: 73 };
    const merged = preferMaskedLines(
      [entry("৯. চীফ একাউন্টস অফিসার, স্বাস্থ্য মন্ত্রণালয়, ঢাকা;", 225), fragment],
      [entry("৯. চীফ একাউন্টস অফিসার, স্বাস্থ্য মন্ত্রণালয়, ঢাকা;", 225)],
    );
    expect(merged.map((item) => item.text)).toEqual(["৯. চীফ একাউন্টস অফিসার, স্বাস্থ্য মন্ত্রণালয়, ঢাকা;"]);
  });

  it("prints a numbered entry once when the first pass read it twice", () => {
    const merged = preferMaskedLines(
      [
        entry("২৪. নার্সিং Brats ইনচার্জ, নার্সিং ইনস্টিটিউট/ নার্সিং ও মিডওয়াইফারি কলেজ", 30),
        entry("২৪. নার্সিং ইনস্ট্রাক্টর ইনচার্জ, নার্সিং ইনস্টিটিউট/ নার্সিং ও মিডওয়াইফারি কলেজ,", 34),
      ],
      [entry("৭. প্রতিমন্ত্রী মহোদয়ের একান্ত সচিব, স্বাস্থ্য মন্ত্রণালয়, ঢাকা;", 700)],
    );
    const entries = merged.filter((item) => item.text.startsWith("২৪."));
    expect(entries).toHaveLength(1);
    expect(entries[0].text).toContain("ইনস্ট্রাক্টর");
  });

  it("puts back a numbered entry that no first-pass line sits on", () => {
    const merged = preferMaskedLines(
      [entry("১৩. সহকারী পরিচালক, জেলা সদর হাসপাতাল, ঢাকা;", 100), entry("১৫. মেডিকেল অফিসার, ঢাকা;", 61)],
      [entry("১৪. উপজেলা স্বাস্থ্য ও পরিবার পরিকল্পনা কর্মকর্তা", 81)],
    );
    expect(merged.map((item) => item.text.slice(0, 3))).toEqual(["১৩.", "১৪.", "১৫."]);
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

  it("keeps spaces between multi-code-unit Unicode Bengali words when PDF reports real width", () => {
    const spans = [span("প্রতিষ্ঠান", 100, 38, 12), span("থেকে", 142, 22, 12)];
    expect(joinSpans(spans)).toBe("প্রতিষ্ঠান থেকে");
  });

  it("keeps oblique/italic PDF spans and does not treat Unicode pages with © or ° as Bijoy", () => {
    const spans = toSpans(
      [
        { str: "আজ তাপমাত্রা ৩৭° সেলসিয়াস © ২০২৬", transform: [12, 0, 2.5, 12, 60, 700], width: 180, height: 12, fontName: "F1" },
      ],
      { F1: { fontFamily: "Kalpurush" } },
    );
    expect(spans).toHaveLength(1);
    expect(spans[0].italic).toBe(true);
    expect(pageIsLegacy(spans, "auto")).toBe(false);
  });

  it("keeps mobile numbers and English acronyms intact in normalizeUnicodeText", () => {
    expect(normalizeUnicodeText("রফিকুল ইসলাম সভাপতি ০১৭১১-২২৩৩৪৪")).toBe("রফিকুল ইসলাম সভাপতি ০১৭১১-২২৩৩৪৪");
    expect(normalizeUnicodeText("আবেদনটি পাঠাতে হবে PDF")).toBe("আবেদনটি পাঠাতে হবে PDF");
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

describe("gap holes in a numbered list", () => {
  const band = (above: TextLine, below: TextLine) => ({
    top: 200,
    height: 13,
    above,
    below,
  });

  it("puts a re-read entry into the number the list is missing", () => {
    const above = line("১০. নিরীক্ষা ও হিসাবরক্ষণ কর্মকর্তা, বিভাগীয় হিসাব নিয়ন্ত্রকের কার্যালয়", 634);
    const below = line("১২. তত্ত্বাবধায়ক, জেনারেল হাসপাতাল/জেলা সদর হাসপাতাল", 609);
    // The crop read the entry but its printed number came back as ১৬.
    const read = [line("১৬. সিভিল সার্জন, সিভিল সার্জন অফিস, ঢাকা", 622)];
    expect(holeLines(band(above, below), read).map((entry) => entry.text)).toEqual([
      "১১. সিভিল সার্জন, সিভিল সার্জন অফিস, ঢাকা",
    ]);
  });

  it("fills two missing entries from the top of the hole downwards", () => {
    const above = line("২১, অধ্যক্ষ, নার্সিং কলেজ/ নার্সিং ইনস্টিটিউট", 494);
    const below = line("২৪. নার্সিং ইনস্ট্রাক্টর ইনচার্জ, নার্সিং ইনস্টিটিউট", 455);
    const read = [
      line("২২. সেবা তত্ত্বাবধায়ক/উপসেবা তত্ত্বাবধায়ক,", 481),
      line("২৩. জেলা পাবলিক হেলথ নার্স, সিভিল সার্জন অফিস,", 468),
    ];
    expect(holeLines(band(above, below), read).map((entry) => entry.text)).toEqual([
      "২২. সেবা তত্ত্বাবধায়ক/উপসেবা তত্ত্বাবধায়ক,",
      "২৩. জেলা পাবলিক হেলথ নার্স, সিভিল সার্জন অফিস,",
    ]);
  });

  it("ignores the ends of the neighbouring entries a padded crop also sees", () => {
    const above = line("১০. নিরীক্ষা ও হিসাবরক্ষণ কর্মকর্তা, বিভাগীয় হিসাব নিয়ন্ত্রকের কার্যালয়", 634);
    const below = line("১২. তত্ত্বাবধায়ক, জেনারেল হাসপাতাল/জেলা সদর হাসপাতাল", 609);
    const read = [
      line("বিভাগ, ----------------------------------------", 634),
      line("তত্ত্বাবধায়ক, জেনারেল হাসপাতাল/জেলা সদর হাসপাতাল", 610),
    ];
    expect(holeLines(band(above, below), read)).toEqual([]);
  });

  it("places a line whose printed number names a missing slot, and nothing else", () => {
    const above = line("২১. অধ্যক্ষ, নার্সিং কলেজ", 494);
    const below = line("২৪. নার্সিং ইনস্ট্রাক্টর ইনচার্জ, নার্সিং ইনস্টিটিউট", 455);
    const numbered = [line("২২. সেবা তত্ত্বাবধায়ক/উপসেবা তত্ত্বাবধায়ক,", 468)];
    expect(holeLines(band(above, below), numbered).map((entry) => entry.text)).toEqual([
      "২২. সেবা তত্ত্বাবধায়ক/উপসেবা তত্ত্বাবধায়ক,",
    ]);
    // Without a number the only line could be entry ২২ or ২৩, so it is not placed at all.
    const unnumbered = [line("সেবা তত্ত্বাবধায়ক/উপসেবা তত্ত্বাবধায়ক,", 468)];
    expect(holeLines(band(above, below), unnumbered)).toEqual([]);
  });

  it("gives a recovered entry the list's size, not the crop's double-height box", () => {
    const above = line("২৪. নার্সিং ইনস্ট্রাক্টর ইনচার্জ, নার্সিং ইনস্টিটিউট", 455);
    const below = line("২৭. প্রশাসনিক কর্মকর্তা (সকল)/হিসাব রক্ষণ কর্মকর্তা, ঢাকা;", 415);
    // A crop drawn at four times the page reports the entry at twice the body size.
    const read = [line("২৫. কো-অর্ডিনেটর,", 442, 13.1)];
    const [recovered] = holeLines(band(above, below), read);
    expect(recovered.size).toBe(above.size);
  });

  it("never shrinks a returned masked canvas to 0x0 when leader dot runs are found", () => {
    const width = 120;
    const height = 40;
    const pixels = new Uint8ClampedArray(width * height * 4).fill(255);
    const drawDark = (x: number, y: number, w: number, h: number) => {
      for (let yy = y; yy < y + h && yy < height; yy += 1) {
        for (let xx = x; xx < x + w && xx < width; xx += 1) {
          const idx = (yy * width + xx) * 4;
          pixels[idx] = 0;
          pixels[idx + 1] = 0;
          pixels[idx + 2] = 0;
        }
      }
    };
    // Text strokes (>3 px tall) followed by a 44 px leader made of 2 px dots.
    for (let x = 10; x < 24; x += 2) drawDark(x, 12, 1, 10);
    for (let x = 28; x < 72; x += 4) drawDark(x, 20, 2, 2);

    const imageData = { data: pixels, width, height };
    const createdCanvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        drawImage: () => {},
        getImageData: () => imageData,
        putImageData: () => {},
      }),
    };
    const origDocument = globalThis.document;
    globalThis.document = {
      createElement: () => createdCanvas,
    } as unknown as Document;
    try {
      const sourceCanvas = { width, height } as unknown as HTMLCanvasElement;
      const sampleLine: TextLine = {
        spans: [{ text: "নমুনা", x: 5, width: 35, y: 10, size: 10, bold: false }],
        cells: [{ text: "নমুনা", x0: 5, x1: 40 }],
        text: "নমুনা",
        x0: 5,
        x1: 40,
        y: 10,
        size: 10,
        bold: false,
        align: "left",
      };
      const masked = maskLeaders(sourceCanvas, [sampleLine]);
      expect(masked).not.toBeNull();
      expect(masked?.width).toBe(width);
      expect(masked?.height).toBe(height);
    } finally {
      globalThis.document = origDocument;
    }
  });
});
