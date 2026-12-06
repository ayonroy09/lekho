import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { convertPdf } from "@/lib/conversion";
import { buildBlocks } from "@/lib/conversion/layout";
import { extractCopyableHints, extractPdf, type TextLine } from "@/lib/conversion/extract";
import { findGapBands, holeLines, mergeCopyableHints, mergeLines, ocrAssetPath, SCAN_SCALE, toLines } from "@/lib/conversion/ocr";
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

  it("extracts valid copyable PDF hints, rejects garbled emails, and fuses acronyms/lines into 3x OCR output", () => {
    const fakeLine = (text: string, y: number, x0 = 86, x1 = 420): TextLine => ({
      spans: [{ text, x: x0, width: x1 - x0, y, size: 10, bold: false }],
      cells: [{ text, x0, x1 }],
      text,
      x0,
      x1,
      y,
      size: 10,
      bold: false,
      align: "left",
    });

    const hints = extractCopyableHints([
      fakeLine("www.dgnm.gov.bd", 722, 260, 350),
      fakeLine("PMIS system Personal PDS.!r (DGNM)", 665, 95, 280),
      fakeLine("svlh6tdivodo@.oor.bd", 493, 280, 420),
      fakeLine("PDS হালনাগাদ সংক্রান্ত", 346, 86, 260),
      fakeLine("নার্সিং ও মিডওয়াইফারি অধিদপ্তরের বিজ্ঞপ্তি", 600, 72, 340),
    ]);

    expect(hints.some((h) => h.kind === "url" && h.text === "www.dgnm.gov.bd")).toBe(true);
    expect(hints.some((h) => h.kind === "acronym" && h.text === "PMIS")).toBe(true);
    expect(hints.some((h) => h.kind === "acronym" && h.text === "PDS")).toBe(true);
    expect(hints.some((h) => h.kind === "acronym" && h.text === "DGNM")).toBe(true);
    expect(hints.some((h) => h.kind === "unicode" && h.text.includes("মিডওয়াইফারি"))).toBe(true);
    expect(hints.some((h) => h.kind === "email")).toBe(false);

    const fused = mergeCopyableHints([line("লিয়েনের তথ্য আবশ্যিকভাবে চ139-এ হালনাগাদ করতে হবে", 346)], hints);
    expect(fused.some((item) => item.text.includes("PDS-এ"))).toBe(true);
    expect(fused.some((item) => item.text === "www.dgnm.gov.bd")).toBe(true);
    expect(fused.some((item) => item.text.includes("মিডওয়াইফারি"))).toBe(true);

    const scaled = toLines(
      {
        lines: [
          {
            text: "গণপ্রজাতন্ত্রী বাংলাদেশ সরকার",
            bbox: { x0: 180 * SCAN_SCALE, y0: 42 * SCAN_SCALE, x1: 410 * SCAN_SCALE, y1: 60 * SCAN_SCALE },
            words: [
              { text: "গণপ্রজাতন্ত্রী", bbox: { x0: 180 * SCAN_SCALE, y0: 42 * SCAN_SCALE, x1: 270 * SCAN_SCALE, y1: 60 * SCAN_SCALE } },
              { text: "বাংলাদেশ", bbox: { x0: 280 * SCAN_SCALE, y0: 42 * SCAN_SCALE, x1: 350 * SCAN_SCALE, y1: 60 * SCAN_SCALE } },
              { text: "সরকার", bbox: { x0: 360 * SCAN_SCALE, y0: 42 * SCAN_SCALE, x1: 410 * SCAN_SCALE, y1: 60 * SCAN_SCALE } },
            ],
          },
        ],
      },
      842 * SCAN_SCALE,
      595 * SCAN_SCALE,
      SCAN_SCALE,
    );
    expect(scaled).toHaveLength(1);
    expect(Math.round(scaled[0].x0)).toBe(180);
    expect(Math.round(scaled[0].y)).toBe(842 - 60);
  });

  it("repairs PDS-93, চ139-এ, signature email prefix noise, and comma list sequences", () => {
    const raw = [
      "তারিখঃ ১৫/১১/২০২৬ sre",
      "PDS-93 তথ্য হালমাগাদ এবং চ139-এ সংযুক্ত করুন",
      "১. সহকারী পরিচালক (নার্সিং), বিভাগীয় পরিচালক;",
      "২১, অধাক্ষ, নার্সিং কলেজ / নার্সিং ইনস্টিটিউট",
      "১৯. সেবা তদত্ত্বাবধায়ক/উপসেবা তত্তাবধায়ক",
      "২৭, প্রশাসনিক কর্মকর্তা (সকল), অফিসারী ও কো-অর্ডিনেটরী",
      "2.c%a-info@dgnm.gov.bd",
    ].join("\n");
    const fixed = repairOcrText(raw);
    expect(fixed).toContain("১৫/১১/২০২৬ খ্রিষ্টাব্দ");
    expect(fixed).toContain("PDS-এ তথ্য হালনাগাদ এবং PDS-এ");
    expect(fixed).toContain("১. সহকারী পরিচালক");
    expect(fixed).toContain("২. অধ্যক্ষ");
    expect(fixed).toContain("৩. সেবা তত্ত্বাবধায়ক/উপসেবা তত্ত্বাবধায়ক");
    expect(fixed).toContain("৪. প্রশাসনিক কর্মকর্তা (সকল), অফিসার ও কো-অর্ডিনেটর");
    expect(fixed).toContain("ই-মেইল: info@dgnm.gov.bd");
  });

  it("handles scanner-watermark scan PDFs, preserves memo gaps, recovers short list entries, and fixes health circular slips", async () => {
    // Build a valid 1-page PDF containing only a CamScanner text watermark beside no readable prose.
    const stream = "BT /F1 12 Tf 480 20 Td (CamScanner) Tj ET";
    const objs = [
      "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
      "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
      "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj\n",
      "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
      `5 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream\nendobj\n`,
    ];
    let pdfText = "%PDF-1.4\n";
    const offsets: number[] = [0];
    for (const obj of objs) {
      offsets.push(pdfText.length);
      pdfText += obj;
    }
    const xrefPos = pdfText.length;
    pdfText += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objs.length; i += 1) {
      pdfText += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    pdfText += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

    const extracted = await extractPdf(new Uint8Array(Buffer.from(pdfText, "latin1")));
    expect(extracted.pages[0]?.quality).toBe("empty");
    expect(extracted.pages[0]?.source).toBe("empty");
    expect(extracted.pages[0]?.text).toBe("");

    const repaired = repairOcrText(
      [
        "TS: ১। মাতৃত্ককালীন ছুটি ও হালনাগাদপূুর্বক অতিরিক্ত দায়িত প্রদানে ইনস্টাক্টর",
        ...Array.from({ length: 14 }, (_, i) => `${(i + 7).toString().replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)])}. দপ্তর কর্মকাণ্ড;`),
        "২৩. প্রশাসনিক কর্মকর্তা (সকল);",
        "২৪. মহাপরিচালক মহোদয়ের ব্যক্তিগত কর্মকর্তা,",
      ].join("\n"),
    );
    expect(repaired).toContain("সূত্র: ১।");
    expect(repaired).toContain("মাতৃত্বকালীন");
    expect(repaired).toContain("হালনাগাদপূর্বক");
    expect(repaired).toContain("দায়িত্ব প্রদানে");
    expect(repaired).toContain("ইনস্ট্রাক্টর");
    expect(repaired).toContain("২৩. প্রশাসনিক কর্মকর্তা");
    expect(repaired).toContain("২৪. মহাপরিচালক মহোদয়ের ব্যক্তিগত কর্মকর্তা");

    const bulletLines: TextLine[] = [
      line("• বদলি নীতিমালা অনুযায়ী অনলাইনে আবেদন করবেন।", 700),
      line("নির্দিষ্ট ফর্মে আবেদন করতে হবে;", 672),
      line("• একক বদলির ক্ষেত্রে তিন বছর অতিবাহিত", 650),
      line("হওয়ার পর আবেদন করতে পারবেন;", 636),
      line("• আবেদনকারীর ব্যাচ ও মেধাক্রম", 614),
      line("পর্যালোচনাক্রমে পদায়ন করা হবে;", 600),
    ];
    const gaps = findGapBands(bulletLines, 842);
    expect(gaps.some((g) => Math.round(g.above.y) === 700 && Math.round(g.below.y) === 672)).toBe(true);

    const recoveredShort = holeLines(
      {
        top: 100,
        height: 40,
        above: line("২৪. মহাপরিচালক মহোদয়ের ব্যক্তিগত কর্মকর্তা,", 240),
        below: line("২৬. অন্যান্য দপ্তর,", 200),
      },
      [line("২৫. জনাব", 220)],
    );
    expect(recoveredShort.map((item) => item.text)).toEqual(["২৫. জনাব"]);

    const inlineNumListP4 = repairOcrText(
      [
        "১. বদলির আবেদন জমা দিতে হবে। অধিদপ্তর আবেদনগুলি",
        "৩০ এপ্রিলের মধ্যে নিষ্পত্তি করবে।",
        "২. স্থানীয় কর্তৃপক্ষ যাচাই করবেন।",
        "৩. সাধারণত প্রথম সরকারি চাকরিতে আবেদন করতে পারবেন।",
      ].join("\n"),
    );
    expect(inlineNumListP4).not.toContain("২. এপ্রিলের");
    expect(inlineNumListP4).toContain("২. স্থানীয় কর্তৃপক্ষ");
    expect(inlineNumListP4).toContain("৩. সাধারণত প্রথম");

    const inlineNumListP5 = repairOcrText(
      [
        "১৪. আবেদনের ভিত্তিতে টিএ/ডিএ প্রাপ্য হবেন না।",
        "১৫. পুনরায় আবেদন করা যাবে না। তবে আবেদন",
        "০৬ (ছয়) মাসের মধ্যে নিষ্পত্তি না হলে আবেদন করা যাবে।",
        "১৬. ওয়েবসাইটে প্রকাশিত আদেশ গণ্য হবে।",
        "১৭. স্বামী-স্ত্রী উভয়ে আবেদন করতে পারবেন।",
      ].join("\n"),
    );
    expect(inlineNumListP5).not.toContain("১৬. (ছয়)");
    expect(inlineNumListP5).toContain("১৬. ওয়েবসাইটে");
    expect(inlineNumListP5).toContain("১৭. স্বামী-স্ত্রী");

    const letterheadPage = {
      number: 1,
      width: 595,
      height: 842,
      lines: [
        {
          spans: [{ text: "বাংলাদেশ সচিবালয়, ঢাকা Qe", x: 180, width: 320, y: 710, size: 10, bold: false }],
          cells: [
            { text: "বাংলাদেশ সচিবালয়, ঢাকা", x0: 180, x1: 310 },
            { text: "Qe", x0: 470, x1: 500 },
          ],
          text: "বাংলাদেশ সচিবালয়, ঢাকা Qe",
          x0: 180,
          x1: 500,
          y: 710,
          size: 10,
          bold: false,
          align: "left" as const,
        },
        {
          spans: [{ text: "www.hsd.gov.bd en Kad", x: 200, width: 300, y: 696, size: 10, bold: false }],
          cells: [
            { text: "www.hsd.gov.bd", x0: 200, x1: 300 },
            { text: "en Kad", x0: 460, x1: 510 },
          ],
          text: "www.hsd.gov.bd en Kad",
          x0: 200,
          x1: 510,
          y: 696,
          size: 10,
          bold: false,
          align: "left" as const,
        },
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
    expect(buildBlocks(letterheadPage as never).tables).toBe(0);

    const ministry1 = "সচিব, স্বাস্থ্য সেবা বিভাগ, স্বাস্থ্য ও পরিবার কল্যাণ মন্ত্রণালয়, ঢাকা;";
    const ministry2 = "সচিব, স্বাস্থ্য শিক্ষা ও পরিবার কল্যাণ বিভাগ, স্বাস্থ্য ও পরিবার কল্যাণ মন্ত্রণালয়, ঢাকা;";
    const mergedMinistries = mergeLines(
      [{ spans: [], cells: [], text: ministry2, x0: 60, x1: 480, y: 736, size: 10, bold: false, align: "left" }],
      [{ spans: [], cells: [], text: ministry1, x0: 60, x1: 420, y: 751, size: 10, bold: false, align: "left" }],
    );
    expect(mergedMinistries.map((l) => l.text)).toEqual([ministry1, ministry2]);
  });
});
