import { describe, expect, it } from "vitest";
import { applySafeFixes, checkText, textStats } from "@/lib/spelling";

describe("checkText", () => {
  it("finds a vowel sign left at the start of a word", () => {
    const findings = checkText("আমরা েরপোর্ট পড়লাম");
    expect(findings.some((finding) => finding.rule === "vowel-sign")).toBe(true);
  });

  it("finds a dangling hasanta", () => {
    const findings = checkText("শব্দটা ক্ ");
    expect(findings.some((finding) => finding.rule === "hasanta")).toBe(true);
  });

  it("finds stray zero-width joiners", () => {
    const findings = checkText("বাংলা\u200Cদেশ");
    expect(findings.some((finding) => finding.rule === "zero-width")).toBe(true);
  });

  it("finds Latin letters glued into a Bengali word", () => {
    expect(checkText("বাংলাdesh").some((finding) => finding.rule === "mixed-script")).toBe(true);
  });

  it("stays quiet on clean Bengali prose", () => {
    expect(checkText("বাংলাদেশের স্বাধীনতা সংগ্রামের ইতিহাস দীর্ঘ। আমরা গর্বিত।")).toEqual([]);
  });
});

describe("applySafeFixes", () => {
  it("collapses spacing and removes stray joiners without touching letters", () => {
    const fixed = applySafeFixes("বাংলা\u200Cদেশ  একটি   দেশ , ভালো");
    expect(fixed).toBe("বাংলাদেশ একটি দেশ, ভালো");
  });
});

describe("textStats", () => {
  it("counts words, sentences and the Bangla share", () => {
    const stats = textStats("আমি বাংলায় লিখি। Are you reading?");
    expect(stats.words).toBe(6);
    expect(stats.sentences).toBe(2);
    expect(stats.banglaRatio).toBeGreaterThan(40);
    expect(stats.banglaRatio).toBeLessThan(100);
  });
});
