import { describe, expect, it, vi } from "vitest";
import { chunkText, TranslationError, translateText } from "@/lib/translate";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("translateText", () => {
  it("translates directly in the browser via MyMemory", async () => {
    const fetcher = vi.fn(async () => json({ responseStatus: 200, responseData: { translatedText: "Hello" } })) as unknown as typeof fetch;

    const result = await translateText({ text: "হ্যালো", direction: "bn-en", fetcher });
    expect(result).toEqual({ text: "Hello", engine: "public", hint: null });
    expect(String((fetcher as unknown as { mock: { calls: string[][] } }).mock.calls[0][0])).toContain("mymemory");
  });

  it("rejects MyMemory quota warnings instead of returning warning text as translation", async () => {
    const fetcher = vi.fn(async () =>
      json({
        responseStatus: 429,
        responseDetails: "MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY.",
        responseData: { translatedText: "MYMEMORY WARNING..." },
      }),
    ) as unknown as typeof fetch;

    await expect(translateText({ text: "হ্যালো", direction: "bn-en", fetcher })).rejects.toBeInstanceOf(TranslationError);
  });
});

describe("chunkText", () => {
  it("splits long text on sentence ends without losing characters", () => {
    const text = "প্রথম বাক্য। ".repeat(200).trim();
    const chunks = chunkText(text, 200);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 220)).toBe(true);
    expect(chunks.join(" ").replace(/\s+/g, " ")).toBe(text.replace(/\s+/g, " "));
  });
});
