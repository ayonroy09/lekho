import { describe, expect, it } from "vitest";
import { banglaVoices, pickVoice, speechChunks } from "@/lib/speech";

const voice = (name: string, lang: string) => ({ name, lang }) as SpeechSynthesisVoice;

describe("banglaVoices", () => {
  it("orders bn-BD before bn-IN before other Bengali tags", () => {
    const ranked = banglaVoices([voice("Bangla", "bn-IN"), voice("Bangla", "bn"), voice("Bangla", "bn-BD")]);
    expect(ranked.map((entry) => entry.voice.lang)).toEqual(["bn-BD", "bn-IN", "bn"]);
    expect(ranked[0].exact).toBe(true);
    expect(ranked[1].exact).toBe(false);
  });

  it("ignores English and other languages", () => {
    expect(banglaVoices([voice("Samantha", "en-US"), voice("Ting-Ting", "zh-CN")])).toEqual([]);
  });

  it("returns null instead of picking a non-Bengali voice", () => {
    expect(pickVoice([voice("Samantha", "en-US")])).toBeNull();
  });
});

describe("speechChunks", () => {
  it("splits on dandas and keeps every sentence", () => {
    const chunks = speechChunks("প্রথম বাক্য। দ্বিতীয় বাক্য। তৃতীয় বাক্য।", 30);
    expect(chunks.join(" ")).toContain("তৃতীয় বাক্য।");
    expect(chunks.every((chunk) => chunk.length <= 30)).toBe(true);
  });

  it("hard-splits a single sentence that is longer than the limit", () => {
    const long = "অ".repeat(25);
    const chunks = speechChunks(long, 10);
    expect(chunks).toEqual(["অ".repeat(10), "অ".repeat(10), "অ".repeat(5)]);
  });

  it("returns nothing for blank text", () => {
    expect(speechChunks("   ")).toEqual([]);
  });
});
