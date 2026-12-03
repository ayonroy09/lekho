/**
 * Small, dependency-free Bengali helpers drawn from the tools listed in banglakit/awesome-bangla:
 * Avro-style phonetic typing, a rule-based stemmer, a stopword list and numeral conversion.
 */

type Token = { latin: string; bangla: string; kind: "consonant" | "vowel" | "sign" | "digit"; kar?: string };

const TOKENS: Token[] = [
  // Consonants, longest first.
  ...([
    ["chh", "ছ"],
    ["Chh", "ছ"],
    ["kh", "খ"],
    ["gh", "ঘ"],
    ["ch", "চ"],
    ["Ch", "চ"],
    ["jh", "ঝ"],
    ["Th", "ঠ"],
    ["Dh", "ঢ"],
    ["th", "থ"],
    ["dh", "ধ"],
    ["ph", "ফ"],
    ["bh", "ভ"],
    ["sh", "শ"],
    ["Sh", "শ"],
    ["ng", "ং"],
    ["T", "ট"],
    ["D", "ড"],
    ["N", "ণ"],
    ["R", "ড়"],
    ["k", "ক"],
    ["g", "গ"],
    ["j", "জ"],
    ["t", "ত"],
    ["d", "দ"],
    ["n", "ন"],
    ["p", "প"],
    ["f", "ফ"],
    ["b", "ব"],
    ["v", "ভ"],
    ["m", "ম"],
    ["z", "য"],
    ["r", "র"],
    ["l", "ল"],
    ["s", "স"],
    ["h", "হ"],
    ["c", "চ"],
    ["q", "ক"],
    ["y", "য়"],
  ] as Array<[string, string]>).map(([latin, bangla]) => ({
    latin,
    bangla,
    kind: (latin === "ng" ? "sign" : "consonant") as Token["kind"],
  })),
  // Vowels: the first form is word-initial, the second attaches to a consonant.
  ...([
    ["aa", "আ", "া"],
    ["ee", "ঈ", "ী"],
    ["ii", "ঈ", "ী"],
    ["oo", "ঊ", "ূ"],
    ["uu", "ঊ", "ূ"],
    ["oi", "ঐ", "ৈ"],
    ["ou", "ঔ", "ৌ"],
    ["a", "আ", "া"],
    ["i", "ই", "ি"],
    ["u", "উ", "ু"],
    ["e", "এ", "ে"],
    ["o", "ও", "ো"],
  ] as Array<[string, string, string]>).map(([latin, standalone, kar]) => ({
    latin,
    bangla: standalone,
    kind: "vowel" as const,
    kar,
  })),
  ..."0123456789".split("").map((digit, index) => ({
    latin: digit,
    bangla: "০১২৩৪৫৬৭৮৯"[index],
    kind: "digit" as const,
  })),
];

const VOWEL_KAR = new Map(
  ([
    ["aa", "া"],
    ["ee", "ী"],
    ["ii", "ী"],
    ["oo", "ূ"],
    ["uu", "ূ"],
    ["oi", "ৈ"],
    ["ou", "ৌ"],
    ["a", "া"],
    ["i", "ি"],
    ["u", "ু"],
    ["e", "ে"],
    ["o", "ো"],
  ] as Array<[string, string]>),
);

/** Avro-style Roman input to Bengali: `ami` → আমি, `bangla` → বাংলা. */
export function transliterate(source: string): string {
  let out = "";
  let afterConsonant = false;
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    const token = TOKENS.find((item) => source.startsWith(item.latin, index));
    if (!token) {
      out += char;
      afterConsonant = false;
      index += 1;
      continue;
    }
    if (token.kind === "consonant") {
      if (afterConsonant) out += "্";
      out += token.bangla;
      afterConsonant = true;
    } else if (token.kind === "vowel") {
      const kar = VOWEL_KAR.get(token.latin);
      out += afterConsonant && kar ? kar : token.bangla;
      afterConsonant = false;
    } else {
      out += token.bangla;
      afterConsonant = false;
    }
    index += token.latin.length;
  }
  return out;
}

const SUFFIXES = [
  "গুলোকে",
  "গুলোর",
  "গুলো",
  "গুলিতে",
  "গুলি",
  "দেরকে",
  "দের",
  "তেই",
  "তেও",
  "টিকে",
  "টির",
  "টি",
  "টার",
  "টা",
  "ের",
  "কে",
  "তে",
  "রা",
  "ই",
  "ও",
  "ে",
  "র",
].sort((left, right) => right.length - left.length);

/** Rule-based stemmer: strips one common inflection, never below two letters. */
export function stem(word: string): string {
  for (const suffix of SUFFIXES) {
    if (word.length - suffix.length >= 2 && word.endsWith(suffix)) {
      return word.slice(0, word.length - suffix.length);
    }
  }
  return word;
}

/** Common Bengali function words (stopwords-iso style, trimmed to the frequent ones). */
export const STOPWORDS = new Set([
  "এবং",
  "বা",
  "কিন্তু",
  "তবে",
  "যে",
  "যা",
  "এই",
  "সেই",
  "তিনি",
  "তারা",
  "আমি",
  "আমরা",
  "তুমি",
  "আপনি",
  "হয়",
  "হবে",
  "হয়েছে",
  "ছিল",
  "করে",
  "করা",
  "করতে",
  "থেকে",
  "জন্য",
  "সঙ্গে",
  "সাথে",
  "না",
  "নেই",
  "আছে",
  "একটি",
  "এক",
  "দুই",
  "এর",
  "ও",
  "পর",
  "আর",
  "তার",
  "তাকে",
  "এখন",
  "তখন",
  "কেন",
  "কী",
  "কি",
]);

/** Stopword counts, most frequent first, for a pasted passage. */
export function stopwordCounts(text: string): Array<{ word: string; count: number }> {
  const counts = new Map<string, number>();
  for (const raw of text.split(/[\s,;।!?"'“”‘’()]+/)) {
    const word = raw.trim();
    if (STOPWORDS.has(word)) counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([word, count]) => ({ word, count }))
    .sort((left, right) => right.count - left.count);
}

const BANGLA_DIGITS = "০১২৩৪৫৬৭৮৯";

export function toBanglaDigits(text: string): string {
  return text.replace(/[0-9]/g, (digit) => BANGLA_DIGITS[Number(digit)]);
}

export function toAsciiDigits(text: string): string {
  return text.replace(/[০-৯]/g, (digit) => String(BANGLA_DIGITS.indexOf(digit)));
}
