import { describe, expect, it } from "vitest";
import { convertBijoy } from "@/lib/conversion/bijoy";
import { analyzeText } from "@/lib/conversion/text";

const BENGALI = /[\u0980-\u09FF]/;

describe("Bijoy / SutonnyMJ conversion", () => {
  it("converts the reference vector from ansibangla", () => {
    expect(convertBijoy("wbwØ©avq")).toBe("নির্দ্বিধায়");
  });

  it("converts plain words", () => {
    expect(convertBijoy("evsjv")).toBe("বাংলা");
    expect(convertBijoy("Avgiv")).toBe("আমরা");
  });

  it("builds o-kar and au-kar from e-kar + aa-kar", () => {
    expect(convertBijoy("‡Kv")).toBe("কো");
    expect(convertBijoy("‡KŠ")).toBe("কৌ");
  });

  it("moves i-kar before its consonant cluster and keeps conjuncts", () => {
    expect(convertBijoy("wK")).toBe("কি");
    expect(convertBijoy("wÿ")).toBe("ক্ষি");
  });

  it("produces Bengali, never the raw ANSI bytes", () => {
    const text = "evsjv‡`‡ki Rb¨ gyw³ ‡hv×v";
    const output = convertBijoy(text);
    expect(BENGALI.test(output)).toBe(true);
    expect(output).not.toMatch(/[¡-ÿ]/);
  });
});

describe("text analysis", () => {
  it("keeps Unicode Bengali untouched", () => {
    const result = analyzeText("জাতীয় শোক দিবস উপলক্ষে আলোচনা সভা");
    expect(result.source).toBe("unicode");
    expect(result.quality).toBe("clean");
    expect(result.text).toContain("শোক দিবস");
  });

  it("repairs legacy Bijoy text and flags it", () => {
    const result = analyzeText("evsjv‡`‡ki Rb¨ gyw³ ‡hv×v");
    expect(result.source).toBe("bijoy");
    expect(result.quality).toBe("repaired");
    expect(result.text).toContain("বাংলাদেশ");
  });

  it("marks pages without a text layer as needing OCR", () => {
    const result = analyzeText("   ");
    expect(result.source).toBe("empty");
    expect(result.quality).toBe("empty");
    expect(result.note).toBeTruthy();
  });
});
