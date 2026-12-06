import type { PageQuality, TextSource } from "@/lib/types";
import { scoreBengali } from "./bengali";
import { convertBijoy } from "./bijoy";
import { classifyScript } from "./classify";

const BENGALI = /[\u0980-\u09FF]/g;
const LATIN = /[A-Za-z]/g;
const LEGACY_MARKERS = /[¡¢£¤¥¦§¨©ª«¬®¯°±²³´µ¶·¸¹º»¼½¾¿]/g;
const ENGLISH_STOPWORD = /\b(the|and|for|with|from|this|that|are|was|were|not|you|your|have|has|will|been|they|their|which|there|about|into|than|then)\b/i;

export type AnalyzedText = {
  text: string;
  source: TextSource;
  quality: PageQuality;
  note?: string;
  repaired: boolean;
};

export function countMatches(text: string, pattern: RegExp): number {
  return (text.match(pattern) ?? []).length;
}

/** Words the publisher typed in Latin inside a Bijoy run would be read as Bijoy; keep obvious English tokens. */
const LATIN_WORD = /\b[A-Za-z]{4,}\b/g;

/**
 * A publisher sets an English sentence *inside* a Bijoy page — a name, a heading, an address.
 * Those lines are pure ASCII, as Bijoy is, so the page-level test cannot see them; the classifier
 * can, and such a line must reach the Word file exactly as typed.
 */
function isEnglishLine(line: string): boolean {
  if (!line.trim() || /[^\x00-\x7F]/.test(line)) return false;
  const words = line.split(/[^A-Za-z]+/).filter((word) => word.length >= 3);
  if (words.length < 2) return false;
  return classifyScript(line).script === "latin";
}

export function convertMixedBijoy(raw: string): { text: string; keptLatin: number } {
  let keptLatin = 0;
  const text = raw
    .split("\n")
    .map((line) => {
      if (isEnglishLine(line)) {
        keptLatin += (line.match(/[A-Za-z]/g) ?? []).length;
        return line;
      }
      // "miKvi" is সরকার in Bijoy, yet it looks like camelCase; the classifier tells the two apart,
      // so only words that really are Latin prose survive the repair.
      const stash: string[] = [];
      let working = line;
      // Slots are private-use characters, never ASCII digits: convertBijoy maps 0–9 to Bengali
      // digits, and U+E000/U+E001 are its own reph and soft-hyphen markers.
      for (const word of line.match(LATIN_WORD) ?? []) {
        if (classifyScript(word).script !== "latin") continue;
        working = working.split(word).join(String.fromCharCode(0xe100 + stash.length));
        stash.push(word);
      }
      let converted = convertBijoy(working);
      stash.forEach((word, index) => {
        converted = converted.split(String.fromCharCode(0xe100 + index)).join(word);
      });
      return converted;
    })
    .join("\n");
  return { text, keptLatin };
}

/**
 * Minimal decorator cleanup safe for clean PDF text layers (both Unicode and repaired Bijoy):
 * collapses long repeated separator runs (4+ dots/dashes/underscores) without touching real
 * numbers (phone numbers, memo numbers), copyright marks, ellipses (...), or English acronyms.
 */
