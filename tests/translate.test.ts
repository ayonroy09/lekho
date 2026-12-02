import { afterEach, describe, expect, it, vi } from "vitest";
import { chunkText, providerConfig, TranslationError, translateText } from "@/lib/translate";
import { readConfig, upstreamRequest } from "../server/translate-worker.mjs";

afterEach(() => {
  vi.unstubAllEnvs();
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("providerConfig", () => {
  it("reads only the public proxy URL and model name", () => {
    vi.stubEnv("NEXT_PUBLIC_TRANSLATE_PROXY", "https://translate.example.workers.dev/");
    vi.stubEnv("NEXT_PUBLIC_TRANSLATE_MODEL", "gpt-4o-mini");
    expect(providerConfig()).toEqual({ proxy: "https://translate.example.workers.dev", model: "gpt-4o-mini" });
  });

  it("reports no proxy when the variable is missing", () => {
    vi.stubEnv("NEXT_PUBLIC_TRANSLATE_PROXY", "");
    expect(providerConfig().proxy).toBe("");
  });
});

describe("translateText", () => {
  it("posts to the configured proxy and returns the model answer", async () => {
    vi.stubEnv("NEXT_PUBLIC_TRANSLATE_PROXY", "https://translate.example.workers.dev");
    const fetcher = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      expect(body).toMatchObject({ text: "আমি ভালো আছি।", from: "bn", to: "en" });
      return json({ text: "I am well." });
    }) as unknown as typeof fetch;

    const result = await translateText({ text: "আমি ভালো আছি।", direction: "bn-en", fetcher });
    expect(result).toEqual({ text: "I am well.", engine: "model", hint: null });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("names the missing server variable when the proxy has no key", async () => {
    vi.stubEnv("NEXT_PUBLIC_TRANSLATE_PROXY", "https://translate.example.workers.dev");
    const fetcher = vi.fn(async () => json({ error: "missing_key", missing: "TRANSLATE_API_KEY" }, 503)) as unknown as typeof fetch;

    const failure = translateText({ text: "হ্যালো", direction: "bn-en", fetcher });
    await expect(failure).rejects.toBeInstanceOf(TranslationError);
    await expect(failure).rejects.toMatchObject({ missing: "TRANSLATE_API_KEY" });
    await expect(failure).rejects.toThrow(/TRANSLATE_API_KEY/);
  });

  it("says which variable is missing when no proxy is built in", async () => {
    vi.stubEnv("NEXT_PUBLIC_TRANSLATE_PROXY", "");
    const fetcher = vi.fn(async () => json({ responseData: { translatedText: "Hello" } })) as unknown as typeof fetch;

    const result = await translateText({ text: "হ্যালো", direction: "bn-en", fetcher });
    expect(result.engine).toBe("public");
    expect(result.hint).toContain("NEXT_PUBLIC_TRANSLATE_PROXY");
    expect(result.hint).toContain("TRANSLATE_API_KEY");
    expect(String((fetcher as unknown as { mock: { calls: string[][] } }).mock.calls[0][0])).toContain("mymemory");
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

describe("translation worker", () => {
  it("names the key it needs when the environment has none", () => {
    expect(readConfig({}).missing).toBe("TRANSLATE_API_KEY");
    expect(readConfig({}).model).toBe("gpt-4o-mini");
  });

  it("builds an upstream call that keeps the key in the server header only", () => {
    const config = readConfig({ TRANSLATE_API_KEY: "secret-value", TRANSLATE_MODEL: "model-x" });
    expect(config.missing).toBeNull();
    const request = upstreamRequest(config, { text: "হ্যালো", from: "bn", to: "en" });
    expect(request.url).toBe("https://api.openai.com/v1/chat/completions");
    expect(request.init.headers.authorization).toBe("Bearer secret-value");
    expect(request.init.body).toContain("model-x");
    expect(request.init.body).toContain("Bengali");
    expect(request.init.body).toContain("English");
  });

  it("refuses a translation call when the key is absent", async () => {
    const worker = (await import("../server/translate-worker.mjs")).default;
    const response = await worker.fetch(
      new Request("https://translate.example/", { method: "POST", body: JSON.stringify({ text: "হ্যালো" }) }),
      {},
    );
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ missing: "TRANSLATE_API_KEY" });
  });
});
