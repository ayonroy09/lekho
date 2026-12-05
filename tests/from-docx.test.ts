import { describe, expect, it } from "vitest";
import { Document, Packer, Paragraph, TextRun } from "docx";
import JSZip from "jszip";
import { repairDocx } from "@/lib/conversion/from-docx";

const LEGACY = "Dfq cv‡k av‡bi kx‡l †ewóZ cvwb‡Z fvmgvb RvZxq dzj kvcjv|";
const UNICODE = "দুই পাশে ধানের ক্ষেতে বেষ্টিত পানিতে ভাসমান জাতীয় ফুল শাপলা।";

async function docxWith(text: string): Promise<Uint8Array> {
  const document = new Document({
    sections: [{ children: [new Paragraph({ children: [new TextRun({ text, font: "SutonnyMJ" })] })] }],
  });
  const blob = await Packer.toBlob(document);
  return new Uint8Array(await blob.arrayBuffer());
}

async function docxWithRuns(runs: Array<{ text: string; font: string }>): Promise<Uint8Array> {
  const document = new Document({
    sections: [
      {
        children: runs.map(
          (run) => new Paragraph({ children: [new TextRun({ text: run.text, font: run.font })] }),
        ),
      },
    ],
  });
  const blob = await Packer.toBlob(document);
  return new Uint8Array(await blob.arrayBuffer());
}

async function documentXml(bytes: Uint8Array): Promise<string> {
  const zip = await JSZip.loadAsync(bytes);
  return zip.file("word/document.xml")!.async("string");
}

describe("repairDocx", () => {
  it("turns legacy Bijoy runs into Unicode and keeps the file readable", async () => {
    const result = await repairDocx(await docxWith(LEGACY), "notice.docx");
    expect(result.source).toBe("bijoy");
    expect(result.changedRuns).toBe(1);
    const xml = await documentXml(new Uint8Array(await result.blob.arrayBuffer()));
    expect(xml).toContain("পাশে");
    expect(xml).toContain("Hind Siliguri");
    expect(xml).not.toContain("cv‡k");
    expect(result.text).toContain("পাশে");
  });

  it("leaves a Unicode file untouched", async () => {
    const result = await repairDocx(await docxWith(UNICODE), "clean.docx");
    expect(result.source).toBe("unicode");
    expect(result.changedRuns).toBe(0);
    const xml = await documentXml(new Uint8Array(await result.blob.arrayBuffer()));
    expect(xml).toContain("শাপলা");
  });

  it("keeps English runs typed in a Latin font inside a Bijoy file", async () => {
    const bytes = await docxWithRuns([
      { text: LEGACY, font: "SutonnyMJ" },
      { text: "Department of Environment", font: "Times New Roman" },
      { text: "eva¨Zvg~jK", font: "Times New Roman" },
    ]);
    const result = await repairDocx(bytes, "mixed.docx");
    expect(result.source).toBe("bijoy");
    expect(result.changedRuns).toBe(2);
    const xml = await documentXml(new Uint8Array(await result.blob.arrayBuffer()));
    expect(xml).toContain("Department of Environment");
    expect(xml).toContain("বাধ্যতামূলক");
    expect(xml).not.toContain("eva¨Zvg~jK");
  });

  it("does not duplicate xml:space attributes or break split Bijoy pre-kar runs", async () => {
    const document = new Document({
      sections: [
        {
          children: [
            new Paragraph({
              children: [
                new TextRun({ text: " w", font: "SutonnyMJ" }),
                new TextRun({ text: "K ", font: "SutonnyMJ" }),
              ],
            }),
          ],
        },
      ],
    });
    const blob = await Packer.toBlob(document);
    const result = await repairDocx(new Uint8Array(await blob.arrayBuffer()), "split.docx");
    const xml = await documentXml(new Uint8Array(await result.blob.arrayBuffer()));
    expect(xml).not.toMatch(/xml:space="preserve"[^>]*xml:space="preserve"/);
    expect(xml).toContain("কি");
    expect(xml).not.toContain("িক");
  });

  it("keeps Unicode .docx files with curly quotes untouched", async () => {
    const result = await repairDocx(await docxWith("“বাংলা ভাষা” আমাদের গর্ব।"), "quotes.docx");
    expect(result.source).toBe("unicode");
    expect(result.changedRuns).toBe(0);
  });
});
