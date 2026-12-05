/**
 * Bengali helpers drawn from the tools listed in banglakit/awesome-bangla.
 *
 * The transliterator is a port of bnbphoneticparser (MIT, (c) Porimol Chandro,
 * https://github.com/porimol/bnbphoneticparser), the rule engine behind
 * shahariar-shibli/Automatic-Back-Transliteration-of-Romanized-Bengali-to-Bengali:
 * it knows Bengali conjuncts (ক্ষ, ষ্ট, ন্ত), so `akkash` reaches আকাশ and
 * `bhalobasha` reaches ভালোবাসা instead of a letter-by-letter guess.
 */

const ONE_CHAR = [
  "A", "W", "w", "F", "E", "V", "N", "a", "i", "I", "u", "U", "e", "o", "O",
  "k", "g", "c", "j", "T", "D", "t", "d", "n", "p", "f", "b", "v", "m", "z",
  "r", "l", "S", "s", "h", "R", "y", "Y", ":", "q", "Q", "P", "G", "H", "J",
  "K", "L", "C", "B", "M", "Z", "^", "0", "1", "2", "3", "4", "5", "6", "7",
  "8", "9",
];

const TWO_CHAR = [
  "rr", "ng", "Tw", "Tm", "Ty", "DD", "Dy", "NT", "nc", "jj", "jy", "jr", "jw",
  "cy", "gg", "kt", "hh", "HH", "SH", "tT", "hl", "hr", "hy", "hm", "hw", "sp",
  "sn", "st", "sT", "hn", "hN", "sl", "sr", "sy", "sm", "sw", "sf", "Sl", "Sr",
  "Sy", "Sm", "Sw", "Sn", "St", "sk", "lg", "lk", "zy", "ml", "Sc", "ll", "ly",
  "lm", "lv", "lw", "lb", "lp", "lD", "lT", "bl", "br", "by", "bb", "bd", "bj",
  "fl", "mr", "my", "mm", "mv", "mw", "mb", "mf", "mp", "mn", "vl", "vr", "vy",
  "nw", "nn", "fr", "ps", "pl", "pr", "py", "pp", "pn", "pt", "pT", "ns", "ny",
  "nm", "dr", "dy", "dm", "dv", "dw", "nd", "nt", "nD", "nT", "Ny", "Nm", "Nw",
  "Nn", "dd", "dg", "tr", "ty", "tm", "tw", "tn", "tt", "TT", "nj", "ee", "oo",
  "OI", "OU", "kh", "gh", "Ng", "ch", "jh", "NG", "Th", "Dh", "th", "dh", "ph",
  "bh", "sh", "Sh", "Rh", "kk", "kT", "kw", "km", "ky", "kr", "kl", "kx", "ks",
  "gN", "dn", "gn", "gw", "gm", "gy", "gr", "gl", "cc", "Kh", "Gh", "Ch", "Jh",
  "Ph", "Bh", "cr", "Cr", "Tr", "Dz", "ND", "Dr", "cZ", "dZ", "gZ", "hZ", "jZ",
  "kZ", "lZ", "mZ", "nZ", "pZ", "rZ", "sZ", "SZ", "tZ", "TZ", "vZ", "zZ", "bZ",
  "NZ",
];

const THREE_CHAR = [
  "spr", "NTh", "Dhr", "NDh", "NDy", "Dhy", "NGc", "jjh", "jjw", "ghn", "ktr",
  "kTr", "nTr", "ngo", "sth", "sty", "stw", "skh", "sTr", "skr", "skl", "sph",
  "ShT", "Shk", "shl", "shr", "shy", "shm", "shw", "shn", "sht", "Shm", "Shw",
  "Shf", "Shp", "ShN", "rrg", "rrk", "Sch", "shc", "lbh", "ldh", "bdh", "phl",
  "mvr", "mbh", "mph", "mpr", "mth", "bhl", "bhr", "bhy", "ndh", "ndr", "ndw",
  "phr", "dbh", "ddh", "ddw", "ndy", "nth", "ntr", "nty", "ntw", "nTh", "dhr",
  "dhy", "dhm", "dhw", "dhn", "dgh", "thr", "thy", "thw", "tmy", "tth", "ttw",
  "NGj", "nch", "kkh", "kxw", "kxN", "kxm", "kxy", "khy", "khr", "gdh", "gny",
  "ghy", "ghr", "Ngk", "nk", "nky", "Ngg", "Ngm", "cch", "nDr", "NDr", "dvr",
  "chr", "gru", "grU", "lTr", "cNG", "jNG", "kxZ", "khZ", "gnZ", "ghZ", "nkZ",
  "DhZ", "NDZ", "tmZ", "thZ", "dhZ", "ntZ", "ndZ", "bhZ", "shZ", "stZ",
];

