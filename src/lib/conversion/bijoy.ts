/**
 * SutonnyMJ / Bijoy (ANSI) -> Unicode Bengali.
 *
 * Ported from ansibangla by Ragib Ahsan (MIT), https://github.com/ragib06/ansibangla
 * Copyright (c) 2026 Ragib Ahsan. See CREDITS.md.
 *
 * The map is a longest-match glyph table followed by pre-kar, reph and fola reordering.
 * Multi-character keys win over single characters, so order in MAP does not matter.
 */

const REPH = "\uE000";
const SOFT_HYPHEN = "\uE001";
const ZWJ = "\u200D";
const HAL = "্";

const PDF_FIXUPS: Array<[string, string]> = [
  ["\u2022L", "\uE010"],
  ["\u2022\u00ff", "\uE011"],
  ["\u00af\u2026", "\u00af\u0152"],
  ["\u00ae\u2026", "\u00ae\u0152"],
  ["\u2023", "\u02c6"],
  ["\u2027", "\u2018"],
  ["\u2025", "\u2039"],
  ["\u2024", "\u0160"],
  ["\u2028", "\u2019"],
  ["\u2022", "\u02c6"],
];

const MAP: Array<[string, string]> = [
  ["\uE010", "ঙ্খ"],
  ["\uE011", "ঙ্ক্ষ"],
  ["i\u00a8", `র${ZWJ}্য`],
  ["\u00aa\u00a8", "্র্য"],
  ["Av", "আ"],
  ["\u00af\u0152", "স্ক্র"],
  ["\u00ae\u0152", "ষ্ক্র"],
  ["A", "অ"],
  ["B", "ই"],
  ["C", "ঈ"],
  ["D", "উ"],
  ["E", "ঊ"],
  ["F", "ঋ"],
  ["G", "এ"],
  ["H", "ঐ"],
  ["I", "ও"],
  ["J", "ঔ"],
  ["K", "ক"],
  ["L", "খ"],
  ["M", "গ"],
  ["N", "ঘ"],
  ["O", "ঙ"],
  ["P", "চ"],
  ["Q", "ছ"],
  ["R", "জ"],
  ["S", "ঝ"],
  ["T", "ঞ"],
  ["U", "ট"],
  ["V", "ঠ"],
  ["W", "ড"],
  ["X", "ঢ"],
  ["Y", "ণ"],
  ["Z", "ত"],
  ["_", "থ"],
  ["`", "দ"],
  ["a", "ধ"],
  ["b", "ন"],
  ["c", "প"],
  ["d", "ফ"],
  ["e", "ব"],
  ["f", "ভ"],
  ["g", "ম"],
  ["h", "য"],
  ["i", "র"],
  ["j", "ল"],
  ["k", "শ"],
  ["l", "ষ"],
  ["m", "স"],
  ["n", "হ"],
  ["o", "ড়"],
  ["p", "ঢ়"],
  ["q", "য়"],
  ["r", "ৎ"],
  ["s", "ং"],
  ["t", "ঃ"],
  ["u", "ঁ"],
  ["0", "০"],
  ["1", "১"],
  ["2", "২"],
  ["3", "৩"],
  ["4", "৪"],
  ["5", "৫"],
  ["6", "৬"],
  ["7", "৭"],
  ["8", "৮"],
  ["9", "৯"],
  ["v", "া"],
  ["w", "ি"],
  ["x", "ী"],
  ["y", "ু"],
  ["z", "ু"],
  ["\u201c", "ু"],
  ["\u2013", "ু"],
  ["\u00e6", "ু"],
  ["~", "ূ"],
  ["\u0192", "ূ"],
  ["\u201a", "ূ"],
  ["\u201e", "ৃ"],
  ["\u2026", "ৃ"],
  ["\u2020", "ে"],
  ["\u2021", "ে"],
  ["\u02c6", "ৈ"],
  ["\u2030", "ৈ"],
  ["\u0160", "ৗ"],
  ["|", "\u0964"],
  ["\\", "\u0965"],
  ["&", "্"],
  ["\u00d2", "\u201c"],
  ["\u00d3", "\u201d"],
  ["\u00d4", "\u2018"],
  ["\u00d5", "\u2019"],
  ["\u00d1", "-"],
  ["^", "্ব"],
  ["\u2018", "্তু"],
  ["\u2019", "্থ"],
  ["\u2039", "্ক"],
  ["\u0152", "্ক্র"],
  ["\u201d", "চ্"],
  ["\u2014", "্ত"],
  ["\u02dc", "দ্"],
  ["\u2122", "দ্"],
  ["\u0161", "ন্"],
  ["\u203a", "ন্"],
  ["\u0153", "্ন"],
  ["\u0178", "্ব"],
  ["\u00a1", "্ব"],
  ["\u00a2", "্ভ"],
  ["\u00a3", "্ভ্র"],
  ["\u00a4", "ম্"],
  ["\u00a5", "্ম"],
  ["\u00a6", "্ব"],
  ["\u00a7", "্ম"],
  ["\u00a8", "্য"],
  ["\u00a9", REPH],
  ["\u00aa", "্র"],
  ["\u00ab", "্র"],
  ["\u00ac", "্ল"],
  ["\u00ad", "\uE001"],
  ["\u00ae", "ষ্"],
  ["\u00af", "স্"],
  ["\u00b0", "ক্ক"],
  ["\u00b1", "ক্ট"],
  ["\u00b2", "ক্ষ্ম"],
  ["\u00b3", "ক্ত"],
  ["\u00b4", "ক্ম"],
  ["\u00b5", "ক্র"],
  ["\u00b6", "ক্ষ"],
  ["\u00b7", "ক্স"],
  ["\u00b8", "গু"],
  ["\u00b9", "গ্ন"],
  ["\u00ba", "গ্দ"],
  ["\u00bb", "গ্ধ"],
  ["\u00bc", "ঙ্ক"],
  ["\u00bd", "ঙ্গ"],
  ["\u00be", "জ্জ"],
  ["\u00bf", "্ত্র"],
  ["\u00c0", "জ্ঝ"],
  ["\u00c1", "জ্ঞ"],
  ["\u00c2", "ঞ্চ"],
  ["\u00c3", "ঞ্ছ"],
  ["\u00c4", "ঞ্জ"],
  ["\u00c5", "ঞ্ঝ"],
  ["\u00c6", "ট্ট"],
  ["\u00c7", "ড্ড"],
  ["\u00c8", "ণ্ট"],
  ["\u00c9", "ণ্ঠ"],
  ["\u00ca", "ণ্ড"],
  ["\u00cb", "ত্ত"],
  ["\u00cc", "ত্থ"],
  ["\u00cd", "্ত"],
  ["\u00ce", "ত্র"],
  ["\u00cf", "দ্দ"],
  ["\u00d0", "ণ্ড"],
  ["\u00d6", "্র"],
  ["\u00d7", "দ্ধ"],
  ["\u00d8", "দ্ব"],
  ["\u00d9", "দ্ম"],
  ["\u00da", "ন্ঠ"],
  ["\u00db", "ন্ড"],
  ["\u00dc", "ন্ধ"],
  ["\u00dd", "ন্স"],
  ["\u00de", "প্ট"],
  ["\u00df", "প্ত"],
  ["\u00e0", "প্প"],
  ["\u00e1", "প্স"],
  ["\u00e2", "ব্জ"],
  ["\u00e3", "ব্দ"],
  ["\u00e4", "ব্ধ"],
  ["\u00e5", "ভ্র"],
  ["\u00e7", "ম্ফ"],
  ["\u00e8", "্ণ"],
  ["\u00e9", "ল্ক"],
  ["\u00ea", "ল্গ"],
  ["\u00eb", "ল্ট"],
  ["\u00ec", "ল্ড"],
  ["\u00ed", "ল্প"],
  ["\u00ee", "ল্ফ"],
  ["\u00ef", "শু"],
  ["\u00f0", "শ্চ"],
  ["\u00f1", "শ্ছ"],
  ["\u00f2", "ষ্ণ"],
  ["\u00f3", "ষ্ট"],
  ["\u00f4", "ষ্ঠ"],
  ["\u00f5", "ষ্ফ"],
  ["\u00f6", "স্খ"],
  ["\u00f7", "স্ট"],
  ["\u00f8", "্ল"],
  ["\u00f9", "স্ফ"],
  ["\u00fa", "্প"],
  ["\u00fb", "হু"],
  ["\u00fc", "হৃ"],
  ["\u00fd", "হ্ন"],
  ["\u00fe", "হ্ম"],
  ["\u00ff", "ক্ষ"],
];