function stripPdfDecorators(raw: string): string {
  return raw
    .replace(/(?:\s*[-–—_+=~*•·.]{4,}\s*)+/g, " ")
    .replace(/\s+([।,;:])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/**
 * True when tokens form a dashed/dotted leader Bengali hallucination (6+ mostly 1–3 char tokens
 * like "আশ পদ পদ পদ লও শেল আদ..." with zero 4+ letter Bengali words).
 */
export function isLeaderWordSoot(text: string): boolean {
  const clean = text.replace(/^\s*[০-৯0-9]{1,2}\s*[।.),]\s*/, "").trim();
  const tokens = clean.split(/\s+/).filter(Boolean);
  if (tokens.length < 6) return false;
  const longBangla = tokens.filter((t) => (t.match(/[\u0980-\u09FF]/g) ?? []).length >= 4).length;
  if (longBangla > 0) return false;
  const shortTokens = tokens.filter((t) => [...t.replace(/[,;।.:!?-]/g, "")].length <= 3).length;
  return shortTokens / tokens.length >= 0.82;
}

/**
 * Dotted fill-in leaders ("........" or "-------") and the marks a printed rule leaves behind in
 * OCR output are not words. This runs on OCR lines, leaving real phone/memo numbers and uppercase
 * acronyms intact while dropping repeated-dot/dash OCR crumbs.
 */
export function stripLeaders(raw: string): string {
  const preserveRealMemoTail = (match: string): string => {
    const cleanedBn = match.replace(/(.)\1{2,}|[এতশখ]{3,}/gu, "");
    return /[\u0980-\u09FF]{4,}/.test(cleanedBn) || /[০-৯0-9]{2,}[.,][০-৯0-9]{2,}[.,][০-৯0-9]{2,}/.test(match)
      ? match
      : "";
  };

  const text = raw
    .replace(/(?:\s*[-–—_+=~*•·.]{4,}\s*)+/g, " ")
    .replace(/^\s*[©®]\s*/g, "• ")
    .replace(/\s+([।,;:])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim()
    // A dotted leader that OCR reads as repeated identical digits (e.g. 00000, 22222) or 2+ digits with multiple dashes,
    // repeated short-digit clusters (e.g. "৩৩৩০০"), or a 4+ digit crumb followed by a short digit-dash tail.
    .replace(/[,:;\s–—-]*([০-৯0-9])\1{4,}[০-৯0-9\u0980-\u09FFa-z\s,;:.–—_\[\]()-]*$/u, preserveRealMemoTail)
    .replace(/(?<=[\u0980-\u09FF]{4,}[,.\s]+)(?:([০-৯0-9])\1{2,}[০-৯0-9]{1,8}|[০-৯0-9]{1,2}([০-৯0-9])\2{2,}[০-৯0-9]{0,5})$/u, "")
    .replace(/[,:;\s–—-]*[০-৯0-9]{2,}\s*[-\u2013\u2014:;,.]{2,}[০-৯0-9:;,.\s–—_\[\]()-]*$/u, preserveRealMemoTail)
    .replace(/(?<=[\u0980-\u09FF][,\s]+)[০-৯0-9]{4,}\s+[০-৯0-9]{1,2}\s*[-\u2013\u2014]{1,3}\s*[০-৯0-9]{1,2}[০-৯0-9\s,;:.–—_\[\]()-]*$/u, "")
    // Fill-in blanks in a sentence or at end of line often OCR as zero-dash sequences ("০--০-২ ২২") or trailing "--১:".
    .replace(/(?:\s+|^)[০-৯0-9]{1,2}\s*[-\u2013\u2014]{1,3}\s*[০-৯0-9]{1,2}(?:[-\u2013\u2014.\s]+[০-৯0-9]{1,3}){1,3}(?=\s|$)/gu, " ")
    .replace(/(?<=\S)[,\s]*[-\u2013\u2014]{2,}[০-৯0-9]{1,3}[:;.]?$/u, "")
    // 3x uniform-block reads can emit a long run of hyphens/dots, mixed short digits-and-এ/ত ("---১--০এ৩এ তত তত..."), or 8+ leader digits after punctuation.
    .replace(/(?<=\S)[,\s]*[-–—]{1,4}[০-৯0-9]{7,}[০-৯0-9\u0980-\u09FFa-z\s,;:.–—_\[\]()-]*$/u, preserveRealMemoTail)
    .replace(/(?<=\S)[,\s]*[-–—]{2,}[০-৯0-9\u0980-\u09FF\-–—]{1,8}\s+(?:[তএশখ]+\s*){2,}[০-৯0-9\u0980-\u09FFa-z\s,;:.–—_\[\]()-]*$/u, "")
    .replace(/(?<=\S)\s+(?:[০-৯0-9]\s*){8,}[\u0980-\u09FF0-9০-৯\s,;:.–—_\[\]()-]*$/u, preserveRealMemoTail)
    .replace(/(?<=\S)[,\s]*[-–—]{3,}[০-৯0-9a-z\u0980-\u09FF\s,;:.–—_\[\]()-]{1,32}$/u, preserveRealMemoTail)
    // Long repeated leader character runs (4+ of ত/এ/শ/খ) or multi-glyph wavy-line clusters (জজপতততজতজ) without eating real words.
    .replace(/(?<=\S)[,\s\-–—০-৯0-9]*(?:[\u0980-\u09FF০-৯]{0,4}(?:([তএশখ])\1{3,}|(?:[তএশখ]{1,3}\s+){3,}|[তপজআভএশখ]{7,}))(?:[তপজআভএশখ]{1,4}|\s+[\u0980-\u09FF০-৯]{1,3}){0,4}[\s,;:.–—_\[\]()-]*(?=\s|$)/gu, "")
    // Repeating single/short Bengali leader glyphs mixed with spaces or single ASCII/Bengali digits ("এ এএতএ তততততত", "১১১০০০১৬১ এ০এ...").
    .replace(/(?<=[\u0980-\u09FF][,\s]+)([০-৯]{3,}[\u0980-\u09FF০-৯\s\[\]()]{4,}|(?:[\u0980-\u09FF]{1,2}\s+){3,}[\u0980-\u09FF\s,;.]*)$/u, "")
    // A leader re-read again and again as one short token ("তত তত তত", "eee ee eee") is the same
    // leftover, whether it trails the line or ends it after a word.
    .replace(/(?:\s+([^\s]{1,4})(?:\s+\1){2,})[\s;.,:]*$/u, "")
    // A leader can also repeat one Bengali glyph at growing lengths ("ত তত ততততত তত").
    .replace(/(?:\s+([\u0980-\u09FF])\1{0,9}){3,}[\s;.,:!?।]*$/u, "")
    // The rest of a leader can come back as repeated-digit/letter crumbs after the last Bengali word.
    .replace(/,\s*(?:(?:([০-৯])\1{4,}|[০-৯]{1,4}[\u0980-\u09FF০-৯]{1,3})\s*)+$/u, (tail) =>
      /[\u0980-\u09FF]/.test(tail.replace(/[০-৯]/g, "")) ? "," : tail,
    )
    // Lowercase Latin/short-Bangla leader noise ("eee", "e-eeeee...", "eeeeeeeee eens") trailing a Bengali line.
    .replace(
      /(?<=[\u0980-\u09FF0-9০-৯][\u0980-\u09FF0-9০-৯\s,;:\-–—।]{12,})[,\s]+(?:(?:[a-z]{1,4}-)*[a-z]*([a-z])\1{2,}[a-z-]*(?:\s+[a-z\u0980-\u09FF০-৯-]{1,28}){0,8}|(?:[a-z]{1,28}\s+){2,}[a-z]{1,28}(?:\s+[\u0980-\u09FF০-৯]{1,3}){0,3})[:;\s.,]*$/u,
      "",
    )
    // Orphaned short smudge after sentence terminator on a numbered or Bengali entry ("২৬. অফিস কপি। রি" or "অফিস কপি। De ১").
    .replace(/^((?:[০-৯0-9]{1,3}[।.)]\s*|[\u0980-\u09FF]{3,}\s+).*?[।৷;])\s+(?:[\u0980-\u09FF]{1,2}|[A-Za-z]{1,4}\s+[০-৯0-9]{1,2}|[A-Za-z]{1,3})\s*$/u, "$1")
    .replace(/,\s+(?:[০-৯0-9]\s+){1,4}(?=[\u0980-\u09FF]{3,}[,;।৷]?\s*$)/gu, ", ")
    .replace(/(?<=[\u0980-\u09FF][\u0980-\u09FF\s,;:\-–—।]{12,})[,\s]+(?:[\u0980-\u09FF]{1,3}\s+){2,}[০-৯0-9]{2,5}$/u, "")
    .replace(/(?<=[\u0980-\u09FF][\u0980-\u09FF\s,;:\-–—।]{12,})[,\s]+[০-৯]{1,3}(?:\s+[a-z]{2,8})?[:;]?$/u, "")
    .replace(/^(\s*[০-৯0-9]{1,2}\s*[.)])\s*[.,;:।]+\s*/u, "$1 ")
    .replace(/,\s*;+$/u, ",")
    .replace(/\s*[+|_~^*=<>]+$/u, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  // Cutting one leftover can expose another ("…তত eee eee" hides the Bengali tail behind the
  // Latin one), so repeat until the line stops changing.
  let cleaned = text;
  for (let pass = 0; pass < 3; pass += 1) {
    const next = stripTrailingLatinCrumb(cleaned)
      .replace(/(?:\s+([^\s]{1,4})(?:\s+\1){2,})[\s;.,:]*$/u, "")
      .replace(/(?:\s+([\u0980-\u09FF])\1{0,9}){3,}[\s;.,:!?।]*$/u, "")
      .replace(/[ \t]{2,}/g, " ")
      .trim();
    if (next === cleaned) break;
    cleaned = next;
  }
  if (isLeaderWordSoot(cleaned) && !/^\s*[০-৯0-9]{1,2}\s*[।.),]\s*/.test(cleaned)) {
    return "";
  }
  const splitTail = /(?<=[\u0980-\u09FF]{4,}[,;।:]?)\s+((?:[^\s]{1,4}\s+){5,}[^\s]{1,4})\s*$/u.exec(cleaned);
  if (splitTail && isLeaderWordSoot(splitTail[1])) {
    return cleaned.slice(0, splitTail.index).trimEnd();
  }
  return cleaned;
}