const FOUR_CHAR = [
  "hrri", "sthy", "Shkr", "Shph", "Shpr", "ShTh", "ShTr", "ShTy", "rrkhy",
  "rrky", "rrkh", "shch", "mbhr", "ndhr", "ndhy", "NGch", "kkhw", "kkhN",
  "kkhm", "kkhy", "Ngky", "Ngkx", "Ngkh", "Nggy", "Nggh", "cchw", "cchr", "dbhr",
  "kkhZ", "NgkZ", "NggZ", "ndhZ", "rrkZ", "ShTZ", "sthZ",
];

const FIVE_CHAR = ["ShThy", "Ngkkh", "Ngghy", "Ngghr", "NgghZ", "rrkhZ", "ShThZ"];

const SHOROBORNO: Record<string, string> = {
  rri: "ঋ", ee: "ঈ", oo: "উ", OI: "ঐ", OU: "ঔ", o: "অ", i: "ই", I: "ঈ",
  u: "উ", U: "ঊ", e: "এ", E: "এ", O: "ও", a: "আ", A: "আ",
};

const KAR: Record<string, string> = {
  rri: "ৃ", ee: "ী", oo: "ু", OI: "ৈ", OU: "ৌ", i: "ি", I: "ী", u: "ু",
  U: "ূ", e: "ে", E: "ে", o: "ো", O: "ো", a: "া", A: "া",
};

const BYANJON: Record<string, string> = {
  F: "ফ", SH: "ষ", V: "ভ", tT: "ৎ", "0": "০", "1": "১", "2": "২", "3": "৩",
  "4": "৪", "5": "৫", "6": "৬", "7": "৭", "8": "৮", "9": "৯", k: "ক",
  hh: "্", HH: "্", kh: "খ", Kh: "খ", g: "গ", gh: "ঘ", Gh: "ঘ", Ng: "ঙ",
  c: "চ", ch: "ছ", Ch: "ছ", j: "জ", jh: "ঝ", Jh: "ঝ", NG: "ঞ", T: "ট",
  Th: "ঠ", D: "ড", Dh: "ঢ", N: "ণ", t: "ত", th: "থ", d: "দ", dh: "ধ",
  n: "ন", p: "প", ph: "ফ", Ph: "ফ", f: "ফ", b: "ব", bh: "ভ", Bh: "ভ",
  v: "ভ", m: "ম", z: "য", r: "র", l: "ল", sh: "শ", S: "শ", Sh: "ষ",
  s: "স", h: "হ", R: "ড়", Rh: "ঢ়", y: "য়", Y: "য়", ng: "ং", ":": "ঃ",
  q: "ক", Q: "ক", P: "প", G: "গ", H: "হ", J: "জ", K: "ক", L: "ল",
  C: "চ", B: "ব", M: "ম", Z: "্য", "^": "ঁ", w: "ও", W: "ও",
};

