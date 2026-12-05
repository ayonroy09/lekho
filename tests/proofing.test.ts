import { describe, expect, it } from "vitest";
import { applyIssue, applySafeFixes, proofread, suggestWords } from "@/lib/proofing";

const rules = (text: string) => proofread(text).map((issue) => issue.rule);
const first = (text: string, rule: string) => proofread(text).find((issue) => issue.rule === rule);

describe("orthography", () => {
  it("moves a pre-base i-kar behind its consonant cluster", () => {
    const issue = first("িক করব", "pre-kar");
    expect(issue?.before).toBe("িক");
    expect(issue?.after).toBe("কি");
    expect(applySafeFixes("িক করব")).toBe("কি করব");
  });

  it("does not touch a real word that merely starts with a consonant and i-kar", () => {
    expect(rules("বিভিন্ন")).not.toContain("pre-kar");
  });

  it("uses the Bangla Academy form for a lexicon word", () => {
    const issue = first("তিনি একজন পন্ডিত", "lexicon");
    expect(issue?.after).toBe("পণ্ডিত");
    expect(issue?.safe).toBe(true);
    expect(issue?.message).toContain("পণ্ডিত");
  });

  it("prefers the long u in দূর্বল", () => {
    expect(applySafeFixes("দূর্বল শরীর")).toBe("দুর্বল শরীর");
  });
});

describe("repeats and punctuation", () => {
  it("drops a word typed twice", () => {
    const issue = first("আমি আমি যাব", "repeated-word");
    expect(issue?.after).toBe("আমি");
    expect(applySafeFixes("আমি আমি যাব")).toBe("আমি যাব");
  });

  it("adds the missing space after a danda", () => {
    expect(applySafeFixes("বাংলা।আমরা")).toBe("বাংলা। আমরা");
  });

  it("removes the space before a comma and joins doubled commas", () => {
    expect(applySafeFixes("লেখা ,, ভালো")).toBe("লেখা, ভালো");
  });

  it("leaves a legitimate danda pair at the end of the text alone", () => {
    expect(rules("সমাপ্ত।।")).not.toContain("double-danda");
  });

  it("does not flag a prefix match across adjacent words as repeated-word", () => {
    expect(rules("কার কারখানা এটি")).not.toContain("repeated-word");
  });

  it("does not apply whole-word lexicon fixes inside inflected words", () => {
    expect(rules("আমি খুজতে গেলাম")).not.toContain("lexicon");
  });

  it("catches orphaned vowel signs at word start", () => {
    expect(rules("শুরুতে া আছে")).toContain("vowel-sign");
  });
});

describe("numbers and dates", () => {
  it("turns Western digits inside Bengali prose into Bengali digits", () => {
    const issue = first("২০২৪ সালে 12 জন আসবে", "ascii-numeral");
    expect(issue?.after).toBe("১২");
    expect(applySafeFixes("২০২৪ সালে 12 জন আসবে")).toBe("২০২৪ সালে ১২ জন আসবে");
  });

  it("leaves digits that sit inside a Latin token alone", () => {
    expect(rules("PDF2 ফাইল")).not.toContain("ascii-numeral");
  });

  it("writes a numeric date out in words as an optional edit", () => {
    const issue = first("আজ 12/03/2025 তারিখ", "numeric-date");
    expect(issue?.after).toBe("১২ মার্চ ২০২৫");
    expect(issue?.safe).toBe(false);
  });

  it("normalises a time written with a full stop", () => {
    const issue = first("সকাল 9.30 টায়", "time");
    expect(issue?.after).toBe("৯:৩০ টা");
  });
});

describe("suggestions", () => {
  it("suggests a close known word for a typo", () => {
    expect(suggestWords("বাংলাদশ")).toContain("বাংলাদেশ");
  });

  it("does not suggest a bare stem for an inflected form", () => {
    expect(suggestWords("বাংলার")).toEqual([]);
  });

  it("treats ঢাকা as its own word, not a typo of টাকা", () => {
    expect(suggestWords("ঢাকা")).toEqual([]);
  });

  it("does not flag identifiers on a Latin-heavy line", () => {
    expect(rules("BG.00,0000,008 2>,003,2b-\nবাংলা লিখতে হবে")).not.toContain("ascii-numeral");
  });

  it("marks suggestions as advisory, never safe", () => {
    const issue = first("বাংলাদশ আমার দেশ", "suggestion");
    expect(issue?.after).toBe("বাংলাদেশ");
    expect(issue?.safe).toBe(false);
  });
});

describe("applying one issue", () => {
  it("finds the wording again when the text has moved since the check", () => {
    const issue = first("পন্ডিত", "lexicon")!;
    const moved = "নতুন কথা। " + "পন্ডিত";
    expect(applyIssue(moved, issue)).toBe("নতুন কথা। পণ্ডিত");
  });

  it("returns the text untouched when the original wording is gone", () => {
    const issue = first("পন্ডিত", "lexicon")!;
    expect(applyIssue("সম্পূর্ণ অন্য লেখা", issue)).toBe("সম্পূর্ণ অন্য লেখা");
  });

  it("never applies an advisory-only issue", () => {
    const issue = proofread("শুরুতে ে আছে").find((entry) => entry.rule === "vowel-sign")!;
    expect(issue.after).toBeNull();
    expect(applyIssue("শুরুতে ে আছে", issue)).toBe("শুরুতে ে আছে");
  });
});
