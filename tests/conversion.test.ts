import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { convertPdf } from "@/lib/conversion";
import { buildBlocks } from "@/lib/conversion/layout";
import type { TextLine } from "@/lib/conversion/extract";
import { ocrAssetPath } from "@/lib/conversion/ocr";
import { repairOcrText } from "@/lib/conversion/ocr-repair";

const fixture = readFileSync("tests/fixtures/bangla-sample.pdf");

async function documentXml(blob: Blob): Promise<string> {
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file("word/document.xml")?.async("string");
  if (!xml) throw new Error("document.xml missing");
  return xml;
}

describe("PDF -> DOCX conversion", () => {
  it("keeps Bengali text, conjuncts and a table in a real .docx", async () => {
    const result = await convertPdf("bangla-sample.pdf", fixture, { source: "auto" });
    const xml = await documentXml(result.docx);

    expect(xml).toMatch(/<w:document/);
    expect(xml).toContain("সমাচার দিবস");
    expect(xml).toContain("সংযুক্ত অক্ষর: ক্ষ, জ্ঞ, ত্র, দ্ধ, ষ্ণ, হ্ম।");
    expect(xml).toMatch(/<w:tbl>/);
    expect(xml).toContain("রফিকুল ইসলাম");
    expect(xml).toContain("০১৭১১-২২৩৩৪৪");
    expect(xml).toMatch(/w:ascii="Hind Siliguri"[^>]*w:cs="Hind Siliguri"/);
    expect(result.stats.pages).toBe(2);
    expect(result.stats.tables).toBeGreaterThanOrEqual(1);
    expect(result.source).toBe("unicode");
  });

  it("writes page structure that matches the Word file", async () => {
    const result = await convertPdf("bangla-sample.pdf", fixture, { source: "auto" });
    const firstPage = result.report.pages[0];
    const kinds = firstPage.blocks?.map((block) => block.kind);
    expect(kinds).toContain("heading");
    expect(kinds).toContain("table");
    const subtitle = firstPage.blocks?.find(
      (block) => block.kind === "heading" && block.text.includes("জাতীয় শোক দিবস"),
    );
    expect(subtitle && subtitle.kind === "heading" ? subtitle.align : "").toBe("left");
    const table = firstPage.blocks?.find((block) => block.kind === "table");
    expect(table && table.kind === "table" ? table.rows[0].join(" ") : "").toContain("নাম");
    expect(table && table.kind === "table" ? table.rows[1].join(" ") : "").toContain("০১৭১১-২২৩৩৪৪");
  });

  it("reports a page-level quality for every page", async () => {
    const result = await convertPdf("bangla-sample.pdf", fixture, { source: "auto" });
    expect(result.report.pages).toHaveLength(2);
    expect(result.report.pages.every((page) => page.quality === "clean")).toBe(true);
    expect(result.pages[0].text.length).toBeGreaterThan(10);
    expect(result.report.timings.totalMs).toBeGreaterThan(0);
  });

  it("refuses a PDF with no text layer instead of inventing content", async () => {
    const blank = readFileSync("tests/fixtures/blank.pdf");
    await expect(convertPdf("blank.pdf", blank, { source: "auto" })).rejects.toMatchObject({
      code: "NO_TEXT",
    });
  });

  it("loads OCR from the bundled assets instead of a CDN", () => {
    expect(existsSync("public/tesseract/worker.min.js")).toBe(true);
    expect(existsSync("public/tesseract/tesseract-core-lstm.wasm.js")).toBe(true);
    expect(existsSync("public/tessdata/ben.traineddata")).toBe(true);
    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
    expect(ocrAssetPath("tesseract")).toBe(`${base}/tesseract`);
    expect(ocrAssetPath("tessdata")).toBe(`${base}/tessdata`);
  });
});