const JUKTO: Record<string, string> = {
  spr: "স্প্র", rr: "র্", kk: "ক্ক", ngo: "ঙ্গ", kT: "ক্ট", kt: "ক্ত",
  ktr: "ক্ত্র", kTr: "ক্ট্র", kw: "ক্ব", km: "ক্ম", ky: "ক্য", kZ: "ক্য",
  kr: "ক্র", kl: "ক্ল", kkh: "ক্ষ", kx: "ক্ষ", kkhw: "ক্ষ্ব", kxw: "ক্ষ্ব",
  kkhN: "ক্ষ্ণ", kxN: "ক্ষ্ণ", kkhm: "ক্ষ্ম", kxm: "ক্ষ্ম", kkhy: "ক্ষ্য",
  kxy: "ক্ষ্য", kkhZ: "ক্ষ্য", kxZ: "ক্ষ্য", ks: "ক্স", khy: "খ্য",
  khZ: "খ্য", khr: "খ্র", gN: "গ্ণ", gdh: "গ্ধ", gn: "গ্ন", gny: "গ্ন্য",
  gnZ: "গ্ন্য", gw: "গ্ব", gm: "গ্ম", gy: "গ্য", gZ: "গ্য", gr: "গ্র",
  gl: "গ্ল", ghn: "ঘ্ন", ghy: "ঘ্য", ghZ: "ঘ্য", ghr: "ঘ্র", Ngk: "ঙ্ক",
  nk: "ঙ্ক", nky: "ঙ্ক্য", Ngky: "ঙ্ক্য", nkZ: "ঙ্ক্য", NgkZ: "ঙ্ক্য",
  Ngkkh: "ঙ্ক্ষ", Ngkx: "ঙ্ক্ষ", Ngkh: "ঙ্খ", Ngg: "ঙ্গ", Nggy: "ঙ্গ্য",
  NggZ: "ঙ্গ্য", Ngm: "ঙ্ম", Nggh: "ঙ্ঘ", Ngghy: "ঙ্ঘ্য", NgghZ: "ঙ্ঘ্য",
  Ngghr: "ঙ্ঘ্র", cc: "চ্চ", cch: "চ্ছ", cchw: "চ্ছ্ব", cchr: "চ্ছ্র",
  cNG: "চ্ঞ", cy: "চ্য", cZ: "চ্য", jj: "জ্জ", jjw: "জ্জ্ব", jjh: "জ্ঝ",
  gg: "জ্ঞ", jNG: "জ্ঞ", jw: "জ্ব", jy: "জ্য", jZ: "জ্য", jr: "জ্র",
  nc: "ঞ্চ", NGc: "ঞ্চ", Tw: "ট্ব", Tm: "ট্ম", Ty: "ট্য", TZ: "ট্য",
  Tr: "ট্র", DD: "ড্ড", Dy: "ড্য", Dz: "ড্য", Dr: "ড্র", Dhy: "ঢ্য",
  DhZ: "ঢ্য", Dhr: "ঢ্র", NT: "ণ্ট", NTh: "ণ্ঠ", ND: "ণ্ড", NDy: "ণ্ড্য",
  NDZ: "ণ্ড্য", NDr: "ণ্ড্র", NDh: "ণ্ঢ", nch: "ঞ্ছ", NGch: "ঞ্ছ",
  nj: "ঞ্জ", NGj: "ঞ্জ", TT: "ট্ট", tt: "ত্ত", ttw: "ত্ত্ব", tth: "ত্থ",
  tn: "ত্ন", tw: "ত্ব", tm: "ত্ম", tmy: "ত্ম্য", tmZ: "ত্ম্য", ty: "ত্য",
  tZ: "ত্য", tr: "ত্র", thw: "থ্ব", thy: "থ্য", thZ: "থ্য", thr: "থ্র",
  dg: "দ্গ", dgh: "দ্ঘ", dd: "দ্দ", Nn: "ণ্ন", Nw: "ণ্ব", Nm: "ণ্ম",
  Ny: "ণ্য", NZ: "ণ্য", dhn: "ধ্ন", dhw: "ধ্ব", dhm: "ধ্ম", dhy: "ধ্য",
  dhZ: "ধ্য", dhr: "ধ্র", nT: "ন্ট", nTr: "ন্ট্র", nTh: "ন্ঠ", nD: "ন্ড",
  nt: "ন্ত", ntw: "ন্ত্ব", nty: "ন্ত্য", ntZ: "ন্ত্য", ntr: "ন্ত্র",
  nth: "ন্থ", nd: "ন্দ", ndy: "ন্দ্য", ndZ: "ন্দ্য", ddw: "দ্দ্ব",
  ddh: "দ্ধ", dw: "দ্ব", dv: "দ্ভ", dbh: "দ্ভ", dm: "দ্ম", dy: "দ্য",
  dZ: "দ্য", dr: "দ্র", nm: "ন্ম", ny: "ন্য", nZ: "ন্য", ns: "ন্স",
  pT: "প্ট", pt: "প্ত", pn: "প্ন", pp: "প্প", py: "প্য", pZ: "প্য",
  pr: "প্র", pl: "প্ল", ps: "প্স", fr: "ফ্র", phr: "ফ্র", ndw: "ন্দ্ব",
  ndr: "ন্দ্র", ndh: "ন্ধ", ndhy: "ন্ধ্য", ndhZ: "ন্ধ্য", ndhr: "ন্ধ্র",
  nn: "ন্ন", nw: "ন্ব", vy: "ভ্য", vZ: "ভ্য", bhy: "ভ্য", bhZ: "ভ্য",
  vr: "ভ্র", bhr: "ভ্র", vl: "ভ্ল", bhl: "ভ্ল", mth: "ম্থ", mn: "ম্ন",
  mp: "ম্প", mpr: "ম্প্র", mf: "ম্ফ", mph: "ম্ফ", mb: "ম্ব", mw: "ম্ব",
  mv: "ম্ভ", mbh: "ম্ভ", mvr: "ম্ভ্র", mbhr: "ম্ভ্র", mm: "ম্ম", my: "ম্য",
  mZ: "ম্য", mr: "ম্র", fl: "ফ্ল", phl: "ফ্ল", bj: "ব্জ", bd: "ব্দ",
  bdh: "ব্ধ", bb: "ব্ব", by: "ব্য", bZ: "ব্য", rZ: "র‍্য", br: "ব্র",
  bl: "ব্ল", lT: "ল্ট", lD: "ল্ড", ldh: "ল্ধ", lp: "ল্প", lb: "ল্ব",
  lw: "ল্ব", lv: "ল্ভ", lbh: "ল্ভ", lm: "ল্ম", ly: "ল্য", lZ: "ল্য",
  ll: "ল্ল", shc: "শ্চ", Sc: "শ্চ", shch: "শ্ছ", Sch: "শ্ছ", ml: "ম্ল",
  zy: "য্য", zZ: "য্য", rrk: "র্ক", rrkh: "র্খ", rrg: "র্গ", rrky: "র্ক্য",
  rrkZ: "র্ক্য", rrkhy: "র্খ্য", rrkhZ: "র্খ্য", lk: "ল্ক", lg: "ল্গ",
  ShTy: "ষ্ট্য", ShTZ: "ষ্ট্য", ShTr: "ষ্ট্র", ShTh: "ষ্ঠ", ShThy: "ষ্ঠ্য",
  ShThZ: "ষ্ঠ্য", ShN: "ষ্ণ", Shp: "ষ্প", Shpr: "ষ্প্র", Shph: "ষ্ফ",
  Shf: "ষ্ফ", Shw: "ষ্ব", Shm: "ষ্ম", sk: "স্ক", sht: "শ্ত", St: "শ্ত",
  shn: "শ্ন", Sn: "শ্ন", shw: "শ্ব", Sw: "শ্ব", shm: "শ্ম", Sm: "শ্ম",
  shy: "শ্য", shZ: "শ্য", Sy: "শ্য", SZ: "শ্য", shr: "শ্র", Sr: "শ্র",
  shl: "শ্ল", Sl: "শ্ল", Shk: "ষ্ক", Shkr: "ষ্ক্র", ShT: "ষ্ট", sf: "স্ফ",
  sph: "স্ফ", sw: "স্ব", sm: "স্ম", sy: "স্য", sZ: "স্য", sr: "স্র",
  sl: "স্ল", skl: "স্ক্ল", hN: "হ্ণ", hn: "হ্ন", skr: "স্ক্র", sT: "স্ট",
  sTr: "স্ট্র", skh: "স্খ", st: "স্ত", stw: "স্ত্ব", sty: "স্ত্য",
  stZ: "স্ত্য", sth: "স্থ", sthy: "স্থ্য", sthZ: "স্থ্য", sn: "স্ন",
  sp: "স্প", hw: "হ্ব", hm: "হ্ম", hy: "হ্য", hZ: "হ্য", hr: "হ্র",
  hl: "হ্ল", hrri: "হৃ", gru: "গ্রু", grU: "গ্রূ", lTr: "ল্ট্র", cr: "চ্র",
  Cr: "চ্র", nDr: "ন্ড্র", dvr: "দ্ভ্র", chr: "ছ্র", dbhr: "দ্ভ্র",
};

