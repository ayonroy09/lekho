import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { convertPdf } from "@/lib/conversion";
import { applyDocxFixes, rewriteDocumentXml } from "@/lib/docx-edit";

const fixture = readFileSync("tests/fixtures/bangla-sample.pdf");
const ODT = "application/vnd.openxmlformats-officedocument";

describe("rewriteDocumentXml", () => {
  it("replaces text that Word split across runs", () => {
    const xml =
      '<w:p><w:r><w:t>তিনি একজন </w:t></w:r><w:r><w:t>পন্ডিত</w:t></w:r><w:r><w:t> ছিলেন।</w:t></w:r></w:p>';
    const next = rewriteDocumentXml(xml, [{ from: "পন্ডিত", to: "পণ্ডিত" }]);
    expect(next).toContain("তিনি একজন পণ্ডিত ছিলেন।");
    expect(next).not.toContain("পন্ডিত<");
  });

  it("keeps the run properties of the paragraph it rewrites", () => {
    const xml =
      '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>উজ্জল</w:t></w:r></w:p>';
    const next = rewriteDocumentXml(xml, [{ from: "উজ্জল", to: "উজ্জ্বল" }]);
    expect(next).toContain("<w:jc w:val=\"center\"/>");
    expect(next).toContain("<w:rPr><w:b/></w:rPr>");
    expect(next).toContain("উজ্জ্বল");
  });

  it("leaves paragraphs without a match byte for byte", () => {
    const xml = '<w:p><w:r><w:t>অপরিবর্তিত</w:t></w:r></w:p>';
    expect(rewriteDocumentXml(xml, [{ from: "পন্ডিত", to: "পণ্ডিত" }])).toBe(xml);
  });
});

describe("applyDocxFixes", () => {
  it("writes the accepted correction into a real converted document", async () => {
    const result = await convertPdf("sample.pdf", new Uint8Array(fixture), {
      source: "auto",
      ocr: true,
      pageImages: false,
    });
    const zip = await JSZip.loadAsync(new Uint8Array(await result.docx.arrayBuffer()));
    const xml = await zip.file("word/document.xml")!.async("string");
    const word = xml.match(/<w:t(?:\s[^>]*)?>([^<]{4,})<\/w:t>/)?.[1];
    expect(word).toBeTruthy();

    const patched = await applyDocxFixes(result.docx, [{ from: word!, to: `${word!} ✅` }]);
    expect(patched.type).toBe(`${ODT}.wordprocessingml.document`);
    const next = await JSZip.loadAsync(new Uint8Array(await patched.arrayBuffer()));
    const patchedXml = await next.file("word/document.xml")!.async("string");
    expect(patchedXml).toContain(`${word!} ✅`);
    // Everything else in the package survives the rewrite.
    expect(next.file("word/fontTable.xml")).not.toBeNull();
    expect(next.file("[Content_Types].xml")).not.toBeNull();
  });

  it("returns the same file when there is nothing to fix", async () => {
    const result = await convertPdf("sample.pdf", new Uint8Array(fixture), {
      source: "auto",
      ocr: true,
      pageImages: false,
    });
    await expect(applyDocxFixes(result.docx, [])).resolves.toBe(result.docx);
  });
});
