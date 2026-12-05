import JSZip from "jszip";
import { scoreBengali } from "./bengali";
import { convertBijoy } from "./bijoy";
import { classifyScript, hasBengaliUnicode, isAnsiFont, runFontHint } from "./classify";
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
const HAS_LEGACY_MARKER = /[¡¢£¤¥¦§¨©ª«¬®¯°±²³´µ¶·¸¹º»¼½¾¿‡†]/;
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
  const fontPattern = /<w:rFonts\b[^>]*(?:\/>|>[\s\S]*?<\/w:rFonts>)/;
  const next = fontPattern.test(body) ? body.replace(fontPattern, font) : `${font}${body}`;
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

function setRunText(runXml: string, nextText: string): string {
  let first = true;
  return runXml.replace(/<w:t(\s[^>]*)?>([\s\S]*?)<\/w:t>/g, (_match, attributes: string | undefined) => {
    const body = first ? encodeXml(nextText) : "";
    first = false;
    const attrs = attributes ?? "";
    const spaceAttr = /\bxml:space=/.test(attrs) ? "" : ' xml:space="preserve"';
    return `<w:t${attrs}${spaceAttr}>${body}</w:t>`;
  });
}

function repairPart(xml: string): { xml: string; changed: number; text: string } {
  let changed = 0;
  const paragraphs: string[] = [];
  const next = xml.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g, (paragraph) => {
    const runMatches = [...paragraph.matchAll(/<w:r(?:\s[^>]*)?>[\s\S]*?<\/w:r>/g)];
    if (runMatches.length === 0) return paragraph;

    type RunInfo = { start: number; end: number; xml: string; raw: string; legacy: boolean; fontHint?: string };
    const runs: RunInfo[] = runMatches.map((m) => {
      const runXml = m[0];
      const texts = [...runXml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)];
      const raw = decodeXml(texts.map((match) => match[1]).join(""));
      const fontHint = runFontHint(runXml.match(/<w:rPr>[\s\S]*?<\/w:rPr>/)?.[0]);
      return {
        start: m.index ?? 0,
        end: (m.index ?? 0) + runXml.length,
        xml: runXml,
        raw,
        legacy: texts.length > 0 && raw.length > 0 && isLegacyRun(raw, fontHint),
        fontHint,
      };
    });

    // Word often splits a single Bijoy word across adjacent <w:r> elements (e.g. proofErr/rsidR),
    // which traps a pre-kar or reph in a separate run. Group contiguous legacy runs with the same
    // font hint so convertBijoy reorders the whole word before writing back into the first run.
    let output = "";
    let cursor = 0;
    const paraTexts: string[] = [];
    for (let i = 0; i < runs.length; ) {
      const current = runs[i];
      output += paragraph.slice(cursor, current.start);
      if (!current.legacy) {
        output += current.xml;
        paraTexts.push(current.raw);
        cursor = current.end;
        i += 1;
        continue;
      }
      let j = i + 1;
      let combined = current.raw;
      let canMerge = true;
      while (j < runs.length && canMerge) {
        const prev = runs[j - 1];
        const nextRun = runs[j];
        const gap = paragraph.slice(prev.end, nextRun.start);
        const sameFont = (prev.fontHint ?? "") === (nextRun.fontHint ?? "");
        const contiguous = /^\s*$/.test(gap) && nextRun.legacy && sameFont;
        if (!contiguous) {
          canMerge = false;
          break;
        }
        combined += nextRun.raw;
        j += 1;
      }
      const converted = convertBijoy(combined);
      changed += j - i;
      paraTexts.push(converted);
      output += ensureBengaliFont(setRunText(current.xml, converted));
      for (let k = i + 1; k < j; k += 1) {
        output += paragraph.slice(runs[k - 1].end, runs[k].start);
        output += ensureBengaliFont(setRunText(runs[k].xml, ""));
      }
      cursor = runs[j - 1].end;
      i = j;
    }
    output += paragraph.slice(cursor);
    const joinedPara = paraTexts.join("");
    if (joinedPara.trim()) paragraphs.push(joinedPara);
    return output;
  });
  return { xml: next, changed, text: paragraphs.join("\n") };
}

export async function repairDocx(bytes: Uint8Array, filename: string): Promise<DocxRepair> {
  const zip = await JSZip.loadAsync(bytes);
  const warnings: string[] = [];
  const parts = Object.keys(zip.files).filter((name) => TEXT_PART.test(name));
  if (parts.length === 0) throw new Error("এটি একটি বৈধ .docx ফাইল নয়।");

  const originals: Record<string, string> = {};
  for (const part of parts) originals[part] = await zip.file(part)!.async("string");

  const hasAnsiFontRun = Object.values(originals).some((xml) =>
    [...xml.matchAll(/<w:r(?:\s[^>]*)?>[\s\S]*?<\/w:r>/g)].some((match) => {
      const runXml = match[0];
      const hint = runFontHint(runXml.match(/<w:rPr>[\s\S]*?<\/w:rPr>/)?.[0]);
      if (!hint || !isAnsiFont(hint)) return false;
      const raw = decodeXml([...runXml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map((m) => m[1]).join(""));
      return raw.trim().length > 0 && !hasBengaliUnicode(raw);
    }),
  );
  const joined = Object.values(originals).map((xml) => repairPartTextOnly(xml)).join("\n");
  const analyzed = analyzeText(joined);
  const garbled = scoreBengali(analyzed.text).garbled;
  const legacy = hasAnsiFontRun || analyzed.source === "bijoy" || (HAS_LEGACY_MARKER.test(joined) && !garbled);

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

  const repairedSource = changedRuns > 0 ? "bijoy" : "unicode";

  if (repairedSource === "unicode" && analyzed.source === "unicode" && analyzed.quality !== "garbled") {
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
    source: repairedSource,
    changedRuns,
    text: normalizeLines(repairedText || analyzed.text || joined),
    warnings,
  };
}

function repairPartTextOnly(xml: string): string {
  const paragraphs = [...xml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)];
  if (paragraphs.length === 0) {
    return [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map((match) => decodeXml(match[1])).join("");
  }
  return paragraphs
    .map((p) => [...p[1].matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map((match) => decodeXml(match[1])).join(""))
    .filter((line) => line.trim().length > 0)
    .join("\n");
}

function normalizeLines(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