const VOWEL_CHARS = new Set(
  [...Object.keys(SHOROBORNO), ...Object.values(SHOROBORNO), ...Object.keys(KAR), ...Object.values(KAR)].filter(
    (key) => [...key].length === 1,
  ),
);

const NON_CONSONANT_BYANJON = new Set([
  "0", "1", "2", "3", "4", "5", "6", "7", "8", "9",
  "০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯",
  ":", "ঃ", "^", "ঁ", "ং", "্",
]);

const CONSONANT_CHARS = new Set(
  [...Object.keys(BYANJON), ...Object.values(BYANJON)].filter(
    (key) => [...key].length === 1 && !NON_CONSONANT_BYANJON.has(key),
  ),
);

/** Vowels become independent letters after a vowel and kars after a consonant. A medial `o` is the
 * schwa most writers leave out (`kemon` → কেমন, `shundor` → শুন্দর); a final `o` is the real sound
 * (`bhalo` → ভালো, `acho` → আছো). */
function changeVowel(text: string, vowel: string): string {
  let out = "";
  for (let index = 0; index < text.length; ) {
    if (!text.startsWith(vowel, index)) {
      out += text[index];
      index += 1;
      continue;
    }
    const atEnd = index + vowel.length >= text.length;
    if (index === 0) {
      out += SHOROBORNO[vowel];
    } else {
      const previous = text[index - 1];
      const afterVowel = VOWEL_CHARS.has(previous);
      const afterConsonant = CONSONANT_CHARS.has(previous);
      if (vowel === "a" && (afterVowel || afterConsonant)) {
        if (previous === "আ" || previous === "া" || previous === "a" || previous === "A") out += "আ";
        else out += afterConsonant ? "া" : "য়া";
      } else if (vowel === "o" && afterConsonant && !atEnd) {
        // schwa: written, not pronounced
      } else if (vowel === "o" && afterVowel) {
        out += "ও";
      } else if (afterConsonant) {
        out += KAR[vowel];
      } else {
        out += SHOROBORNO[vowel];
      }
    }
    index += vowel.length;
  }
  return out;
}