/**
 * A Bengali line whose tail is nothing but lowercase Latin crumbs and digit-dash runs ("... কো-অর্ডিনেটর,
 * 22-22-22 eee ee eees;") has picked up the leader beside its words, not a word of its own.
 */
function stripTrailingLatinCrumb(text: string): string {
  if (!/[\u0980-\u09FF]/.test(text)) return text;
  const match =
    /(?<=[\u0980-\u09FF])[\s,;:.\-–—_!?।]*(?:[a-z]{1,4}|[0-9০-৯]{1,4})(?:[\s,;:.\-–—_!?।]+(?:[a-z]{1,4}|[0-9০-৯]{1,4}|[\u0980-\u09FF]{1,3}))*[\s,;:.\-–—_!?।]*$/u.exec(text);
  if (!match) return text;
  const words = match[0].match(/[a-z]{2,}/g) ?? [];
  const shortBengali = match[0].match(/[\u0980-\u09FF]{1,3}/g)?.length ?? 0;
  const hasDigitRun = /(\d)\1[-–—.](\d)\2/.test(match[0]);
  if (!hasDigitRun && words.length < 2 && shortBengali < 3) return text;
  const lead = /^[\s]*([,;:])/.exec(match[0])?.[1] ?? "";
  return `${text.slice(0, match.index).trimEnd()}${lead}`;
}

