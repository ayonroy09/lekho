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

  it("keeps banglakit's corpus vectors: la-phala, reph, dash and khanda-ta", () => {
    expect(convertBijoy("¯\u00adyBm")).toBe("স্লুইস");
    expect(convertBijoy("D‡j\u00adL¨")).toBe("উল্লেখ্য");
    expect(convertBijoy("Kv\u00adiY")).toBe("কা\u00adরণ");
    expect(convertBijoy("Aw¹")).toBe("অগ্নি");
    expect(convertBijoy("IqvU&©")).toBe("ওয়ার্ট্");
    expect(convertBijoy("‡`kÑ")).toBe("দেশ-");
  });

  it("gives a run-initial visarga a base so it keeps its dotted circle", () => {
    expect(convertBijoy("t ")).toBe("\u00a0ঃ ");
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

  it("keeps an English line that sits inside a Bijoy page", () => {
    const result = analyzeText("evsjv‡`k miKvi\nDepartment of Environment\nevsjv‡`k");
    expect(result.source).toBe("bijoy");
    expect(result.text).toContain("Department of Environment");
    expect(result.text).toContain("বাংলাদেশ সরকার");
  });

  it("keeps an English word inside a Bijoy line without turning its slot into digits", () => {
    const result = analyzeText("evsjv‡`k miKvi Environment †c‡q‡Q");
    expect(result.source).toBe("bijoy");
    expect(result.text).toContain("Environment");
    expect(result.text).toContain("বাংলাদেশ সরকার");
  });

  it("sends a punctuation-dense Latin glyph layer to OCR instead of repairing it", () => {
    const soup =
      "xk?Q w!e+rt {as}df P!q. zz,;--@@ yy?+bb p{l!la. qq.,.N! xk?Q w!e+rt {as}df P!q. zz,;--@@ yy?+bb";
    const result = analyzeText(soup);
    expect(result.quality).toBe("garbled");
    expect(result.text).toBe("");
  });

  it("sends a real scan's glyph layer to OCR even though it contains vowel pairs", () => {
    const soup = [
      "jdm ss?E !q+aa.",
      "rrc6rq6l n(ftin -Fr.",
      "nfir s iise{ffi q1rrign",
      "P{l!la. fi.,.Ns!",
      "www.donm.oov.Dd",
      "+.&,rc,--,@gs@. s qd",
      "FsnEE! F{ffE! dlc 6,nn,",
      "frB: PMIS srsroE { P.EoDl Dara sh..r",
    ].join("\n");
    const result = analyzeText(soup);
    expect(result.quality).toBe("garbled");
    expect(result.text).toBe("");
  });

  it("still treats real English prose as clean text", () => {
    const english =
      "The Ministry of Environment, Forest and Climate Change has issued a circular about the Personal Data Sheet. All officers must update their information and send a readable PDF copy, otherwise the application will not be accepted.";
    expect(analyzeText(english).quality).toBe("clean");
  });

  it("sends a mostly-Bengali layer with Latin fragments inside words to a re-read", () => {
    const page = [
      "উপর্যুক্ত বিষয়ের পরিপ্রেক্ষিতে জানানো যাচ্ছে যে, দাপ্তরিক কার্যক্রম Ayer পরিচালনা, মানবসম্পদ ব্যবস্থাপনা এবং",
      "প্রয়োজনীয় তথ্য ও প্রমাণক সংশ্লিষ্ট £1)9-এর Ace! সংযুক্ত করে নিজ নিজ বিভাগের নির্ধারিত ই-মেইল ঠিকানায় পাঠাতে হবে।",
      "চ05-এর তথ্য হালনাগাদ করার জন্য বিশেষভাবে নির্দেশ প্রদান করা হলো:",
      "প্রমাণক সংযুক্তকরণ: প্রয়োজনীয় ক্ষেত্রে তখোর সমর্থনে সংশ্লিষ্ট কাগজপত্র ও প্রমাণক BIA করে সংযুক্ত করতে হবে।",
      "ই-মেইল-17)07)001117.00৬.)0",
    ].join("\n");
    const result = analyzeText(page);
    expect(result.quality).toBe("garbled");
    expect(result.text).toBe("");
  });

  it("keeps real English words, URLs and e-mail addresses inside Bengali prose", () => {
    const page = [
      "সকল কর্মকর্তা PMIS system এ Personal Data Sheet হালনাগাদ করবেন।",
      "ঠিকানা: www.dgnm.gov.bd এবং ই-মেইল dhakadiv@dgnm.gov.bd, chattogramdiv@dgnm.gov.bd।",
      "নং- ৪৫.০৩.০০০০.০০৬.৯৯.০০২,২৬- ৭ তারিখ: ১৫/১১/২০২৬ খ্রিস্টাব্দ",
    ].join("\n");
    const result = analyzeText(page);
    expect(result.quality).toBe("clean");
    expect(result.text).toContain("PMIS");
  });

  it("marks pages without a text layer as needing OCR", () => {
    const result = analyzeText("   ");
    expect(result.source).toBe("empty");
    expect(result.quality).toBe("empty");
    expect(result.note).toBeTruthy();
  });
});