/** `x` is এক্স at the start of a word and ক্স after a letter. */
function changeX(text: string): string {
  let out = "";
  for (let index = 0; index < text.length; index += 1) {
    if (text[index].toLowerCase() !== "x") {
      out += text[index];
    } else if (index === 0) {
      out += "এক্স";
    } else {
      out += /[A-Za-z\u0980-\u09FF]/.test(text[index - 1]) ? "ক্স" : "এক্স";
    }
  }
  return out;
}

function convertWord(word: string): string {
  let text = word.replace(/[ABCEFGHJKLMNPQVYX]/g, (char) => char.toLowerCase());
  text = changeX(text);
  for (const key of FIVE_CHAR) text = text.split(key).join(JUKTO[key]);
  for (const key of FOUR_CHAR) text = text.split(key).join(JUKTO[key]);
  for (const key of THREE_CHAR) text = text.split(key).join(JUKTO[key]);
  text = changeVowel(text, "rri");
  for (const key of [...TWO_CHAR, ...ONE_CHAR]) {
    if (SHOROBORNO[key]) text = changeVowel(text, key);
    else if (JUKTO[key]) text = text.split(key).join(JUKTO[key]);
    else if (BYANJON[key]) text = text.split(key).join(BYANJON[key]);
  }
  return text.split("o").join("");
}