describe("OCR repair on a scanned ministry circular", () => {
  it("fixes the slips tesseract makes on 144 dpi Bangla print", () => {
    const raw = [
      "একই স্মারক ও তারিখের স্থলাভিষি্ত",
      "তারিখ? ১৫/১১/২০২৬ খ্রিস্টাব্দ",
      "হালনাগাদের জনা প্রয়োজন",
      "প্রয়োজনীয় তথ্য ও প্রমানক সংশ্লিষ্ট PDS-aa সঙ্গে",
      "[বিভাগভিত্তিক ই-মেইল ঠিকানা",
      "খুলনা khulnadiv@dgnm gov.bd",
      "beats —_|",
    ].join("\n");
    const fixed = repairOcrText(raw);
    expect(fixed).toContain("স্থলাভিষিক্ত");
    expect(fixed).toContain("তারিখ:");
    expect(fixed).toContain("জন্য");
    expect(fixed).toContain("প্রমাণক");
    expect(fixed).toContain("PDS-এর");
    expect(fixed).toContain("বিভাগভিত্তিক");
    expect(fixed).toContain("khulnadiv@dgnm.gov.bd");
    expect(fixed).not.toMatch(/[—|]/);
  });

  it("corrects non-words the scan produced and renumbers a broken scope", () => {
    const raw = [
      "১। তথ্য স্পষ্ট ও পাঠঘোগা PDF আকারে পাঠাতে হবে।",
      "২। অনাথায় তা গ্রহনযোগা হবে না।",
      "81 অন্যন্য তথ্য আবশ্যিকভাবে দিতে হবে।",
      "৫। তথা হালনাগাদ করতে হবে।",
    ].join("\n");
    const fixed = repairOcrText(raw);
    expect(fixed).toContain("পাঠযোগ্য");
    expect(fixed).toContain("অন্যথায়");
    expect(fixed).toContain("গ্রহণযোগ্য");
    expect(fixed).toContain("অন্যান্য");
    expect(fixed).toContain("তথ্য হালনাগাদ");
    expect(fixed.split("\n").map((line) => line.slice(0, 2))).toEqual(["১।", "২।", "৩।", "৪।"]);
  });

  it("keeps a Bengali number in Bengali digits and drops a dotted leader", () => {
    const raw = [
      "নং- 8৫.০৩,০০০০.০০৬.৯৯.০০২.২৬- 0৭ তারিখঃ ১৫/১১/২০২৬ খ্রিস্টাব্দ",
      "পরিচালক, মেডিকেল কলেজ হাসপাতাল ----------------;",
      "সাটিফিকেট ও ইনস্মাক্টর",
      "নিরীক্ষা ও হিসার রক্ষণ কর্মকর্তা",
      "চু)9-এর কপি",
    ].join("\n");
    const fixed = repairOcrText(raw);
    expect(fixed).toContain("৪৫.০৩,০০০০.০০৬.৯৯.০০২.২৬- ০৭");
    expect(fixed).toContain("হাসপাতাল;");
    expect(fixed).not.toContain("----");
    expect(fixed).toContain("সার্টিফিকেট");
    expect(fixed).toContain("ইনস্ট্রাক্টর");
    expect(fixed).toContain("হিসাব রক্ষণ");
    expect(fixed).toContain("PDS-এর কপি");
  });
});

describe("a second reading of the same printed line", () => {
  const line = (text: string, y: number): TextLine => ({
    spans: [{ text, x: 50, width: 400, y, size: 8.6, bold: false }],
    cells: [{ text, x0: 50, x1: 450 }],
    text,
    x0: 50,
    x1: 450,
    y,
    size: 8.6,
    bold: false,
    align: "justify",
  });

  it("is dropped even when one reading collected a Latin leader crumb", () => {
    const page = {
      number: 1,
      width: 595,
      height: 842,
      lines: [
        line("মহাখালী, ঢাকা-১২১২", 700),
        line("মহাখালী, ঢাকা-১২১২ whole", 694),
        line("নিরীক্ষা ও হিসাবরক্ষণ কর্মকর্তা, বিভাগীয় হিসাব নিয়ন্ত্রকের কার্যালয়", 686),
      ],
      text: "",
      source: "ocr" as const,
      quality: "clean" as const,
      chars: 0,
      words: 0,
      left: 56,
      right: 539,
      confidence: 80,
      tables: [],
    };
    const { blocks } = buildBlocks(page as never);
    const paragraphs = blocks.filter((block) => block.kind === "paragraph").map((block) => block.text);
    expect(paragraphs.filter((text) => text.includes("মহাখালী, ঢাকা-১২১২"))).toEqual(["মহাখালী, ঢাকা-১২১২"]);
  });

  it("merges wrapped OCR justify lines into one paragraph and blocks false headings on memo/bullet lines", () => {
    const page = {
      number: 1,
      width: 595,
      height: 842,
      lines: [
        { ...line("নং- ৪৫.০৩.০০০০.০০৬.৯৯.০০২.২৬- ০৭ তারিখঃ ১৫/১১/২০২৬ খ্রিস্টাব্দ", 720), size: 15 },
        { ...line("উপযুক্ত বিষয়ের পরিপ্রেক্ষিতে জানানো যাচ্ছে যে, দাপ্তরিক কার্যক্রম", 660), size: 10 },
        { ...line("সুষ্ঠুভাবে পরিচালনা, মানবসম্পদ ব্যবস্থাপনা এবং কর্মকর্তা/কর্মচারীদের", 646), size: 10 },
        { ...line("• শিক্ষাগত যোগ্যতা হালনাগাদের জন্য: সার্টিফিকেটের কপি এবং", 580), size: 10, x0: 66 },
        { ...line("ডিজিএনএম (DGNM) কর্তৃক যথাযথভাবে অনুমোদনের প্রজ্ঞাপনের কপি।", 566), size: 14, x0: 78 },
      ],
      text: "",
      source: "ocr" as const,
      quality: "clean" as const,
      chars: 0,
      words: 0,
      left: 56,
      right: 539,
      confidence: 86,
      tables: [],
    };
    const { blocks } = buildBlocks(page as never);
    expect(blocks.some((b) => b.kind === "heading")).toBe(false);
    const paragraphs = blocks.filter((b) => b.kind === "paragraph").map((b) => b.text);
    expect(paragraphs.some((p) => p.includes("দাপ্তরিক কার্যক্রম") && p.includes("মানবসম্পদ ব্যবস্থাপনা"))).toBe(true);
    expect(paragraphs.some((p) => p.includes("শিক্ষাগত যোগ্যতা") && p.includes("ডিজিএনএম (DGNM)"))).toBe(true);
  });
});
