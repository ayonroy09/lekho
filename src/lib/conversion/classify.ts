/**
 * Script classifier for legacy Bengali documents.
 *
 * Ported from banglakit/converter (MIT, (c) 2025 Aniruddha Adhikary): a run of
 * text is Bijoy/ANSI Bengali, Unicode Bengali, or Latin, decided from the font
 * that carried it and, when there is no font, from its bytes. The font stages
 * are what keep an English heading in Times New Roman — or an English sentence
 * inside a SutonnyMJ page — from being rewritten as gibberish Bengali.
 */

import { BIJOY_LLR } from "./data/bijoy-llr";
import { ENGLISH_WORDS } from "./data/english-words";

export type ScriptKind = "bengali" | "bijoy" | "latin" | "ambiguous";

export type ClassifyStage =
  | "unicode-range"
  | "bijoy-font"
  | "unicode-font"
  | "latin-font"
  | "heuristic";

export type ScriptVerdict = {
  script: ScriptKind;
  stage: ClassifyStage;
  /** Probability that the run is Bijoy-encoded, 0–1. */
  confidence: number;
};

const BIJOY_FONTS = [
  "sutonnymj",
  "adorsholipi",
  "adorsholipimj",
  "jugantormj",
  "nikoshmj",
  "sulekhamj",
  "bengalimj",
  "borhanmj",
  "prokashmj",
  "prothomamj",
  "rinkiyamj",
  "shiblymj",
  "shimantomj",
  "shobujmj",
  "stylemj",
  "taranginimj",
  "chandrabatimj",
];

const UNICODE_FONTS = [
  "kalpurush",
  "nikosh",
  "nikoshban",
  "nikoshgrameen",
  "nikoshlight",
  "solaimanlipi",
  "siyam rupali",
  "siyamrupali",
  "vrinda",
  "shonar bangla",
  "noto sans bengali",
  "noto serif bengali",
  "hind siliguri",
  "mukti",
  "lohit bengali",
  "akaash",
];

/** Fonts whose author typed Latin glyphs. Entries match as a whole family prefix. */
const LATIN_FONTS = [
  "times new roman", "times", "calibri", "cambria", "cambria math", "candara", "consolas",
  "constantia", "corbel", "aptos", "arial", "arialmt", "arial unicode ms", "tahoma", "verdana",
  "georgia", "segoe ui", "segoe print", "segoe script", "courier new", "courier", "garamond",
  "book antiqua", "bookman old style", "century", "century gothic", "century schoolbook",
  "trebuchet ms", "lucida console", "lucida sans", "lucida sans unicode", "lucida grande",
  "palatino linotype", "palatino", "franklin gothic", "gill sans", "gill sans mt", "impact",
  "comic sans ms", "microsoft sans serif", "ms sans serif", "ms serif", "ms mincho", "ms gothic",
  "ms pgothic", "sylfaen", "bahnschrift", "ebrima", "gadugi", "leelawadee", "leelawadee ui",
  "malgun gothic", "microsoft yahei", "microsoft jhenghei", "simsun", "simhei", "mingliu",
  "pmingliu", "batang", "gulim", "mangal", "kokila", "utsaah", "aparajita", "raavi", "shruti",
  "gautami", "latha", "tunga", "kartika", "iskoola pota", "tw cen mt", "rockwell", "bodoni mt",
  "baskerville old face", "berlin sans fb", "bell mt", "algerian", "agency fb",
  "haettenschweiler", "lucida calligraphy", "lucida handwriting", "monotype corsiva",
  "brush script mt", "edwardian script itc", "old english text mt", "perpetua",
  "goudy old style", "copperplate gothic", "elephant", "castellar", "felix titling",
  "engravers mt", "symbol", "wingdings", "wingdings 2", "wingdings 3", "webdings", "marlett",
  "mt extra", "segoe ui symbol", "segoe ui emoji", "segoe mdl2 assets", "zapf dingbats",
  "zapfdingbats", "helvetica", "helvetica neue", "san francisco", "sf pro", "sf pro text",
  "sf pro display", "menlo", "monaco", "avenir", "avenir next", "futura", "optima", "didot",
  "baskerville", "hoefler text", "american typewriter", "geneva", "charter",
  "liberation serif", "liberation sans", "liberation mono", "dejavu sans", "dejavu serif",
  "dejavu sans mono", "carlito", "caladea", "freeserif", "freesans", "nimbus roman",
  "nimbus sans", "roboto", "open sans", "lato", "montserrat", "poppins", "source sans pro",
  "source sans 3", "source serif pro", "oswald", "raleway", "inter", "merriweather",
  "playfair display", "pt sans", "pt serif", "ubuntu", "nunito", "noto sans", "noto serif",
  "noto sans mono", "fira sans", "work sans", "rubik",
];

