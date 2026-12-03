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

function convertMixedBijoy(raw: string): { text: string; keptLatin: number } {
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
 * Dotted fill-in leaders ("........" or "-------") and the marks a printed rule leaves behind are not
 * words. This is the cleanup that keeps them out of the Word file, and it is safe for PDF text too:
 * a run of three or more separators never appears inside a sentence.
 */
export function stripLeaders(raw: string): string {
  return raw
    .replace(/(?:\s*[-–—_+=~*•·.]{3,}\s*)+/g, " ")
    .replace(/[©®]/g, "•")
    .replace(/\s+([।,;:])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function normalizeUnicodeText(raw: string): string {
  return raw
    .replace(/\u00A0/g, " ")
    .replace(/[\u00AD\u200B\uFEFF]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ +([।,;:!?])/g, "$1")
    .replace(/([।]) +/g, "$1 ")
    .normalize("NFC")
    .trim()
    .split("\n")
    .map(stripLeaders)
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

  if (bengali >= 6 && bengali >= latin * 0.25 && !residueHeavy) {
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