/** Banglish (Roman) typing to Bengali: `ami` → আমি, `akkash` → আক্কাশ, `muRi` → মুড়ি. */
export function transliterate(source: string): string {
  return source
    .split(/(\s+)/)
    .map((part) => {
      if (part === "" || /^\s+$/.test(part)) return part;
      const match = /^([^A-Za-z0-9:^]*)(.*?)([^A-Za-z0-9:^]*)$/.exec(part);
      if (!match) return convertWord(part);
      const [, lead, core, tail] = match;
      return `${lead}${core ? convertWord(core) : ""}${tail}`;
    })
    .join("");
}

/**
 * ITRANS → Bengali, the scheme banglascriptbot hands to indic-transliteration
 * (https://github.com/joyboseroy/banglascriptbot). A consonant takes `্` unless
 * a vowel follows it; `a` after a consonant is the inherent vowel and prints
 * nothing, so `rAma` is রাম and `kShetra` is ক্ষেত্র.
 */
const ITRANS_CONSONANTS: Record<string, string> = {
  kSh: "ক্ষ", "j~n": "জ্ঞ", "~N": "ঙ", "~n": "ঞ",
  kh: "খ", gh: "ঘ", ch: "চ", Ch: "ছ", chh: "ছ", jh: "ঝ",
  Th: "ঠ", Dh: "ঢ", th: "থ", dh: "ধ", ph: "ফ", bh: "ভ",
  sh: "শ", Sh: "ষ",
  k: "ক", g: "গ", j: "জ", T: "ট", D: "ড", N: "ণ", t: "ত", d: "দ", n: "ন",
  p: "প", b: "ব", m: "ম", y: "য", r: "র", l: "ল", v: "ব", w: "ব", s: "স",
  h: "হ", L: "ল", c: "চ", q: "ক", x: "ক্স", f: "ফ", z: "জ",
};

const ITRANS_VOWELS: Record<string, string> = {
  RRi: "ঋ", "R^i": "ঋ", ai: "ঐ", au: "ঔ", aa: "আ", ii: "ঈ", uu: "ঊ", ee: "ঈ",
  oo: "ঊ", a: "অ", i: "ই", u: "উ", e: "এ", o: "ও",
  A: "আ", I: "ঈ", U: "ঊ", E: "এ", O: "ও",
};

const ITRANS_MATRAS: Record<string, string> = {
  RRi: "ৃ", "R^i": "ৃ", ai: "ৈ", au: "ৌ", aa: "া", ii: "ী", uu: "ূ", ee: "ী",
  oo: "ূ", a: "", i: "ি", u: "ু", e: "ে", o: "ো",
  A: "া", I: "ী", U: "ূ", E: "ে", O: "ো",
};

const ITRANS_MARKS: Record<string, string> = {
  ".n": "ং", ".m": "ং", M: "ং", H: "ঃ", ".N": "ঁ", ".h": "্",
};

const ITRANS_TOKENS = [
  ...Object.keys(ITRANS_CONSONANTS),
  ...Object.keys(ITRANS_VOWELS),
  ...Object.keys(ITRANS_MARKS),
].sort((left, right) => right.length - left.length);

function itransToken(text: string, index: number): string {
  for (const token of ITRANS_TOKENS) {
    if (text.startsWith(token, index)) return token;
  }
  return text[index] ?? "";
}

