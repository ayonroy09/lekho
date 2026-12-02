import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { appendParagraphXml, rewriteDocumentXml } from "@/lib/docx-edit";

const XML =
  '<w:body><w:p><w:r><w:t>শেষ অনুচ্ছেদ</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="11906"/></w:sectPr></w:body>';

describe("appendParagraphXml", () => {
  it("puts the new paragraph before the section properties, not after them", () => {
    const next = appendParagraphXml(XML, "ডিকটেশনে যোগ করা কথা।");
    expect(next).toContain("ডিকটেশনে যোগ করা কথা।");
    expect(next.indexOf("ডিকটেশনে")).toBeLessThan(next.indexOf("<w:sectPr"));
    expect(next.endsWith("</w:sectPr></w:body>")).toBe(true);
  });

  it("escapes characters that would break the XML", () => {
    const next = appendParagraphXml(XML, "এক < দুই & বেশি");
    expect(next).toContain("এক &lt; দুই &amp; বেশি");
  });

  it("still appends when the body has no section properties", () => {
    const next = appendParagraphXml("<w:body></w:body>", "নতুন");
    expect(next).toBe('<w:body><w:p><w:r><w:t xml:space="preserve">নতুন</w:t></w:r></w:p></w:body>');
  });

  it("keeps the existing paragraph text untouched", () => {
    const next = appendParagraphXml(XML, "নতুন");
    expect(next).toContain("<w:t>শেষ অনুচ্ছেদ</w:t>");
  });
});

describe("rewriteDocumentXml", () => {
  it("still rewrites text after an append", () => {
    const next = appendParagraphXml(XML, "পন্ডিত");
    expect(rewriteDocumentXml(next, [{ from: "পন্ডিত", to: "পণ্ডিত" }])).toContain("পণ্ডিত");
  });

  it("produces a zip that still loads with the paragraph inside", async () => {
    const zip = new JSZip();
    zip.file("word/document.xml", appendParagraphXml(XML, "যোগ"));
    const bytes = await zip.generateAsync({ type: "arraybuffer" });
    const back = await JSZip.loadAsync(bytes);
    expect(await back.file("word/document.xml")!.async("string")).toContain("যোগ");
  });
});