/** Common Bijoy vowel and conjunct glyphs that English prose never uses. */
const DISTINCTIVE_CHARS = new Set(
  "†‡•‰Š‹Œ—¯¦§©ª«¬®µ¶·¸»¼½¾ÀÁÂÃÄÅÆÇÈÉÊËÌÏ×ØÙÚÛÜÞßàáâãäåçéêëìíîïðòóôõö÷ùûüýþš›¡¢£¥",
);

const WEIGHT_HIGH_BYTE = 2.512;
const WEIGHT_DISTINCTIVE = 2.686;
const WEIGHT_CHAR_LLR = 2.052;
const WEIGHT_ENGLISH = 1.687;
const WEIGHT_URL = 0.261;
const BIAS = -0.288;

const LETTER_DIGIT_LLR = -5;

const BENGALI_RANGE = /\p{Script=Bengali}/u;

let llrTable: Map<string, number> | undefined;

function bigramTable(): Map<string, number> {
  if (llrTable) return llrTable;
  const table = new Map<string, number>();
  for (const line of BIJOY_LLR.split("\n")) {
    if (!line || line.startsWith("#")) continue;
    const tab = line.lastIndexOf("\t");
    if (tab < 0) continue;
    const bigram = line.slice(0, tab);
    const value = Number(line.slice(tab + 1));
    if ([...bigram].length === 2 && Number.isFinite(value)) table.set(bigram, value);
  }
  llrTable = table;
  return table;
}

let englishSet: Set<string> | undefined;

function englishWords(): Set<string> {
  if (!englishSet) englishSet = new Set(ENGLISH_WORDS.split("\n").filter(Boolean));
  return englishSet;
}

/** `ABCDEF+SutonnyMJ` → `SutonnyMJ`; idempotent on names without a subset prefix. */
export function stripSubsetPrefix(name: string): string {
  const plus = name.indexOf("+");
  if (plus > 0 && /^[A-Z]+$/.test(name.slice(0, plus))) return name.slice(plus + 1);
  return name;
}

/** Lower-case family name without subset prefix or weight/style suffix. */
export function fontFamilyKey(name: string): string {
  let key = stripSubsetPrefix(name).trim().toLowerCase();
  let previous = "";
  while (previous !== key) {
    previous = key;
    for (const suffix of [" bolditalic", "-bolditalic", " bold", "-bold", " italic", "-italic", " regular", "-regular"]) {
      if (key.endsWith(suffix)) key = key.slice(0, -suffix.length).trimEnd();
    }
  }
  return key;
}

export function isAnsiFont(font: string): boolean {
  const key = fontFamilyKey(font);
  if (key.endsWith("omj")) return false;
  return BIJOY_FONTS.some((family) => key.includes(family)) || key.endsWith("mj");
}

export function isUnicodeBengaliFont(font: string): boolean {
  const key = fontFamilyKey(font);
  return key.endsWith("omj") || UNICODE_FONTS.some((family) => key.includes(family));
}

export function isLatinFont(font: string): boolean {
  const key = fontFamilyKey(font);
  return LATIN_FONTS.some((family) => {
    if (!key.startsWith(family)) return false;
    const rest = key.slice(family.length);
    return rest === "" || rest.startsWith(" ") || rest.startsWith("-") || rest.startsWith(",");
  });
}

export function hasBengaliUnicode(text: string): boolean {
  return BENGALI_RANGE.test(text);
}

function tokenize(text: string): string[] {
  return text
    .split(/[\s.,;:!?()[\]{}<>"'/\\|`]+/)
    .filter((token) => token.length >= 3);
}

function englishCoverage(text: string): number {
  const tokens = tokenize(text);
  if (tokens.length === 0) return 0;
  const hits = tokens.filter((token) => englishWords().has(token.toLowerCase())).length;
  return hits / tokens.length;
}

const URL_LIKE =
  /^(?:(?:https?|ftp):\/\/\S+|www\.\S+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|org|net|edu|gov|bd|info|io|uk|in|co|me|biz)(?:\.[a-z]{2})?(?:\/\S*)?)[.,;:)]?$/i;

