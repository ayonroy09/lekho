import { KNOWN_WORDS, LEXICON } from "./lexicon";

export type IssueKind = "orthography" | "spelling" | "punctuation" | "number" | "repeat";

/**
 * One thing worth changing in a text. `index`/`length` point at the exact slice, so the same
 * issue can be accepted or rejected later without asking the user to find the spot by hand.
 * `after` is null when the check can only advise — the fix depends on what the author meant.
 */
export type Issue = {
  kind: IssueKind;
  rule: string;
  message: string;
  index: number;
  length: number;
  before: string;
  after: string | null;
  /** True when applying the fix cannot change the meaning of a word. */
  safe: boolean;
  note?: string;
};

const LETTER = "\u0985-\u09B9\u09CE\u09DC-\u09DF";
/** Independent vowels, consonants, signs and hasanta — the Bengali block minus digits and marks. */
const WORD_CHARS = "\u0981-\u0983\u0985-\u09B9\u09BC-\u09CD\u09CE\u09D7\u09DC-\u09DF\u09E2\u09E3";
const WORD = new RegExp(`[${WORD_CHARS}]+`, "g");
const BENGALI = new RegExp(`[${LETTER}]`);
const HAS_ZERO_WIDTH = /[\u200B-\u200D\uFEFF]/;
const IS_LETTER = new RegExp(`^[${LETTER}]$`);
const LATIN = /[A-Za-z]/;
const ZERO_WIDTH = /[\u200B-\u200D\uFEFF]/g;

const MONTHS = [
  "জানুয়ারি",
  "ফেব্রুয়ারি",
  "মার্চ",
  "এপ্রিল",
  "মে",
  "জুন",
  "জুলাই",
  "আগস্ট",
  "সেপ্টেম্বর",
  "অক্টোবর",
  "নভেম্বর",
  "ডিসেম্বর",
];

const BENGALI_DIGITS = "০১২৩৪৫৬৭৮৯";

export function toBengaliDigits(value: string): string {
  return value.replace(/[0-9]/g, (digit) => BENGALI_DIGITS[Number(digit)]);
}

export function toAsciiDigits(value: string): string {
  return value.replace(/[০-৯]/g, (digit) => String(BENGALI_DIGITS.indexOf(digit)));
}

/** Suffixes people glue onto a stem; a one-letter difference there is grammar, not a typo. */
const INFLECTIONS = ["ের", "ে", "র", "রা", "কে", "তে", "টার", "টা", "টি", "টির", "গুলোর", "গুলো", "দের", "য়", "ই"];

function looksInflected(word: string, stem: string): boolean {
  return INFLECTIONS.some((suffix) => word === stem + suffix);
}

const SIGNS = "\u09BE-\u09CD\u09D7\u09E2\u09E3";
const CONFUSABLE = ["নণ", "শস", "শষ", "সষ", "িী", "ুূ", "ডড়", "়", "বভ", "লন", "জয"];

function isConfusable(a: string, b: string): boolean {
  if (a === b) return true;
  return CONFUSABLE.some((pair) => pair.includes(a) && pair.includes(b) && a !== b);
}

/**
 * True when two words differ only by edits a keyboard makes by accident: a confused letter, or a
 * stray vowel sign. ঢাকা and টাকা are two different words, so that pair is rejected.
 */
