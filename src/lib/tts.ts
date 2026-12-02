/**
 * Downloadable speech. The browser can read text aloud on its own, but it cannot hand back an
 * audio file, so the download goes through a small proxy that holds the provider key
 * (`server/tts-worker.mjs`, key in `TTS_API_KEY`). The page only ever knows the proxy URL.
 */
export const TTS_PROXY_VARIABLE = "NEXT_PUBLIC_TTS_PROXY";
export const TTS_KEY_VARIABLE = "TTS_API_KEY";

export type TtsConfig = { proxy: string; voice: string };

export function ttsConfig(): TtsConfig {
  return {
    proxy: (process.env.NEXT_PUBLIC_TTS_PROXY ?? "").trim().replace(/\/+$/, ""),
    voice: (process.env.NEXT_PUBLIC_TTS_VOICE ?? "").trim(),
  };
}

export class TtsError extends Error {
  readonly missing: string | null;

  constructor(message: string, missing: string | null = null) {
    super(message);
    this.name = "TtsError";
    this.missing = missing;
  }
}

/** Keeps each request inside the proxy's 4000-character limit. */
export function audioChunks(text: string, size = 2500): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const out: string[] = [];
  let rest = clean;
  while (rest.length > size) {
    const window = rest.slice(0, size);
    const cut = Math.max(window.lastIndexOf("। "), window.lastIndexOf("।"), window.lastIndexOf(" "));
    const at = cut > size * 0.4 ? cut + 1 : size;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) out.push(rest);
  return out;
}

export async function synthesize(text: string, options: { signal?: AbortSignal; fetcher?: typeof fetch } = {}): Promise<Blob> {
  const config = ttsConfig();
  if (!config.proxy) {
    throw new TtsError(
      `অডিও ফাইল বানাতে ${TTS_PROXY_VARIABLE} সেট করা দরকার; চাবি (${TTS_KEY_VARIABLE}) শুধু সার্ভারে থাকে। এখন ব্রাউজারেই পড়ে শোনানো যাবে।`,
      TTS_PROXY_VARIABLE,
    );
  }
  const fetcher = options.fetcher ?? fetch;
  const parts: ArrayBuffer[] = [];
  for (const chunk of audioChunks(text)) {
    const response = await fetcher(config.proxy, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: chunk, voice: config.voice || undefined }),
      signal: options.signal,
    });
    if (!response.ok) {
      let payload: Record<string, unknown> | null = null;
      try {
        payload = (await response.json()) as Record<string, unknown>;
      } catch {
        payload = null;
      }
      const missing = typeof payload?.missing === "string" ? payload.missing : null;
      if (missing) {
        throw new TtsError(`অডিও সার্ভারে চাবি নেই — ${missing} সেট করুন।`, missing);
      }
      const detail = typeof payload?.detail === "string" ? ` — ${payload.detail}` : "";
      throw new TtsError(`অডিও সার্ভার ${response.status} ফিরিয়ে দিয়েছে${detail}।`);
    }
    parts.push(await response.arrayBuffer());
  }
  return new Blob(parts, { type: "audio/mpeg" });
}