const table = new Map(MAP);
const keys = [...new Set(MAP.map(([key]) => key))].sort((a, b) => b.length - a.length);
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const glyphPattern = new RegExp(keys.map(escape).join("|"), "g");

const CONSONANTS = new Set("কখগঘঙচছজঝঞটঠডঢণতথদধনপফবভমযরলশষসহ");
const NUKTA = "়";
const PRE_BASE = new Set("িেৈ");
const SIGNS = new Set("ািীুূৃেৈোৌৗঁংঃ");

function clusterEnd(chars: string[], index: number): number {
  let i = index + 1;
  if (i < chars.length && chars[i] === NUKTA) i += 1;
  while (i + 1 < chars.length && chars[i] === HAL && CONSONANTS.has(chars[i + 1])) {
    i += 2;
    if (i < chars.length && chars[i] === NUKTA) i += 1;
  }
  if (i < chars.length && chars[i] === ZWJ) i += 1;
  return i;
}

function clusterStart(chars: string[], index: number): number {
  let i = index;
  if (chars[i] === NUKTA) i -= 1;
  while (
    i - 2 >= 0 &&
    chars[i - 1] === HAL &&
    (CONSONANTS.has(chars[i - 2]) || chars[i - 2] === NUKTA)
  ) {
    i -= 2;
    if (chars[i] === NUKTA) i -= 1;
  }
  return i;
}

