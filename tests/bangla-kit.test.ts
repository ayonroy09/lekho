import { describe, expect, it } from "vitest";
import {
  stem,
  stopwordCounts,
  toAsciiDigits,
  toBanglaDigits,
  toBanglish,
  transliterate,
  transliterateItrans,
} from "@/lib/bangla-kit";

describe("Avro-style transliteration", () => {
  it("types common words the way Avro does", () => {
    expect(transliterate("ami")).toBe("আমি");
    expect(transliterate("tumi")).toBe("তুমি");
    expect(transliterate("bangla")).toBe("বাংলা");
  });

  it("keeps a consonant cluster with a hasanta", () => {
    expect(transliterate("kk")).toContain("্");
  });

  it("builds real conjuncts and reads the schwa the way writers type it", () => {
    expect(transliterate("akkash")).toBe("আক্কাশ");
    expect(transliterate("shundor")).toBe("শুন্দর");
    expect(transliterate("skul")).toBe("স্কুল");
    expect(transliterate("khela")).toBe("খেলা");
    expect(transliterate("muRi")).toBe("মুড়ি");
    expect(transliterate("kemon acho")).toBe("কেমন আছো");
    expect(transliterate("kemon acho?")).toBe("কেমন আছো?");
    expect(transliterate("bhalo,")).toBe("ভালো,");
    expect(transliterate("bhalo")).toBe("ভালো");
    expect(transliterate("spring")).not.toContain("\u200C");
    expect(transliterate("Train")).toContain("ট্র");
    expect(transliterate("2026e")).toBe("২০২৬এ");
  });
});

describe("ITRANS transliteration", () => {
  it("builds vowels, matras and conjuncts the ITRANS way", () => {
    expect(transliterateItrans("rAma")).toBe("রাম");
    expect(transliterateItrans("rAm")).toBe("রাম");
    expect(transliterateItrans("rAm, sItA")).toBe("রাম, সীতা");
    expect(transliterateItrans("saMskRRita")).toBe("সংস্কৃত");
    expect(transliterateItrans("j~nAna")).toBe("জ্ঞান");
    expect(transliterateItrans("kShetra")).toBe("ক্ষেত্র");
  });
});

describe("Bengali to Roman", () => {
  it("romanizes words with the usual Avro conventions", () => {
    expect(toBanglish("আমি বাংলা লিখি")).toBe("ami bangla likhi");
    expect(toBanglish("বাংলাদেশ")).toBe("bangladesh");
    expect(toBanglish("মুড়ি")).toBe("muRi");
    expect(toBanglish("কলম")).toBe("kolom");
    expect(toBanglish("কেমন")).toBe("kemon");
    expect(toBanglish("সকাল")).toBe("sokal");
    expect(toBanglish("করা")).toBe("kora");
  });
});

describe("Bengali stemmer", () => {
  it("strips inflections without mangling short root words", () => {
    expect(stem("মানুষের")).toBe("মানুষ");
    expect(stem("মানুষেরা")).toBe("মানুষ");
    expect(stem("বইগুলো")).toBe("বই");
    expect(stem("পড়ছে")).toBe("পড়");
    expect(stem("বই")).toBe("বই");
    expect(stem("আমি")).toBe("আমি");
    expect(stem("ভাই")).toBe("ভাই");
  });
});

describe("stopwords and numerals", () => {
  it("counts stopwords and ignores other words", () => {
    expect(stopwordCounts("আমি এবং তুমি")).toEqual([
      { word: "আমি", count: 1 },
      { word: "এবং", count: 1 },
      { word: "তুমি", count: 1 },
    ]);
  });

  it("converts digits both ways", () => {
    expect(toBanglaDigits("2026")).toBe("২০২৬");
    expect(toAsciiDigits("২০২৬")).toBe("2026");
  });
});
