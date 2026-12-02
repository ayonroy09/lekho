import { afterEach, describe, expect, it, vi } from "vitest";
import { audioChunks, synthesize, TtsError, ttsConfig } from "@/lib/tts";
import { readTtsConfig, ttsUpstream } from "../server/tts-worker.mjs";

afterEach(() => vi.unstubAllEnvs());

describe("ttsConfig", () => {
  it("reads only the public proxy URL and voice", () => {
    vi.stubEnv("NEXT_PUBLIC_TTS_PROXY", "https://tts.example.workers.dev/");
    vi.stubEnv("NEXT_PUBLIC_TTS_VOICE", "shimmer");
    expect(ttsConfig()).toEqual({ proxy: "https://tts.example.workers.dev", voice: "shimmer" });
  });
});

describe("synthesize", () => {
  it("names the variable to set when no proxy is configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_TTS_PROXY", "");
    const failure = synthesize("হ্যালো");
    await expect(failure).rejects.toBeInstanceOf(TtsError);
    await expect(failure).rejects.toMatchObject({ missing: "NEXT_PUBLIC_TTS_PROXY" });
  });

  it("posts each chunk and joins the audio bytes", async () => {
    vi.stubEnv("NEXT_PUBLIC_TTS_PROXY", "https://tts.example.workers.dev");
    const fetcher = vi.fn(async (_url: string, init: RequestInit) => {
      expect(JSON.parse(String(init.body)).text).toBeTruthy();
      return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { "content-type": "audio/mpeg" } });
    }) as unknown as typeof fetch;
    const blob = await synthesize("প্রথম বাক্য। দ্বিতীয় বাক্য।", { fetcher });
    expect(blob.type).toBe("audio/mpeg");
    expect(blob.size).toBe(3);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("reports the missing server key the proxy names", async () => {
    vi.stubEnv("NEXT_PUBLIC_TTS_PROXY", "https://tts.example.workers.dev");
    const fetcher = vi.fn(async () =>
      new Response(JSON.stringify({ error: "missing_key", missing: "TTS_API_KEY" }), { status: 503 }),
    ) as unknown as typeof fetch;
    const failure = synthesize("হ্যালো", { fetcher });
    await expect(failure).rejects.toMatchObject({ missing: "TTS_API_KEY" });
    await expect(failure).rejects.toThrow(/TTS_API_KEY/);
  });
});

describe("audioChunks", () => {
  it("never exceeds the proxy limit and keeps the text", () => {
    const text = "বাংলা বাক্য। ".repeat(400).trim();
    const chunks = audioChunks(text, 500);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 520)).toBe(true);
    expect(chunks.join(" ").replace(/\s+/g, " ")).toBe(text.replace(/\s+/g, " "));
  });
});

describe("tts worker", () => {
  it("names TTS_API_KEY when the environment has none", () => {
    expect(readTtsConfig({}).missing).toBe("TTS_API_KEY");
    expect(readTtsConfig({}).voice).toBe("alloy");
  });

  it("keeps the key in the server-side header", () => {
    const config = readTtsConfig({ TTS_API_KEY: "secret-value", TTS_VOICE: "nova" });
    const request = ttsUpstream(config, { text: "হ্যালো" });
    expect(request.url).toBe("https://api.openai.com/v1/audio/speech");
    expect(request.init.headers.authorization).toBe("Bearer secret-value");
    expect(request.init.body).toContain('"voice":"nova"');
    expect(request.init.body).toContain('"response_format":"mp3"');
  });

  it("refuses without a key", async () => {
    const worker = (await import("../server/tts-worker.mjs")).default;
    const response = await worker.fetch(
      new Request("https://tts.example/", { method: "POST", body: JSON.stringify({ text: "হ্যালো" }) }),
      {},
    );
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ missing: "TTS_API_KEY" });
  });
});