function urlLike(text: string): number {
  const tokens = text.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 0;
  return tokens.filter((token) => URL_LIKE.test(token)).length / tokens.length;
}

function fold(char: string): string {
  return char >= "0" && char <= "9" ? "0" : char;
}

/**
 * Summed character-bigram evidence (Bijoy vs English), scaled by 1/5, so a long
 * Bijoy phrase outweighs one ambiguous word. Digits are script-neutral.
 */
function charLlr(text: string): number {
  const table = bigramTable();
  let sum = 0;
  for (const token of text.split(/\s+/)) {
    if (!token) continue;
    let previous = " ";
    for (const char of [...token].map(fold).concat(" ")) {
      if (/[a-z]/i.test(previous) && char === "0") {
        sum += LETTER_DIGIT_LLR;
      } else if (!isDigitOrBoundary(previous) || !isDigitOrBoundary(char)) {
        sum += table.get(previous + char) ?? 0;
      }
      previous = char;
    }
  }
  return Math.max(-40, Math.min(40, sum / 5));
}

function isDigitOrBoundary(char: string): boolean {
  return char === "0" || char === " ";
}

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

function heuristicScore(text: string): number {
  if (!/[A-Za-z]|[^\x00-\x7F]/.test(text)) return 0;
  const chars = [...text];
  const total = Math.max(1, chars.length);
  const highByte = chars.filter((char) => char.charCodeAt(0) >= 0x80 && char.charCodeAt(0) <= 0xff).length / total;
  const distinctive = chars.filter((char) => DISTINCTIVE_CHARS.has(char)).length / total;
  const logit =
    BIAS +
    highByte * WEIGHT_HIGH_BYTE +
    distinctive * WEIGHT_DISTINCTIVE +
    charLlr(text) * WEIGHT_CHAR_LLR +
    englishCoverage(text) * -WEIGHT_ENGLISH +
    urlLike(text) * -WEIGHT_URL;
  return sigmoid(logit);
}

/**
 * Decide a run's script. A font hint wins when it names a known Bengali or
 * Latin family; otherwise the heuristic scores the bytes, and anything between
 * 0.5 and 0.9 is reported as ambiguous so callers can keep it untouched.
 */
export function classifyScript(text: string, fontHint?: string): ScriptVerdict {
  if (!text) return { script: "latin", stage: "heuristic", confidence: 0 };
  if (hasBengaliUnicode(text)) return { script: "bengali", stage: "unicode-range", confidence: 1 };

  if (fontHint) {
    if (isAnsiFont(fontHint)) return { script: "bijoy", stage: "bijoy-font", confidence: 0.99 };
    if (isUnicodeBengaliFont(fontHint)) return { script: "bengali", stage: "unicode-font", confidence: 0.99 };
    if (isLatinFont(fontHint)) {
      const score = heuristicScore(text);
      // A publisher often keeps one Latin font for the whole file, including the Bijoy words.
      // Only bytes that cannot be Latin text (the ANSI punctuation block) at near-certainty override it.
      if (/[^\x00-\x7F]/.test(text) && score >= 0.999) return { script: "bijoy", stage: "latin-font", confidence: score };
      return { script: "latin", stage: "latin-font", confidence: score };
    }
  }

  const score = heuristicScore(text);
  if (!/[A-Za-z]|[^\x00-\x7F]/.test(text)) return { script: "latin", stage: "heuristic", confidence: 0 };
  if (score >= 0.9) return { script: "bijoy", stage: "heuristic", confidence: score };
  if (score < 0.5) return { script: "latin", stage: "heuristic", confidence: score };
  return { script: "ambiguous", stage: "heuristic", confidence: score };
}

/**
 * The font that carried a WordprocessingML run, if it declares one. The complex
 * script slot (`w:cs`) is what Word uses for Bengali text; `w:ascii` is next.
 */
export function runFontHint(runProperties: string | undefined): string | undefined {
  if (!runProperties) return undefined;
  const fonts = runProperties.match(/<w:rFonts\b[^>]*\/>/);
  if (!fonts) return undefined;
  const pick = (slot: string) => new RegExp(`${slot}="([^"]+)"`).exec(fonts[0])?.[1];
  return pick("w:cs") ?? pick("w:hAnsi") ?? pick("w:ascii");
}