function isTypoPair(word: string, candidate: string): boolean {
  const shorter = word.length <= candidate.length ? word : candidate;
  const longer = shorter === word ? candidate : word;
  if (longer.length - shorter.length > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < shorter.length && j < longer.length) {
    if (shorter[i] === longer[j]) {
      i += 1;
      j += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (longer.length > shorter.length) {
      if (!new RegExp(`[${SIGNS}]`).test(longer[j])) return false;
      j += 1;
    } else if (shorter.length > longer.length) {
      if (!new RegExp(`[${SIGNS}]`).test(shorter[i])) return false;
      i += 1;
    } else {
      if (!isConfusable(shorter[i], longer[j])) return false;
      i += 1;
      j += 1;
    }
  }
  return edits <= 1 && word[0] === candidate[0];
}

/**
 * Nearest known words for a token nobody recognises. Suggestions stay advisory: a distance of one
 * character is not proof the author meant the other word.
 */
export function suggestWords(word: string, limit = 3): string[] {
  if (BENGALI.test(word) === false || word.length < 4) return [];
  const found: string[] = [];
  for (const candidate of KNOWN_WORDS) {
    if (candidate === word) continue;
    if (Math.abs(candidate.length - word.length) > 1) continue;
    if (looksInflected(word, candidate) || looksInflected(candidate, word)) continue;
    if (!isTypoPair(word, candidate)) continue;
    found.push(candidate);
  }
  found.sort((a, b) => a.localeCompare(b, "bn"));
  return found.slice(0, limit);
}

function lineBounds(text: string, index: number): [number, number] {
  const start = text.lastIndexOf("\n", index - 1) + 1;
  const end = text.indexOf("\n", index);
  return [start, end === -1 ? text.length : end];
}

/** Collects every issue, then drops the ones whose slice another issue already covers. */
function collect(issues: Issue[]): Issue[] {
  const sorted = [...issues].sort((a, b) => a.index - b.index || b.length - a.length);
  const kept: Issue[] = [];
  for (const issue of sorted) {
    if (issue.length <= 0) continue;
    const overlaps = kept.some(
      (other) => issue.index < other.index + other.length && other.index < issue.index + issue.length,
    );
    if (!overlaps) kept.push(issue);
  }
  return kept;
}

export function proofread(text: string): Issue[] {
  const issues: Issue[] = [];

  // A vowel sign can only follow a consonant: "িক" is really "কি" typed in glyph order.
  // The look-behind keeps real words such as "বিভিন্ন" out of it.
  for (const match of text.matchAll(new RegExp(`ি((?:[${LETTER}]\\u09CD)*[${LETTER}])`, "g"))) {
    const previous = text[match.index - 1] ?? "";
    if (IS_LETTER.test(previous) || previous === "\u09CD") continue;
    issues.push({
      kind: "orthography",
      rule: "pre-kar",
      message: "কার অক্ষরের আগে বসে গেছে (গ্লিফ ক্রমে টাইপ করা লেখায় সাধারণ ত্রুটি)।",
      index: match.index,
      length: match[0].length,
      before: match[0],
      after: `${match[1]}ি`,
      safe: true,
    });
  }

  for (const match of text.matchAll(/(^|[\s"'“”‘’(\[—–-])([াীুূৃেৈোৌ])/g)) {
    issues.push({
      kind: "orthography",
      rule: "vowel-sign",
      message: "শব্দের শুরুতে কার বসে গেছে — আগের অক্ষরটি সম্ভবত হারানো গেছে।",
      index: match.index + match[1].length,
      length: 1,
      before: match[2],
      after: null,
      safe: false,
    });
  }

  for (const match of text.matchAll(/\u09CD(?=[\s.,।;:!?]|$)/g)) {
    issues.push({
      kind: "orthography",
      rule: "hasanta",
      message: "হসন্ত ঝুলে আছে — পরে কোনো ব্যঞ্জন নেই।",
      index: match.index,
      length: 1,
      before: "\u09CD",
      after: "",
      safe: true,
    });
  }

  for (const match of text.matchAll(ZERO_WIDTH)) {
    issues.push({
      kind: "orthography",
      rule: "zero-width",
      message: "অদৃশ্য জোড়/ভাঙা চিহ্ন (ZWNJ/ZWJ) লেখায় ঢুকে গেছে।",
      index: match.index,
      length: match[0].length,
      before: match[0],
      after: "",
      safe: true,
    });
  }

  for (const match of text.matchAll(/[A-Za-z][\u0980-\u09FF]|[\u0980-\u09FF][A-Za-z]/g)) {
    issues.push({
      kind: "orthography",
      rule: "mixed-script",
      message: "ল্যাটিন ও বাংলা অক্ষর একই শব্দে মিশে গেছে।",
      index: match.index,
      length: match[0].length,
      before: match[0],
      after: null,
      safe: false,
    });
  }

  for (const match of text.matchAll(new RegExp(`([${LETTER}])\\1{2,}`, "g"))) {
    issues.push({
      kind: "spelling",
      rule: "repeated-letter",
      message: "একই অক্ষর তিনবার বা তার বেশি — টাইপে আটকে যাওয়া কিবোর্ড হতে পারে।",
      index: match.index,
      length: match[0].length,
      before: match[0],
      after: `${match[1]}${match[1]}`,
      safe: false,
    });
  }

  for (const match of text.matchAll(new RegExp(`(^|[\\s])([${WORD_CHARS}]{2,})(\\s+)\\2(?=$|[\\s।,;:!?)"'“”‘’—–-])`, "g"))) {
    const word = match[2];
    const index = match.index + match[1].length;
    issues.push({
      kind: "repeat",
      rule: "repeated-word",
      message: `“${word}” পরপর দুইবার এসেছে।`,
      index,
      length: word.length + (match[3] ?? " ").length + word.length,
      before: `${word}${match[3]}${word}`,
      after: word,
      safe: true,
    });
  }

  for (const match of text.matchAll(/[ \t]{2,}/g)) {
    issues.push({
      kind: "punctuation",
      rule: "double-space",
      message: "একাধিক ফাঁকা জায়গা।",
      index: match.index,
      length: match[0].length,
      before: match[0],
      after: " ",
      safe: true,
    });
  }

  for (const match of text.matchAll(/[ \t]+([।,;:!?])/g)) {
    issues.push({
      kind: "punctuation",
      rule: "space-before-punctuation",
      message: "যতিচিহ্নের আগে ফাঁকা জায়গা।",
      index: match.index,
      length: match[0].length,
      before: match[0],
      after: match[1],
      safe: true,
    });
  }

  for (const match of text.matchAll(new RegExp(`।(?=[${LETTER}])`, "g"))) {
    issues.push({
      kind: "punctuation",
      rule: "danda-spacing",
      message: "দাঁড়ির পরে ফাঁকা জায়গা নেই।",
      index: match.index,
      length: 1,
      before: "।",
      after: "। ",
      safe: true,
    });
  }

  for (const match of text.matchAll(new RegExp(`।\\s*।(?=\\s*[${LETTER}])`, "g"))) {
    issues.push({
      kind: "punctuation",
      rule: "double-danda",
      message: "দুইবার দাঁড়ি — বাক্যের মাঝে একটিই যথেষ্ট।",
      index: match.index,
      length: match[0].length,
      before: match[0],
      after: "।",
      safe: false,
    });
  }

  for (const match of text.matchAll(/,{2,}|;{2,}|:{2,}/g)) {
    issues.push({
      kind: "punctuation",
      rule: "doubled-mark",
      message: "একই যতিচিহ্ন পরপর।",
      index: match.index,
      length: match[0].length,
      before: match[0],
      after: match[0][0],
      safe: true,
    });
  }

  for (const match of text.matchAll(/\.\.(?!\.)/g)) {
    issues.push({
      kind: "punctuation",
      rule: "latin-full-stop",
      message: "বাংলা লেখায় ইংরেজি ফুলস্টপ; বাক্য শেষে দাঁড়ি (।) চলে।",
      index: match.index,
      length: match[0].length,
      before: match[0],
      after: "।",
      safe: false,
    });
  }

  for (const match of text.matchAll(new RegExp(`,(?=[${LETTER}])`, "g"))) {
    issues.push({
      kind: "punctuation",
      rule: "comma-spacing",
      message: "কমার পরে ফাঁকা জায়গা নেই।",
      index: match.index,
      length: 1,
      before: ",",
      after: ", ",
      safe: true,
    });
  }

  // Dates before the generic numeral rule so dd/mm/yyyy is read as a date, not raw digits.
  for (const match of text.matchAll(/\b([0-9০-৯]{1,2})[/-]([0-9০-৯]{1,2})[/-]([0-9০-৯]{4})\b/g)) {
    const day = Number(toAsciiDigits(match[1]));
    const month = Number(toAsciiDigits(match[2]));
    const year = Number(toAsciiDigits(match[3]));
    if (day < 1 || day > 31 || month < 1 || month > 12) continue;
    issues.push({
      kind: "number",
      rule: "numeric-date",
      message: "সংখ্যায় লেখা তারিখ — বাংলায় লিখলে পড়তে সহজ (দিন/মাস/বছর ধরে)।",
      index: match.index,
      length: match[0].length,
      before: match[0],
      after: `${toBengaliDigits(String(day))} ${toBengaliDigits(MONTHS[month - 1] ?? "")} ${toBengaliDigits(String(year))}`,
      safe: false,
    });
  }

  for (const match of text.matchAll(/\b([0-9০-৯]{1,2})\.([0-9০-৯]{2})\s*(টা|মিনিট|ঘণ্টা)/g)) {
    const hour = Number(toAsciiDigits(match[1]));
    const minute = Number(toAsciiDigits(match[2]));
    if (hour > 23 || minute > 59) continue;
    issues.push({
      kind: "number",
      rule: "time",
      message: "সময় লিখতে দুই বিন্দু (:) ব্যবহার করুন।",
      index: match.index,
      length: match[0].length,
      before: match[0],
      after: `${toBengaliDigits(match[1])}:${toBengaliDigits(match[2])} ${match[3]}`,
      safe: false,
    });
  }

  for (const match of text.matchAll(/[0-9]+/g)) {
    const index = match.index;
    const before = text[index - 1] ?? "";
    const after = text[index + match[0].length] ?? "";
    if (LATIN.test(before) || LATIN.test(after)) continue;
    const [start, end] = lineBounds(text, index);
    const line = text.slice(start, end);
    if (!BENGALI.test(line)) continue;
    // Reference lines such as "BG.00,0000,008" are identifiers, not Bengali prose.
    const bangla = (line.match(new RegExp(`[${LETTER}]`, "g")) ?? []).length;
    const latin = (line.match(/[A-Za-z]/g) ?? []).length;
    if (bangla <= latin) continue;
    issues.push({
      kind: "number",
      rule: "ascii-numeral",
      message: "বাংলা লেখার মধ্যে ইংরেজি সংখ্যা।",
      index,
      length: match[0].length,
      before: match[0],
      after: toBengaliDigits(match[0]),
      safe: true,
    });
  }

  for (const entry of LEXICON) {
    if (entry.wrong === entry.right) continue;
    const pattern = new RegExp(`(?<![${WORD_CHARS}])${entry.wrong}(?![${WORD_CHARS}])`, "g");
    for (const match of text.matchAll(pattern)) {
      issues.push({
        kind: "spelling",
        rule: "lexicon",
        message: `বানান: “${entry.wrong}” নয়, “${entry.right}”।`,
        index: match.index,
        length: match[0].length,
        before: entry.wrong,
        after: entry.right,
        safe: true,
        note: entry.note,
      });
    }
  }

  for (const match of text.matchAll(WORD)) {
    const token = match[0];
    if (/[\u09E6-\u09EF]/.test(token) || HAS_ZERO_WIDTH.test(token)) continue;
    if (KNOWN_WORDS.has(token)) continue;
    if (LEXICON.some((entry) => entry.wrong === token)) continue;
    const suggestions = suggestWords(token);
    if (suggestions.length === 0) continue;
    issues.push({
      kind: "spelling",
      rule: "suggestion",
      message: `“${token}” শব্দটি অভিধানে নেই। সম্ভবত “${suggestions[0]}”।`,
      index: match.index,
      length: token.length,
      before: token,
      after: suggestions[0],
      safe: false,
      note: suggestions.slice(1).join(", "),
    });
  }

  return collect(issues);
}

export function issueStats(issues: Issue[]): Record<IssueKind, number> {
  const counts: Record<IssueKind, number> = {
    orthography: 0,
    spelling: 0,
    punctuation: 0,
    number: 0,
    repeat: 0,
  };
  for (const issue of issues) counts[issue.kind] += 1;
  return counts;
}

/**
 * Applies one accepted issue. The slice is verified first; if the text moved since the check the
 * original wording is located by hand, and if it is gone the text is returned unchanged.
 */
export function applyIssue(text: string, issue: Issue): string {
  if (issue.after === null) return text;
  const slice = text.slice(issue.index, issue.index + issue.length);
  if (slice === issue.before) {
    return text.slice(0, issue.index) + issue.after + text.slice(issue.index + issue.length);
  }
  const at = text.indexOf(issue.before);
  if (at === -1) return text;
  return text.slice(0, at) + issue.after + text.slice(at + issue.before.length);
}

export function applySafeFixes(text: string, issues?: Issue[]): string {
  const pass = (input: string, list: Issue[]): string => {
    let output = input;
    const safe = list.filter((issue) => issue.safe && issue.after !== null);
    for (let index = safe.length - 1; index >= 0; index -= 1) output = applyIssue(output, safe[index]);
    return output;
  };
  if (issues) return pass(text, issues);
  // One pass can expose a second defect (",," behind " ,"), so settle before returning.
  let next = text;
  for (let round = 0; round < 4; round += 1) {
    const output = pass(next, proofread(next));
    if (output === next) break;
    next = output;
  }
  return next;
}
