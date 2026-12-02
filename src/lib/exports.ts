import JSZip from "jszip";

export type ExportPage = { pageNumber: number; text: string };

export type ExportedDocument = { name: string; pages: ExportPage[] };

/** A share link has to survive being pasted into a chat app, so it is capped. */
export const SHARE_LIMIT = 8000;

const base = (name: string) => name.replace(/\.pdf$/i, "").replace(/[\\/:*?"<>|]/g, "-").trim() || "lekho";

export function fileStem(name: string): string {
  return base(name);
}

function paragraphs(text: string): string[] {
  return text
    .split(/\n{1,}/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function toMarkdown(doc: ExportedDocument): string {
  const lines = [`# ${base(doc.name)}`, ""];
  for (const page of doc.pages) {
    lines.push(`## পাতা ${page.pageNumber}`, "");
    for (const paragraph of paragraphs(page.text)) lines.push(paragraph, "");
  }
  return lines.join("\n").trimEnd() + "\n";
}

const escapeXml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const xhtml = (title: string, body: string) =>
  `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="bn" lang="bn">
<head><meta charset="utf-8"/><title>${escapeXml(title)}</title><link rel="stylesheet" href="style.css" type="text/css"/></head>
<body><h1>${escapeXml(title)}</h1>${body}</body>
</html>`;

/** A valid EPUB 3 file: `mimetype` first and uncompressed, one XHTML chapter per page. */
export async function toEpub(doc: ExportedDocument): Promise<Blob> {
  const zip = new JSZip();
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file(
    "META-INF/container.xml",
    `<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`,
  );

  const chapters = doc.pages.map((page, index) => ({
    id: `page-${index + 1}`,
    href: `page-${index + 1}.xhtml`,
    title: `পাতা ${page.pageNumber}`,
    body: paragraphs(page.text)
      .map((paragraph) => `<p>${escapeXml(paragraph)}</p>`)
      .join("\n"),
  }));

  chapters.forEach((chapter) => {
    zip.file(`OEBPS/${chapter.href}`, xhtml(chapter.title, chapter.body));
  });

  zip.file(
    "OEBPS/style.css",
    "body{font-family:serif;line-height:1.8;margin:5%}h1{font-size:1.4em}p{margin:0 0 .8em}",
  );

  zip.file(
    "OEBPS/nav.xhtml",
    `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="bn" lang="bn">
<head><meta charset="utf-8"/><title>${escapeXml(base(doc.name))}</title></head>
<body><nav epub:type="toc" id="toc"><h1>সূচি</h1><ol>${chapters
      .map((chapter) => `<li><a href="${chapter.href}">${escapeXml(chapter.title)}</a></li>`)
      .join("")}</ol></nav></body></html>`,
  );

  zip.file(
    "OEBPS/content.opf",
    `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="bn">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="bookid">urn:lekho:${encodeURIComponent(base(doc.name))}</dc:identifier>
<dc:title>${escapeXml(base(doc.name))}</dc:title><dc:language>bn</dc:language>
<meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, "Z")}</meta>
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="css" href="style.css" media-type="text/css"/>
${chapters.map((chapter) => `<item id="${chapter.id}" href="${chapter.href}" media-type="application/xhtml+xml"/>`).join("\n")}
</manifest>
<spine>${chapters.map((chapter) => `<itemref idref="${chapter.id}"/>`).join("")}</spine>
</package>`,
  );

  const bytes = await zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
  return new Blob([bytes], { type: "application/epub+zip" });
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function deflate(text: string): Promise<Uint8Array | null> {
  if (typeof CompressionStream === "undefined") return null;
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function inflate(bytes: Uint8Array): Promise<string> {
  const stream = new Blob([bytes.slice().buffer as ArrayBuffer]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Response(stream).text();
}

/** `z.` marks deflated text, `u.` a plain UTF-8 payload when the browser has no CompressionStream. */
export async function encodeShare(doc: ExportedDocument): Promise<string> {
  const json = JSON.stringify({
    n: base(doc.name),
    p: doc.pages.map((page) => ({ n: page.pageNumber, t: page.text })),
  });
  const packed = await deflate(json);
  if (packed) return `z.${toBase64Url(packed)}`;
  return `u.${toBase64Url(new TextEncoder().encode(json))}`;
}

export async function decodeShare(payload: string): Promise<ExportedDocument> {
  const marker = payload.slice(0, 2);
  const body = payload.slice(2);
  const bytes = fromBase64Url(body);
  const json = marker === "z." ? await inflate(bytes) : new TextDecoder().decode(bytes);
  const parsed = JSON.parse(json) as { n?: string; p?: Array<{ n?: number; t?: string }> };
  if (!parsed || !Array.isArray(parsed.p)) throw new Error("লিংকটি পড়া যায়নি।");
  return {
    name: parsed.n || "লেখো",
    pages: parsed.p
      .filter((page) => typeof page?.t === "string")
      .map((page, index) => ({ pageNumber: Number(page.n) || index + 1, text: String(page.t) })),
  };
}

export function shareFragment(payload: string): string {
  return `#d=${payload}`;
}
