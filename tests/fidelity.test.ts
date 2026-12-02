import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { convertPdf } from "@/lib/conversion";

const fixture = readFileSync("tests/fixtures/bangla-sample.pdf");
const ODT = "application/vnd.openxmlformats-officedocument";

describe("DOCX fidelity", () => {
  it("embeds the Bengali font so Word shows conjuncts without installing one", async () => {
    const result = await convertPdf("sample.pdf", new Uint8Array(fixture), { source: "auto", ocr: true, pageImages: false });
    expect(result.docx.type).toBe(`${ODT}.wordprocessingml.document`);
    const zip = await JSZip.loadAsync(new Uint8Array(await result.docx.arrayBuffer()));

    const fontTable = await zip.file("word/fontTable.xml")!.async("string");
    expect(fontTable).toContain("Hind Siliguri");
    expect(fontTable).toContain("w:embedRegular");

    const settings = await zip.file("word/settings.xml")!.async("string");
    expect(settings).toContain("embedTrueTypeFonts");

    const embedded = Object.keys(zip.files).filter((name) => name.startsWith("word/fonts/"));
    expect(embedded.length).toBeGreaterThan(0);
    const bytes = await zip.file(embedded[0])!.async("uint8array");
    expect(bytes.byteLength).toBeGreaterThan(1000);
  });

  it("keeps table cells and reports what it found", async () => {
    const result = await convertPdf("sample.pdf", new Uint8Array(fixture), { source: "auto", ocr: true, pageImages: false });
    const zip = await JSZip.loadAsync(new Uint8Array(await result.docx.arrayBuffer()));
    const xml = await zip.file("word/document.xml")!.async("string");
    const tables = (xml.match(/<w:tbl>/g) ?? []).length;
    expect(tables).toBe(result.stats.tables);
    expect(result.stats.figures).toBeTypeOf("number");
  });
});
