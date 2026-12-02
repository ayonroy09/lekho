export type Finding = { rule: string; message: string; excerpt: string; index: number; fix?: string };

const BENGALI_LETTER = /[\u0985-\u09B9\u09CE\u09DC-\u09DF]/;
const VOWEL_SIGN = /[\u09BE-\u09CD\u09D7\u09E2\u09E3]/;

/**
 * Rule-based checks, not a dictionary: every rule here is a sequence Unicode Bengali cannot legally
 * produce, so a hit is a real defect from a bad conversion rather than a spelling opinion.
 */
export function checkText(text: string): Finding[] {
  const findings: Finding[] = [];
  const push = (rule: string, message: string, index: number, length = 12, fix?: string) => {
    const start = Math.max(0, index - 8);
    findings.push({ rule, message, index, excerpt: text.slice(start, index + length), fix });
  };

  const wordStart = /(^|[\s"'“”‘’(\[—–-])([েৈোৌ])/g;
  for (const match of text.matchAll(wordStart)) {
    push("vowel-sign", "স্বরবর্ণের চিহ্ন (ে/ৈ/ো/ৌ) শব্দের শুরুতে বসেছে — ব্যঞ্জনের পরে বসা উচিত", match.index ?? 0);
  }

  for (const match of text.matchAll(/\u09CD(?=[\s.,।;:!?]|$)/g)) {
    push("hasanta", "হসন্ত (্) শব্দের শেষে একা পড়ে আছে", match.index ?? 0);
  }

  for (const match of text.matchAll(/[\u200C\u200D](?!\u09CD)/g)) {
    push("zero-width", "অকারণ জিরো-উইথ ক্যারেক্টার (ZWNJ/ZWJ) — যুক্তাক্ষর ভাঙতে পারে", match.index ?? 0);
  }

  for (const match of text.matchAll(/([A-Za-z])([\u0980-\u09FF])|([\u0980-\u09FF])([A-Za-z])/g)) {
    push("mixed-script", "বাংলা ও ইংরেজি অক্ষর একই শব্দে মিশে আছে", match.index ?? 0);
  }

  for (const match of text.matchAll(/[ \t]{2,}/g)) {
    push("spacing", "একাধিক ফাঁকা জায়গা", match.index ?? 0, 4, " ");
  }

  for (const match of text.matchAll(/[ \t]+([।,;:!?])/g)) {
    push("spacing", "যতিচিহ্নের আগে ফাঁকা জায়গা", match.index ?? 0, 4, "$1");
  }

  for (const match of text.matchAll(/([\u0980-\u09FF])\1{2,}/g)) {
    push("repeat", "একই অক্ষর পরপর তিনবার — হয়তো ভুল টাইপ", match.index ?? 0);
  }

  for (const match of text.matchAll(/\u09CD([\u0980-\u09FF])\u09CD/g)) {
    push("conjunct", "দুটি হসন্ত পরস্পরের খুব কাছে — যুক্তাক্ষর ঠিক আছে কিনা দেখুন", match.index ?? 0);
  }

  return findings.sort((left, right) => left.index - right.index);
}

export function applySafeFixes(text: string): string {
  return text
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+([।,;:!?])/g, "$1")
    .replace(/[\u200C\u200D](?!\u09CD)/g, "")
    .replace(/\u09CD(?=[\s.,।;:!?]|$)/g, "");
}

export type TextStats = {
  characters: number;
  charactersNoSpace: number;
  words: number;
  sentences: number;
  paragraphs: number;
  banglaRatio: number;
};

export function textStats(text: string): TextStats {
  const characters = [...text].length;
  const charactersNoSpace = [...text.replace(/\s/g, "")].length;
  const bangla = [...text].filter((char) => BENGALI_LETTER.test(char) || VOWEL_SIGN.test(char)).length;
  return {
    characters,
    charactersNoSpace,
    words: text.split(/\s+/).filter(Boolean).length,
    sentences: (text.match(/[।.!?]+/g) ?? []).length,
    paragraphs: text.split(/\n{1,}/).filter((line) => line.trim()).length,
    banglaRatio: charactersNoSpace ? Math.round((bangla / charactersNoSpace) * 100) : 0,
  };
}
