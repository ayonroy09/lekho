import JSZip from "jszip";

export type TextFix = { from: string; to: string };

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function decodeXml(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function encodeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const TEXT_NODE = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;

/**
 * Rewrites one paragraph whose text holds one of the fixes. Word splits a sentence across several
 * `<w:t>` runs, so the paragraph text is rebuilt from all runs and written back into the first run;
 * a paragraph a fix touches keeps the first run's formatting.
 */
function rewriteParagraph(paragraph: string, fixes: TextFix[]): string {
  const nodes = [...paragraph.matchAll(TEXT_NODE)];
  if (nodes.length === 0) return paragraph;
  const joined = nodes.map((node) => decodeXml(node[1])).join("");
  let next = joined;
  for (const fix of fixes) {
    if (!fix.from || fix.from === fix.to || !next.includes(fix.from)) continue;
    next = next.split(fix.from).join(fix.to);
  }
  if (next === joined) return paragraph;

  let first = true;
  return paragraph.replace(TEXT_NODE, () => {
    const body = first ? encodeXml(next) : "";
    first = false;
    return `<w:t xml:space="preserve">${body}</w:t>`;
  });
}

export function rewriteDocumentXml(xml: string, fixes: TextFix[]): string {
  if (fixes.length === 0) return xml;
  return xml.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g, (paragraph) => rewriteParagraph(paragraph, fixes));
}

/** Appends a paragraph to the end of the body, before the section properties Word keeps last. */
export function appendParagraphXml(xml: string, text: string): string {
  const paragraph = `<w:p><w:r><w:t xml:space="preserve">${encodeXml(text)}</w:t></w:r></w:p>`;
  const at = xml.lastIndexOf("<w:sectPr");
  if (at !== -1) return xml.slice(0, at) + paragraph + xml.slice(at);
  if (xml.includes("</w:body>")) return xml.replace("</w:body>", `${paragraph}</w:body>`);
  return xml;
}

/** Applies accepted proofing fixes to the generated .docx without rebuilding the document. */
export async function applyDocxFixes(docx: Blob, fixes: TextFix[]): Promise<Blob> {
  if (fixes.length === 0) return docx;
  const zip = await JSZip.loadAsync(await docx.arrayBuffer());
  const file = zip.file("word/document.xml");
  if (!file) throw new Error("Word ফাইলটির ভেতরে document.xml পাওয়া যায়নি।");
  const xml = await file.async("string");
  zip.file("word/document.xml", rewriteDocumentXml(xml, fixes));
  const bytes = await zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
  return new Blob([bytes], { type: DOCX_MIME });
}
