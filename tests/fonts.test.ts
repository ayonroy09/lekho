import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { buildDocx } from "@/lib/conversion/docx";
import { extractCopyableHints, type ExtractedPage, type TextLine } from "@/lib/conversion/extract";
import { BENGALI_FONTS, getBengaliFont, loadBengaliFonts } from "@/lib/conversion/fonts";
import { buildBlocks, type Block } from "@/lib/conversion/layout";
import { estimateSkewAngle, mergeCopyableHints, mergeLines } from "@/lib/conversion/ocr";
import { repairOcrText } from "@/lib/conversion/ocr-repair";
import { normalizeUnicodeText, stripLeaders } from "@/lib/conversion/text";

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

  it("strips hyphenated repeated-letter leaders, digit-dash tails, and orphan list smudges while fixing office typos", () => {
    expect(stripLeaders("২৩. কো-অর্ডিনেটর, নার্সিং সুপারভাইজার, e-eeeeeeeeeecceeeceeeeeeeeeeeeeceeeeneeeeeeneeee")).toBe(
      "২৩. কো-অর্ডিনেটর, নার্সিং সুপারভাইজার",
    );
    expect(stripLeaders("২১. জেলা পাবলিক হেলথ নার্স, সিভিল সার্জন অফিস, ১১১১২ ০--০")).toBe(
      "২১. জেলা পাবলিক হেলথ নার্স, সিভিল সার্জন অফিস,",
    );
    expect(stripLeaders("২৬. অফিস কপি। রি")).toBe("২৬. অফিস কপি।");
    expect(stripLeaders("মহাখালী, ঢাকা-১২১২")).toBe("মহাখালী, ঢাকা-১২১২");

    const repaired = repairOcrText("১৭. উপপরিচালক (পিএমআইএসা), নার্সিং ও মিডওয়াইফারি অধিপ্টর, ঢাকা (পতটি);");
    expect(repaired).toContain("(পিএমআইএস)");
    expect(repaired).toContain("অধিদপ্তর");
    expect(repaired).toContain("(পত্রটি)");
    expect(repairOcrText("চু)93-এর সঙ্গে")).toBe("PDS-এর সঙ্গে");
    expect(repairOcrText("নিরীক্ষা ও হিসাবরক্ষণ কর্মকর্তা, বিভাগীয় হিসাব নিয়ন্ত্রকের কার্যালয়")).toContain("নিয়ন্ত্রকের");
    expect(repairOcrText("নার্সিং মিডওয়াইফারি অধিদপ্তর")).toBe("নার্সিং ও মিডওয়াইফারি অধিদপ্তর");
    expect(stripLeaders("১১. সিভিল সার্জন, ---১--০এ৩এ তত তত তততপতপতপ teen eee ne তততএ তত")).toBe("১১. সিভিল সার্জন");
    expect(stripLeaders("অফিস কপি। De ১")).toBe("অফিস কপি।");
    expect(repairOcrText("৯. চীফ একাউন্টস\nso, নিরীক্ষা ও হিসাবরক্ষণ কর্মকর্তা, বিভাগীয় হিসাব নিয়ন্তকের কার্যালয়, ১ ২ বিভাগ\nসিভিল সার্জন\n১২. তত্ত্বাবধায়ক")).toBe(
      "৯. চীফ একাউন্টস\n১০. নিরীক্ষা ও হিসাবরক্ষণ কর্মকর্তা, বিভাগীয় হিসাব নিয়ন্ত্রকের কার্যালয়, ১ ২ বিভাগ\n১১. সিভিল সার্জন\n১২. তত্ত্বাবধায়ক",
    );
    expect(stripLeaders("নিরীক্ষা ও হিসাবরক্ষণ কর্মকর্তা, বিভাগীয় হিসাব নিয়ন্ত্রকের কার্যালয়, ১ ২ বিভাগ")).toBe(
      "নিরীক্ষা ও হিসাবরক্ষণ কর্মকর্তা, বিভাগীয় হিসাব নিয়ন্ত্রকের কার্যালয়, বিভাগ",
    );
    expect(repairOcrText("৪৫.০৩,.০০০০.০০৬.৯৯.০০২.২৬-৮৮")).toBe("৪৫.০৩.০০০০.০০৬.৯৯.০০২.২৬-৮৮");
    expect(normalizeUnicodeText("\u0995\u09C7\u09BE\u09A5\u09BE\u09DF")).toBe("কোথায়");
  });

  it("extracts multi-word copyable English phrases from hybrid PDF spans", () => {
    const line: TextLine = {
      spans: [
        { text: "Personal", x: 100, width: 42, y: 665, size: 11, bold: false },
        { text: "Data", x: 146, width: 24, y: 665, size: 11, bold: false },
        { text: "Sheet", x: 174, width: 28, y: 665, size: 11, bold: false },
        { text: "(PDS)", x: 205, width: 25, y: 665, size: 11, bold: false },
        { text: "system", x: 250, width: 32, y: 665, size: 11, bold: false },
      ],
      cells: [{ text: "Personal Data Sheet (PDS) system", x0: 100, x1: 282 }],
      text: "Personal Data Sheet (PDS) system",
      x0: 100,
      x1: 282,
      y: 665,
      size: 11,
      bold: false,
      align: "left",
    };
    const hints = extractCopyableHints([line]);
    expect(hints.some((h) => h.kind === "english" && h.text === "Personal Data Sheet")).toBe(true);
    expect(hints.some((h) => h.kind === "english" && h.text === "system")).toBe(true);
    expect(hints.some((h) => h.kind === "acronym" && h.text === "PDS")).toBe(true);
  });

  it("estimates page skew accurately for straight and tilted gray scans and normalizes Assamese র", () => {
    const width = 400;
    const height = 400;
    const flat = new Uint8Array(width * height).fill(255);
    const tilted = new Uint8Array(width * height).fill(255);
    const slope = Math.tan((1.6 * Math.PI) / 180);
    for (let line = 0; line < 8; line += 1) {
      const yBase = 40 + line * 42;
      for (let x = 30; x < 370; x += 1) {
        if (x % 9 < 2) continue;
        for (let dy = 0; dy < 5; dy += 1) {
          flat[(yBase + dy) * width + x] = 20;
          const yt = Math.round(yBase + dy + (x - width / 2) * slope);
          if (yt >= 0 && yt < height) tilted[yt * width + x] = 20;
        }
      }
    }
    expect(estimateSkewAngle({ width, height, data: flat })).toBe(0);
    const detected = estimateSkewAngle({ width, height, data: tilted });
    expect(detected).toBeGreaterThan(1.1);
    expect(detected).toBeLessThan(2.1);

    expect(repairOcrText("বিষয়? তত্ত্বাবধায়ক ও নিৰীক্ষা ও তন্তাবধায়ক ও নিয়ন্তবকের")).toBe("বিষয়: তত্ত্বাবধায়ক ও নিরীক্ষা ও তত্ত্বাবধায়ক ও নিয়ন্ত্রকের");
    expect(stripLeaders("২৬. নার্সিং সুপারভাইজার ৩৩৩০০")).toBe("২৬. নার্সিং সুপারভাইজার");
    expect(repairOcrText("ই-মেইল-2.c%a-info@dgnm.gov.bd")).toBe("ই-মেইল: info@dgnm.gov.bd");
    expect(repairOcrText("2.c=-info@dgnm.gov.bd")).toBe("ই-মেইল: info@dgnm.gov.bd");
    expect(repairOcrText("২। PDS হালমগাগাদ সংক্রান্ত সকল তথ্য ও প্রয়োজন্য")).toBe("২। PDS হালনাগাদ সংক্রান্ত সকল তথ্য ও প্রয়োজনীয়");
    expect(repairOcrText("ঢ109-এর তথ্য হালনাগাদ করার জন্য বিশেষভাবে নির্দেশ প্রদান করা হলো:")).toBe("PDS-এর তথ্য হালনাগাদ করার জন্য বিশেষভাবে নির্দেশ প্রদান করা হলো:");

    const baseLine: TextLine = {
      spans: [],
      cells: [{ text: "১। PDS হালনাগাদ সংক্রান্ত সকল তথ্য ও প্রয়োজনীয় প্রমাণক স্পষ্ট ও পাঠযোগ্য PDF আকারে পাঠাতে হবে।", x0: 56, x1: 520 }],
      text: "১। PDS হালনাগাদ সংক্রান্ত সকল তথ্য ও প্রয়োজনীয় প্রমাণক স্পষ্ট ও পাঠযোগ্য PDF আকারে পাঠাতে হবে।",
      x0: 56,
      x1: 520,
      y: 400,
      size: 11,
      bold: false,
      align: "left",
    };
    const dupFrag: TextLine = { ...baseLine, text: "PDS হালনাগাদ সংক্রান্ত সকল তথ্য ও প্রয়োজনীয়", y: 414 };
    const mergedDedup = mergeLines([baseLine], [dupFrag]);
    expect(mergedDedup).toHaveLength(1);

    const distinctItem: TextLine = { ...baseLine, text: "১৩. সহকারী পরিচালক, জেনারেল হাসপাতাল/জেলা সদর হাসপাতাল,", y: 386 };
    const distinctPair = mergeLines([
      { ...baseLine, text: "১২. তত্ত্বাবধায়ক, জেনারেল হাসপাতাল/জেলা সদর হাসপাতাল", y: 400 },
    ], [distinctItem]);
    expect(distinctPair).toHaveLength(2);

    const distinctBullets = mergeLines([
      { ...baseLine, text: "• শিক্ষাগত যোগ্যতা হালনাগাদের জন্য: সার্টিফিকেটের কপি এবং বেসরকারি প্রতিষ্ঠান হতে উচ্চশিক্ষা গ্রহণের ক্ষেত্রে", y: 202, size: 12 },
    ], [
      { ...baseLine, text: "• প্রশিক্ষণের তথ্য হালনাগাদের জন্য: সংশ্লিষ্ট সার্টিফিকেটের কপি।", y: 174, size: 12 },
    ]);
    expect(distinctBullets).toHaveLength(2);

    const footerPartial: TextLine = { ...baseLine, text: "ই-মেইল: info@dgnm.gov", y: 60 };
    const fused = mergeCopyableHints([footerPartial], [
      { kind: "email", text: "info@dgnm.gov.bd", x0: 360, x1: 510, y: 60, size: 10 },
    ]);
    expect(fused[0].text).toBe("ই-মেইল: info@dgnm.gov.bd");
  });
});
