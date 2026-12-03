import { describe, expect, it } from "vitest";
import {
  stem,
  stopwordCounts,
  toAsciiDigits,
  toBanglaDigits,
  transliterate,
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
});

describe("Bengali stemmer", () => {
  it("strips one inflection but not below three letters", () => {
    expect(stem("মানুষের")).toBe("মানুষ");
    expect(stem("বইগুলো")).toBe("বই");
    expect(stem("বই")).toBe("বই");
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
