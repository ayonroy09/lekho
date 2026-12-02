/**
 * Bengali text plausibility.
 *
 * PDFs produced by Bijoy/SutonnyMJ-era software often carry a text layer that is not a
 * character stream but a pile of glyph codes. Repairing such a layer produces Bengali
 * *shaped* characters that are not Bengali words ("লফস ংং?ঊ"), which reads as gibberish in
 * Word. The test here answers one question: could this be a sentence somebody wrote?
 *
 * Two signals, both cheap and language-level rather than script-level:
 * - function words: real Bengali prose repeats এই, এবং, করে, থেকে, জন্য ... ; glyph soup does not.
 * - sign placement: a vowel sign or hasanta can never start a word or follow another sign.
 *
 * Word list derived from stopwords-iso/stopwords-bn (MIT), trimmed to words that survive
 * spelling variation; see CREDITS.md.
 */

const FUNCTION_WORDS = new Set([
  "এই", "এবং", "একটি", "একটা", "এখন", "এখানে", "এসব", "এটি", "এতে", "এবং",
  "ও", "তবে", "তার", "তিনি", "তারা", "তাই", "থেকে", "জন্য", "করে", "করা",
  "করা", "কিন্তু", "বা", "ব্যবহার", "হয়", "হবে", "হয়েছে", "হলো", "নেই",
  "না", "নি", "আর", "আছে", "ছিল", "যে", "যা", "যদি", "সাথে", "মধ্যে",
  "পরে", "আগে", "উপর", "নিচে", "সব", "শুধু", "আবার", "কিছু", "কোনো",
  "প্রতি", "সেই", "এই", "একই", "নয়", "কেন", "কিভাবে", "কোথায়", "কখন",
  "সরকার", "বাংলাদেশ", "বাংলা", "বিষয়", "কাজ", "সময়", "ব্যক্তি", "অনুযায়ী",
  "সম্পর্কে", "ক্ষেত্রে", "বলেন", "বলেছেন", "জানান", "জানিয়েছেন", "করেন",
  "করেছেন", "করবে", "হয়নি", "হয়তো", "উচিত", "প্রয়োজন", "অনেক", "সকল",
  "আমরা", "আমি", "আপনি", "তুমি", "সে", "তাকে", "আমার", "আপনার", "আমাদের",
  "নম্বর", "তারিখ", "নাম", "পাতা", "অধ্যায়", "ধারা", "বিভাগ", "অধিদপ্তর",
]);

const BENGALI = /[\u0980-\u09FF]/g;
const LATIN = /[A-Za-z]/g;
/** Vowel signs, hasanta, nukta and the like: marks that only make sense after a consonant. */
const SIGN = /[\u09BC\u09BE-\u09CD\u09D7\u09E1-\u09E3]/;
const LETTER = /[\u0980-\u09FF]/;

export type Plausibility = {
  /** Share of function-word hits among Bengali words, 0 for text with no Bengali at all. */
  functionWords: number;
  /** Share of signs sitting where no sign can sit. Garbage runs high, real text near zero. */
  badSigns: number;
  bengali: number;
  latin: number;
  /** True when the text should be treated as a broken layer rather than as prose. */
  garbled: boolean;
};

export function scoreBengali(text: string): Plausibility {
  const bengali = (text.match(BENGALI) ?? []).length;
  const latin = (text.match(LATIN) ?? []).length;
  const words = text.split(/[\s।,;:!?()"'“”‘’/\\|[\]{}<>–—-]+/).filter((word) => LETTER.test(word));
  let known = 0;
  for (const word of words) if (FUNCTION_WORDS.has(word)) known += 1;

  let signs = 0;
  let bad = 0;
  for (const word of words) {
    let previous = "";
    for (const char of word) {
      if (SIGN.test(char)) {
        signs += 1;
        if (previous === "" || SIGN.test(previous)) bad += 1;
      }
      previous = char;
    }
  }

  const functionWords = words.length === 0 ? 0 : known / words.length;
  const badSigns = signs === 0 ? 0 : bad / signs;
  const garbled =
    bengali > 0 && words.length >= 12 && (badSigns > 0.2 || (functionWords < 0.02 && bengali / Math.max(1, latin) > 0.5));

  return {
    functionWords: Number(functionWords.toFixed(3)),
    badSigns: Number(badSigns.toFixed(3)),
    bengali,
    latin,
    garbled,
  };
}

/** Cheap yes/no for call sites that only need the verdict. */
export function isGarbledBengali(text: string): boolean {
  return scoreBengali(text).garbled;
}
