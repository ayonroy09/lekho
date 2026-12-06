import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { buildDocx } from "@/lib/conversion/docx";
import type { ExtractedPage } from "@/lib/conversion/extract";
import { BENGALI_FONTS, getBengaliFont, loadBengaliFonts } from "@/lib/conversion/fonts";
import { buildBlocks, type Block } from "@/lib/conversion/layout";
import { repairOcrText } from "@/lib/conversion/ocr-repair";

function dummyPage(linesText: string[]): ExtractedPage {
  const lines = linesText.map((text, index) => ({
    spans: [{ text, x: 56, width: 320, y: 760 - index * 18, size: 11, bold: false }],
    cells: [{ text, x0: 56, x1: 376 }],
    text,
    x0: 56,
    x1: 376,
    y: 760 - index * 18,
    size: 11,
    bold: false,
    align: "left" as const,
  }));
  return {
    number: 1,
    width: 595,
    height: 842,
    left: 56,
    right: 539,
    source: "ocr",
    quality: "clean",
    text: linesText.join("\n"),
    chars: linesText.join("\n").length,
    words: linesText.join(" ").split(/\s+/).filter(Boolean).length,
    lines,
  };
}

describe("SIL OFL Bengali font catalog & DOCX embedding", () => {
  it("loads valid TrueType font binaries for all bundled Bengali typefaces", async () => {
    expect(BENGALI_FONTS.length).toBeGreaterThanOrEqual(8);
    for (const font of BENGALI_FONTS) {
      const loaded = await loadBengaliFonts(font.id);
      expect(loaded).not.toBeNull();
      expect(loaded!.regular.byteLength).toBeGreaterThan(50_000);
      expect(loaded!.bold.byteLength).toBeGreaterThan(50_000);
      // Standard sfnt TTF magic bytes: 0x00 0x01 0x00 0x00
      expect(Array.from(loaded!.regular.subarray(0, 4))).toEqual([0, 1, 0, 0]);
    }
    expect(getBengaliFont("non-existent-id").id).toBe("hind-siliguri");
  });

  it("applies and embeds a selected non-default Bengali font into generated .docx", async () => {
    const page = dummyPage(["গণপ্রজাতন্ত্রী বাংলাদেশ সরকার", "নমুনা প্রজ্ঞাপন ও তালিকা"]);
    const blocks: Block[] = [
      { kind: "heading", text: "গণপ্রজাতন্ত্রী বাংলাদেশ সরকার", level: 1, align: "center", size: 15, y: 760 },
      { kind: "paragraph", text: "নমুনা প্রজ্ঞাপন ও তালিকা", align: "left", size: 11, indent: 0, bold: false, list: false, y: 730 },
    ];
    const built = await buildDocx({
      filename: "font-test.pdf",
      pages: [page],
      blocksByPage: [blocks],
      font: "noto-serif-bengali",
    });

    const zip = await JSZip.loadAsync(await built.buffer.arrayBuffer());
    const docXml = await zip.file("word/document.xml")!.async("text");
    const fontTableXml = await zip.file("word/fontTable.xml")?.async("text");
    expect(docXml).toContain("Noto Serif Bengali");
    expect(fontTableXml).toBeTruthy();
    expect(fontTableXml).toContain('w:name="Noto Serif Bengali"');
    expect(fontTableXml).toContain("w:embedRegular");
  });
});

describe("post-OCR repair & layout deduplication regressions", () => {
  it("collapses doubled danda markers even on consecutive lists and fixes clipped list numbers", () => {
    const sample = [
      "১। প্রথম নির্দেশনা স্পষ্ট হতে হবে।",
      "২। দ্বিতীয় নির্দেশনা অনুসরণ করুন।",
      "৩। তৃতীয় নির্দেশনা সংরক্ষণ করুন।",
      "৪। চতুর্থ নির্দেশনা যাচাই করুন।",
      "৫।। বদলী ও পদায়ন সংক্রান্ত তথ্য হালনাগাদ করতে হবে।",
    ].join("\n");
    const repaired = repairOcrText(sample);
    expect(repaired).toContain("৫। বদলী ও পদায়ন");
    expect(repaired).not.toContain("৫।।");

    const page2 = [
      "১. সচিব, স্বাস্থ্য সেবা বিভাগ, ঢাকা;",
      "২. সচিব, স্বাস্থ্য শিক্ষা বিভাগ, ঢাকা;",
      "বিভাগীয় পরিচালক (স্বাস্থ্য), বিভাগ;",
      "৪. পরিচালক, মেডিকেল কলেজ হাসপাতাল;",
      "৫. মন্ত্রী মহোদয়ের একান্ত সচিব, ঢাকা;",
      "৬. উপসচিব, স্বাস্থ্য সেবা বিভাগ, ঢাকা;",
      "৭. প্রতিমন্ত্রী মহোদয়ের একান্ত সচিব, ঢাকা;",
      "৮. পরিচালক (শিক্ষা, অর্থ ও বাজেট), ঢাকা;",
      "৯. চীফ একাউন্টস অফিসার, ঢাকা;",
      "১১।, নিরীক্ষা ও হিসাবরক্ষণ কর্মকর্তা, বিভাগ;",
      "১২. সিভিল সার্জন অফিস;",
    ].join("\n");
    const renumbered = repairOcrText(page2).split("\n");
    expect(renumbered[2]).toMatch(/^৩\.\s+বিভাগীয় পরিচালক/);
    expect(renumbered[9]).toMatch(/^১০[।.]\s+নিরীক্ষা ও হিসাবরক্ষণ/);
    expect(renumbered[10]).toMatch(/^১১\.\s+সিভিল সার্জন/);
  });

  it("deduplicates clipped short headers while keeping URL line directly below", () => {
    const page = dummyPage([
      "নার্সিং ও মিডওয়াইফারি অধিদপ্তর",
      "মহাখালী, ঢাকা-১২১২",
      "মহাখালী, ঢাকা",
      "www.dgnm.gov.bd",
      "তারিখঃ ১৫/১১/২০২৬ খ্রিন্টান্দ",
      "স্মারক নং-৪৫.০৩.০০০০.০০৬, তারিখঃ ১৫/১১/২০২৬ খ্রিষ্টাব্দ",
    ]);
    const built = buildBlocks(page);
    const texts = built.blocks.map((b) => (b.kind === "table" ? "" : b.text));
    expect(texts.filter((t) => t.includes("মহাখালী"))).toEqual(["মহাখালী, ঢাকা-১২১২"]);
    expect(texts).toContain("www.dgnm.gov.bd");
    expect(texts.filter((t) => t.includes("১৫/১১/২০২৬"))).toHaveLength(1);
  });
});
