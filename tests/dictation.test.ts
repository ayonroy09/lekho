import { describe, expect, it, vi } from "vitest";
import { appendDictation, dictationError } from "@/lib/dictation";

describe("appendDictation", () => {
  it("adds a space when the page text does not end in whitespace", () => {
    expect(appendDictation("আমি লিখছি", "নতুন কথা।")).toBe("আমি লিখছি নতুন কথা।");
  });

  it("does not double a space that is already there", () => {
    expect(appendDictation("আমি লিখছি ", "নতুন কথা।")).toBe("আমি লিখছি নতুন কথা।");
  });

  it("returns the dictation alone for an empty page", () => {
    expect(appendDictation("   ", "প্রথম কথা।")).toBe("প্রথম কথা।");
  });

  it("ignores an empty phrase", () => {
    expect(appendDictation("লেখা", "  ")).toBe("লেখা");
  });
});

describe("dictationError", () => {
  it("explains a denied microphone", () => {
    expect(dictationError("not-allowed")).toContain("অনুমতি");
  });

  it("says nothing for a deliberate stop", () => {
    expect(dictationError("aborted")).toBeNull();
  });

  it("falls back to the raw code", () => {
    expect(dictationError("something-new")).toContain("something-new");
  });
});

describe("startDictation", () => {
  it("hands over final phrases only and stops cleanly", async () => {
    const instance = {
      lang: "",
      continuous: false,
      interimResults: false,
      start: vi.fn(),
      stop: vi.fn(),
      abort: vi.fn(),
      onresult: null as unknown,
      onerror: null as unknown,
      onend: null as unknown,
    };
    const { startDictation } = await import("@/lib/dictation");
    const final = vi.fn();
    const interim = vi.fn();
    const dictation = startDictation(
      { onFinal: final, onInterim: interim },
      () => instance as never,
    );
    expect(instance.lang).toBe("bn-BD");
    expect(instance.continuous).toBe(true);

    const handler = instance.onresult as (event: unknown) => void;
    handler({
      resultIndex: 0,
      results: [
        { isFinal: true, 0: { transcript: "প্রথম বাক্য", confidence: 0.9 } },
        { isFinal: false, 0: { transcript: "দ্বিতীয়" } },
      ],
    });
    expect(final).toHaveBeenCalledWith("প্রথম বাক্য");
    expect(interim).toHaveBeenCalledWith("দ্বিতীয়");

    dictation.stop();
    expect(instance.stop).toHaveBeenCalled();
    expect(instance.onresult).toBeNull();
  });
});