/** ITRANS typing to Bengali: `rAma` → রাম, `saMskRRita` → সংস্কৃত. */
export function transliterateItrans(source: string): string {
  let out = "";
  for (let index = 0; index < source.length; ) {
    const token = itransToken(source, index);
    if (!token) break;
    const consonant = ITRANS_CONSONANTS[token];
    if (consonant) {
      out += consonant;
      index += token.length;
      const next = itransToken(source, index);
      if (next && ITRANS_MATRAS[next] !== undefined) {
        out += ITRANS_MATRAS[next];
        index += next.length;
      } else if (next && ITRANS_CONSONANTS[next] !== undefined) {
        out += "্";
      }
      continue;
    }
    if (ITRANS_MARKS[token]) out += ITRANS_MARKS[token];
    else if (ITRANS_VOWELS[token]) out += ITRANS_VOWELS[token];
    else out += token;
    index += token.length;
  }
  return out;
}

const BENGALI_TO_ROMAN: Record<string, string> = {
  "অ": "o", "আ": "a", "ই": "i", "ঈ": "ii", "উ": "u", "ঊ": "uu", "ঋ": "ri",
  "এ": "e", "ঐ": "oi", "ও": "o", "ঔ": "ou",
  "ক": "k", "খ": "kh", "গ": "g", "ঘ": "gh", "ঙ": "ng", "চ": "ch", "ছ": "chh",
  "জ": "j", "ঝ": "jh", "ঞ": "n", "ট": "t", "ঠ": "th", "ড": "d", "ঢ": "dh",
  "ণ": "n", "ত": "t", "থ": "th", "দ": "d", "ধ": "dh", "ন": "n", "প": "p",
  "ফ": "ph", "ব": "b", "ভ": "bh", "ম": "m", "য": "y", "র": "r", "ল": "l",
  "শ": "sh", "ষ": "Sh", "স": "s", "হ": "h", "\u09dc": "R", "\u09dd": "Rh", "\u09df": "y",
  "ৎ": "t",
  "া": "a", "ি": "i", "ী": "ii", "ু": "u", "ূ": "uu", "ৃ": "ri", "ে": "e",
  "ৈ": "oi", "ো": "o", "ৌ": "ou",
  "্": "", "ং": "ng", "ঃ": "h", "ঁ": "n", "।": ".",
};

const BENGALI_CONSONANT_CHAR = /[\u0995-\u09B9\u09DC-\u09DF]/;
const BENGALI_FOLLOWING_LETTER = /[\u0985-\u09B9\u09CE\u09DC-\u09DF]/;

/** Bengali to Roman letters, keeping medial inherent 'o' vowels between consonants. */
export function toBanglish(source: string): string {
  const composed = source
    .replace(/\u09a1\u09bc/g, "\u09dc")
    .replace(/\u09a2\u09bc/g, "\u09dd")
    .replace(/\u09af\u09bc/g, "\u09df");
  const chars = [...composed];
  let out = "";
  for (let index = 0; index < chars.length; index += 1) {
    const char = chars[index];
    const mapped = BENGALI_TO_ROMAN[char] ?? char;
    out += mapped;
    if (BENGALI_CONSONANT_CHAR.test(char)) {
      const next = chars[index + 1] ?? "";
      const prev = chars[index - 1] ?? "";
      if (BENGALI_FOLLOWING_LETTER.test(next)) {
        out += "o";
      } else if (prev === "্" && char === "য" && !/[\u09BE-\u09CD\u09D7\u09E2\u09E3]/.test(next)) {
        out += "o";
      }
    }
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
  "খানা",
  "খানি",
  "ছেন",
  "ছিল",
  "ছি",
  "ছে",
  "েরা",
  "ের",
  "কে",
  "তে",
  "রা",
  "ই",
  "ও",
  "ে",
  "র",
].sort((left, right) => right.length - left.length);

const BASE_LETTERS = /[\u0985-\u09B9\u09CE\u09DC-\u09DFA-Za-z0-9]/g;

/** Rule-based stemmer: strips one common inflection, never leaving fewer than two base letters. */
export function stem(word: string): string {
  for (const suffix of SUFFIXES) {
    if (!word.endsWith(suffix)) continue;
    const candidate = word.slice(0, word.length - suffix.length);
    if (candidate.endsWith("্")) continue;
    const baseCount = (candidate.match(BASE_LETTERS) ?? []).length;
    if (baseCount >= 2) return candidate;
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
