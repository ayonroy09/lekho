import JSZip from "jszip";
import { scoreBengali } from "./bengali";
import { convertBijoy } from "./bijoy";
import { classifyScript, runFontHint } from "./classify";
import { analyzeText } from "./text";

/**
 * Repairs a .docx written with a legacy ANSI font (SutonnyMJ, Bijoy, Nikosh and relatives) by
 * converting the stored glyph codes to Unicode Bengali, in place, keeping the file's formatting.
 * Everything happens in the browser: the file never leaves the machine.
 */

export type DocxRepair = {
  blob: Blob;
  filename: string;
  /** "bijoy" when the file really was legacy and got rewritten, "unicode" when it was already fine. */
  source: "bijoy" | "unicode";
  changedRuns: number;
  text: string;
  warnings: string[];
};

const TEXT_PART = /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;
const HAS_LEGACY_MARKER = /[¡¢£¤¥¦§¨©ª«¬®¯°±²³´µ¶·¸¹º»¼½¾¿‡†’‘“”]/;
const BENGALI_FONT = "Hind Siliguri";

function decodeXml(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, "&");
}

function encodeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function ensureBengaliFont(runXml: string): string {
  const font = `<w:rFonts w:ascii="${BENGALI_FONT}" w:hAnsi="${BENGALI_FONT}" w:cs="${BENGALI_FONT}" w:hint="cs"/>`;
  const properties = runXml.match(/<w:rPr>([\s\S]*?)<\/w:rPr>/);
  if (!properties) return runXml.replace(/(<w:r(?:\s[^>]*)?>)/, `$1<w:rPr>${font}</w:rPr>`);
  const body = properties[1];
  const next = /<w:rFonts\b[^>]*\/>/.test(body)
    ? body.replace(/<w:rFonts\b[^>]*\/>/, `<w:rFonts w:ascii="${BENGALI_FONT}" w:hAnsi="${BENGALI_FONT}" w:cs="${BENGALI_FONT}" w:hint="cs"/>`)
    : `${font}${body}`;
  return runXml.replace(/<w:rPr>[\s\S]*?<\/w:rPr>/, `<w:rPr>${next}</w:rPr>`);
}

/**
 * A run is legacy when the classifier says its bytes are Bijoy. The run's declared font decides
 * first: English typed in Times New Roman inside a SutonnyMJ file must stay English, and
 * *OMJ/Kalpurush runs are already Unicode. Only fontless runs fall back to the byte score.
 */
function isLegacyRun(text: string, fontHint?: string): boolean {
  return classifyScript(text, fontHint).script === "bijoy";
}

function repairPart(xml: string): { xml: string; changed: number; text: string } {
  let changed = 0;
  const collected: string[] = [];
  const next = xml.replace(/<w:r(?:\s[^>]*)?>[\s\S]*?<\/w:r>/g, (run) => {
    const texts = [...run.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)];
    if (texts.length === 0) return run;
    const raw = decodeXml(texts.map((match) => match[1]).join(""));
    collected.push(raw);
    const fontHint = runFontHint(run.match(/<w:rPr>[\s\S]*?<\/w:rPr>/)?.[0]);
    if (!isLegacyRun(raw, fontHint)) return run;
    let cursor = 0;
    const rewritten = run.replace(/<w:t(\s[^>]*)?>([\s\S]*?)<\/w:t>/g, (_match, attributes: string | undefined, body: string) => {
      const converted = convertBijoy(decodeXml(body));
      cursor += 1;
      return `<w:t${attributes ?? ""} xml:space="preserve">${encodeXml(converted)}</w:t>`;
    });
    if (cursor === 0) return run;
    changed += 1;
    return ensureBengaliFont(rewritten);
  });
  return { xml: next, changed, text: collected.join("\n") };
}

export async function repairDocx(bytes: Uint8Array, filename: string): Promise<DocxRepair> {
  const zip = await JSZip.loadAsync(bytes);
  const warnings: string[] = [];
  const parts = Object.keys(zip.files).filter((name) => TEXT_PART.test(name));
  if (parts.length === 0) throw new Error("এটি একটি বৈধ .docx ফাইল নয়।");

  const originals: Record<string, string> = {};
  for (const part of parts) originals[part] = await zip.file(part)!.async("string");

  const joined = Object.values(originals).map((xml) => repairPartTextOnly(xml)).join("\n");
  const analyzed = analyzeText(joined);
  const garbled = scoreBengali(analyzed.text).garbled;
  const legacy = analyzed.source === "bijoy" || (HAS_LEGACY_MARKER.test(joined) && !garbled);

  let changedRuns = 0;
  const repaired: Record<string, string> = {};
  for (const part of parts) {
    if (!legacy) {
      repaired[part] = originals[part];
      continue;
    }
    const result = repairPart(originals[part]);
    repaired[part] = result.xml;
    changedRuns += result.changed;
  }

  if (!legacy && analyzed.source === "unicode" && analyzed.quality !== "garbled") {
    warnings.push("ফাইলটির লেখা আগেই ইউনিকোড — কিছু বদলানো হয়নি।");
  }
  if (garbled) {
    warnings.push("লেখা দৃশ্যত অর্থহীন গ্লিফ; Bijoy ম্যাপিং কাজ করেনি — মূল ফন্টের নাম জানালে ম্যাপিং যোগ করা যাবে।");
  }

  for (const [part, xml] of Object.entries(repaired)) zip.file(part, xml);
  const blob = await zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  const name = filename.replace(/\.docx?$/i, "") + "-unicode.docx";
  // The preview must show what the saved file contains, not the legacy run it was rewritten from.
  const repairedText = parts.map((part) => repairPartTextOnly(repaired[part])).join("\n");
  return {
    blob,
    filename: name,
    source: legacy ? "bijoy" : "unicode",
    changedRuns,
    text: normalizeLines(repairedText || analyzed.text || joined),
    warnings,
  };
}

function repairPartTextOnly(xml: string): string {
  return [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map((match) => decodeXml(match[1])).join(" ");
}

function normalizeLines(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