export function convertBijoy(input: string): string {
  let text = input.replace(/\u200D/g, "").replace(/\u200C/g, "");
  for (const [from, to] of PDF_FIXUPS) text = text.split(from).join(to);
  text = text.replace(/(?<![¤¯®])ú/g, "c");

  let out = text.replace(glyphPattern, (match) => table.get(match) ?? match);
  out = [...out]
    .map((char, index, all) => {
      if (char !== SOFT_HYPHEN) return char;
      const previous = all[index - 1] ?? "";
      if (previous === HAL) return "ল";
      return CONSONANTS.has(previous) || previous === NUKTA ? "্ল" : "\u00ad";
    })
    .join("");
  out = out.split(HAL + HAL).join(HAL);
  out = out.split("অা").join("আ");

  const chars = [...out];
  let i = 0;
  while (i < chars.length) {
    const sign = chars[i];
    if (PRE_BASE.has(sign) && i + 1 < chars.length && CONSONANTS.has(chars[i + 1])) {
      const end = clusterEnd(chars, i + 1);
      const cluster = chars.slice(i + 1, end);
      let movedSign = sign;
      let tail = end;
      if (sign === "ে" && chars[end] === "া") {
        movedSign = "ো";
        tail = end + 1;
      } else if (sign === "ে" && chars[end] === "ৗ") {
        movedSign = "ৌ";
        tail = end + 1;
      }
      chars.splice(i, tail - i, ...cluster, movedSign);
      i += cluster.length + 1;
      continue;
    }
    i += 1;
  }

  i = 0;
  for (;;) {
    const rephAt = chars.indexOf(REPH, i);
    if (rephAt === -1) break;
    let start = rephAt;
    while (start - 1 >= 0 && (SIGNS.has(chars[start - 1]) || chars[start - 1] === HAL)) start -= 1;
    if (start - 1 >= 0 && (CONSONANTS.has(chars[start - 1]) || chars[start - 1] === NUKTA)) {
      start = clusterStart(chars, start - 1);
    }
    chars.splice(rephAt, 1);
    chars.splice(start, 0, "র", HAL);
    i = start + 2;
  }

  out = chars.join("");
  out = out.replace(/([ািীুূৃেৈোৌ])(্[যরব])/g, "$2$1");
  out = out.replace(/ঁ((?:্[যরব])*)([ািীুূৃোৌ]?)/g, "$1$2ঁ");
  out = out.split(HAL + HAL).join(HAL);
  out = out.split("\u09c7\u0981\u09d7").join("\u09cc\u0981");
  out = out.split("\u09c7\u0981\u09be").join("\u09cb\u0981");
  out = out.split("অা").join("আ");
  out = out.replace(/(^|[^\u0980-\u09FF\u200c\u200d])ঃ/g, "$1\u00a0ঃ");
  return out.normalize("NFC");
}
