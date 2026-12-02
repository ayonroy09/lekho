import type { PageQuality, TextSource } from "@/lib/types";
import { convertBijoy } from "./bijoy";

const BENGALI = /[\u0980-\u09FF]/g;
const LATIN = /[A-Za-z]/g;
const LEGACY_MARKERS = /[¡-ÿ¤§¨©ª¬®°±²³´µ¶·¸¹º»¼½¾¿À-ÿ]/g;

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

export function normalizeUnicodeText(raw: string): string {
  return raw
    .replace(/\u00A0/g, " ")
    .replace(/[\u00AD\u200B\uFEFF]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ +([।,;:!?])/g, "$1")
    .replace(/([।]) +/g, "$1 ")
    .normalize("NFC")
    .trim();
}

/**
 * Decide whether a page's text layer is Unicode Bengali, legacy Bijoy/SutonnyMJ, or empty,
 * and repair legacy text.
 */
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

  if (bengali >= 6 && bengali >= latin * 0.25) {
    return { text: normalizeUnicodeText(raw), source: "unicode", quality: "clean", repaired: false };
  }

  if (markers >= 2 || (bengali === 0 && latin >= 4)) {
    const latinWords = compact.match(LATIN_WORD) ?? [];
    const protectedWords = latinWords.filter((word) => /[A-Z]{2,}|[a-z]{2,}[A-Z]/.test(word));
    let working = raw;
    const stash: string[] = [];
    for (const word of protectedWords) {
      working = working.split(word).join(`\uE200${stash.length}\uE201`);
      stash.push(word);
    }
    let converted = convertBijoy(working);
    stash.forEach((word, index) => {
      converted = converted.split(`\uE200${index}\uE201`).join(word);
    });
    const repairedBengali = countMatches(converted, BENGALI);
    if (repairedBengali >= 6) {
      return {
        text: normalizeUnicodeText(converted),
        source: "bijoy",
        quality: "repaired",
        repaired: true,
        note: "SutonnyMJ/ANSI গ্লিফ ইউনিকোডে মেরামত করা হয়েছে",
      };
    }
  }

  return { text: normalizeUnicodeText(raw), source: "unicode", quality: "clean", repaired: false };
}