export function normalizeUnicodeText(raw: string): string {
  return raw
    .replace(/\u00A0/g, " ")
    .replace(/[\u00AD\u200B\uFEFF]/g, "")
    .replace(/ড\u09BC/g, "ড়")
    .replace(/ঢ\u09BC/g, "ঢ়")
    .replace(/য\u09BC/g, "য়")
    .replace(/\u09C7\u09BE/g, "\u09CB")
    .replace(/\u09C7\u09D7/g, "\u09CC")
    .replace(/[ \t]+/g, " ")
    .replace(/ +([।,;:!?])/g, "$1")
    .replace(/([।]) +/g, "$1 ")
    .normalize("NFC")
    .trim()
    .split("\n")
    .map(stripPdfDecorators)
    .join("\n");
}

/**
 * Decide whether a page's text layer is Unicode Bengali, legacy Bijoy/SutonnyMJ, or empty,
 * and repair legacy text.
 */
const MIXED_GLYPH = /^(?=.*[\u0980-\u09FF])(?=.*[A-Za-z0-9])[^\s]+$|^[£¥€₹][\d(]/;

/**
 * A layer that mixes scripts inside one word — `চ05`, `17)07)001117.00৬`, `£1)9` — is broken glyph
 * data, not prose: Bengali is never written with Latin letters or a currency sign inside a word.
 * Real URLs, e-mail addresses and plain English words are not counted.
 */
function countResidue(text: string): number {
  return text
    .split(/\s+/)
    .filter((token) => !/@|:\/\//.test(token) && MIXED_GLYPH.test(token)).length;
}

export function analyzeText(raw: string): AnalyzedText {
  const compact = raw.replace(/\s+/g, " ").trim();
  if (compact.length < 2) {
    return {
      text: "",
      source: "empty",
      quality: "empty",
      repaired: false,
      note: "কোনো লেখার স্তর নেই — স্ক্যান করা পাতা (OCR দরকার)",
    };
  }

  const bengali = countMatches(compact, BENGALI);
  const latin = countMatches(compact, LATIN);
  const markers = countMatches(compact, LEGACY_MARKERS);

  const residue = countResidue(compact);
  const words = compact.split(/\s+/).length;
  // Even a mostly-Bengali page is unusable when its words carry stray Latin letters and digits:
  // the reader gets `Ace!` and `BIA` where the paper had Bengali. Three such words on a page is
  // already corruption, and a re-read recovers them.
  const residueHeavy = residue >= 3 && residue / Math.max(1, words) >= 0.008;

  if (bengali >= 6 && (bengali >= latin * 0.25 || markers < 3) && !residueHeavy) {
    return { text: normalizeUnicodeText(raw), source: "unicode", quality: "clean", repaired: false };
  }

  if (residueHeavy && bengali >= 6) {
    return {
      text: "",
      source: "unicode",
      quality: "garbled",
      repaired: false,
      note: "লেখার স্তরে মিশ্র অক্ষর — পাতাটি আবার পড়া হবে",
    };
  }

  const looksEnglish = ENGLISH_STOPWORD.test(compact) || markers === 0 && countMatches(compact, /[aeiou]{2}|tion|ing\b|ment/gi) > latin * 0.12;
  // Accented Latin letters with no Bijoy punctuation at all is a European language, not an ANSI page.
  const hasAccentedLatin = /[\u00C0-\u024F]/.test(compact.replace(/[\u0980-\u09FF]/g, ""));
  const legacyLikely =
    markers >= 3 ||
    (markers >= 1 && latin >= 4) ||
    (bengali === 0 && latin >= 4 && latin === compact.replace(/[^A-Za-z]/g, "").length && !looksEnglish && !hasAccentedLatin);

  // A PDF printed with a broken font table stores one glyph per letter: Latin-looking, punctuation
  // dense, and not English. Measured on a real ministry scan: 0.33 symbols per letter against ~0.03
  // for English prose. Repairing such a layer would invent Bengali letters, so the page goes to OCR.
  const letters = compact.replace(/[^A-Za-z]/g, "").length;
  const symbols = compact.replace(/[\p{L}\p{N}\s]/gu, "").length;
  if (bengali === 0 && letters >= 40 && symbols / letters > 0.12 && !looksEnglish) {
    return {
      text: "",
      source: "unicode",
      quality: "garbled",
      repaired: false,
      note: "লেখার স্তরটি অর্থহীন গ্লিফ — পাতাটি OCR দিয়ে আবার পড়া হবে",
    };
  }

  if (legacyLikely) {
    const mixed = convertMixedBijoy(raw);
    const converted = mixed.text;
    const repairedBengali = countMatches(converted, BENGALI);
    // A real Bijoy page turns almost all of its Latin glyphs into Bengali; anything less is prose
    // that only looked legacy (English with accents, legal references, URLs). Lines kept as English
    // on purpose are not counted as unconverted.
    const convertibleLatin = latin - mixed.keptLatin;
    if (repairedBengali >= 6 && repairedBengali >= convertibleLatin * 0.5) {
      const text = normalizeUnicodeText(converted);
      // Shaped Bengali is not the same as Bengali words: a layer that was never words stays
      // unreadable after a Bijoy repair, and must go to OCR instead of into the Word file.
      if (scoreBengali(text).garbled) {
        return {
          text: "",
          source: "unicode",
          quality: "garbled",
          repaired: false,
          note: "লেখার স্তরটি অর্থহীন গ্লিফ — পাতাটি OCR দিয়ে আবার পড়া হবে",
        };
      }
      return {
        text,
        source: "bijoy",
        quality: "repaired",
        repaired: true,
        note: "SutonnyMJ/ANSI গ্লিফ ইউনিকোডে মেরামত করা হয়েছে",
      };
    }
  }

  const passthrough = normalizeUnicodeText(raw);
  if (residueHeavy || scoreBengali(passthrough).garbled) {
    return {
      text: "",
      source: "unicode",
      quality: "garbled",
      repaired: false,
      note: "লেখার স্তরটি অর্থহীন গ্লিফ — পাতাটি OCR দিয়ে আবার পড়া হবে",
    };
  }
  return { text: passthrough, source: "unicode", quality: "clean", repaired: false };
}
