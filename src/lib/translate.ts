/**
 * Translation with two engines.
 *
 * `model` is the one that matters: the browser only knows a proxy URL
 * (`NEXT_PUBLIC_TRANSLATE_PROXY`); the provider key lives in the deployment that answers that URL
 * (see `server/translate-worker.mjs`, which reads `TRANSLATE_API_KEY`). Nothing secret can reach
 * this module, because a static export only ever inlines `NEXT_PUBLIC_*` values.
 *
 * `public` is the free MyMemory service, used when no proxy is configured. It needs no key but is
 * rate limited, so the app says so instead of pretending it is the model engine.
 */
export type Direction = "bn-en" | "en-bn";

export const PROXY_VARIABLE = "NEXT_PUBLIC_TRANSLATE_PROXY";
export const MODEL_VARIABLE = "NEXT_PUBLIC_TRANSLATE_MODEL";
export const KEY_VARIABLE = "TRANSLATE_API_KEY";

export type ProviderConfig = { proxy: string; model: string };

export function providerConfig(): ProviderConfig {
  const proxy = (process.env.NEXT_PUBLIC_TRANSLATE_PROXY ?? "").trim().replace(/\/+$/, "");
  const model = (process.env.NEXT_PUBLIC_TRANSLATE_MODEL ?? "").trim();
  return { proxy, model };
}

export type Translation = { text: string; engine: "model" | "public"; hint: string | null };

export class TranslationError extends Error {
  /** Name of the environment variable the operator has to set, when that is the problem. */
  readonly missing: string | null;

  constructor(message: string, missing: string | null = null) {
    super(message);
    this.name = "TranslationError";
    this.missing = missing;
  }
}

/** Splits on sentence ends so a long page can be sent in pieces without cutting words in half. */
export function chunkText(text: string, size = 1600): string[] {
  const clean = text.replace(/[ \t]+/g, " ").trim();
  if (clean.length <= size) return clean ? [clean] : [];
  const chunks: string[] = [];
  let rest = clean;
  while (rest.length > size) {
    const window = rest.slice(0, size);
    const cut = Math.max(
      window.lastIndexOf("। "),
      window.lastIndexOf("।"),
      window.lastIndexOf(". "),
      window.lastIndexOf("\n"),
    );
    const at = cut > size * 0.4 ? cut + 1 : window.lastIndexOf(" ");
    const split = at > 0 ? at : size;
    chunks.push(rest.slice(0, split).trim());
    rest = rest.slice(split).trim();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

async function readJson(response: Response): Promise<Record<string, unknown> | null> {
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function serverMessage(status: number, payload: Record<string, unknown> | null): TranslationError {
  const missing = typeof payload?.missing === "string" ? payload.missing : null;
  if (missing) {
    return new TranslationError(
      `অনুবাদ সার্ভারে চাবি নেই বা ভুল — ${missing} সেট করুন (চাবি শুধু সার্ভারে থাকে, ব্রাউজারে যায় না)।`,
      missing,
    );
  }
  const reason = typeof payload?.error === "string" ? ` (${payload.error})` : "";
  const detail = typeof payload?.detail === "string" ? ` — ${payload.detail}` : "";
  return new TranslationError(`অনুবাদ সার্ভার ${status} ফিরিয়ে দিয়েছে${reason}${detail}।`);
}

async function translateWithModel(
  text: string,
  direction: Direction,
  config: ProviderConfig,
  fetcher: typeof fetch,
  signal?: AbortSignal,
): Promise<string> {
  const [from, to] = direction === "bn-en" ? ["bn", "en"] : ["en", "bn"];
  const pieces: string[] = [];
  for (const chunk of chunkText(text, 1600)) {
    const response = await fetcher(config.proxy, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: chunk, from, to, model: config.model || undefined }),
      signal,
    });
    const payload = await readJson(response);
    if (!response.ok) throw serverMessage(response.status, payload);
    const output = typeof payload?.text === "string" ? payload.text.trim() : "";
    if (!output) throw new TranslationError("অনুবাদ সার্ভার খালি উত্তর দিয়েছে।");
    pieces.push(output);
  }
  return pieces.join("\n\n");
}

async function translateWithMyMemory(
  text: string,
  direction: Direction,
  fetcher: typeof fetch,
  signal?: AbortSignal,
): Promise<string> {
  const pair = direction === "bn-en" ? "bn|en" : "en|bn";
  const pieces: string[] = [];
  for (const chunk of chunkText(text, 450)) {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=${pair}`;
    const response = await fetcher(url, { signal });
    if (!response.ok) {
      throw new TranslationError(`MyMemory ${response.status} ফিরিয়ে দিয়েছে (সাধারণত দিনে ব্যবহারের সীমা)।`);
    }
    const payload = (await response.json()) as {
      responseData?: { translatedText?: string };
      responseStatus?: number;
    };
    const output = payload.responseData?.translatedText?.trim();
    if (!output) throw new TranslationError("MyMemory খালি উত্তর দিয়েছে।");
    pieces.push(output);
  }
  return pieces.join("\n\n");
}

export async function translateText(input: {
  text: string;
  direction: Direction;
  signal?: AbortSignal;
  fetcher?: typeof fetch;
}): Promise<Translation> {
  const config = providerConfig();
  const fetcher = input.fetcher ?? fetch;
  if (config.proxy) {
    const text = await translateWithModel(input.text, input.direction, config, fetcher, input.signal);
    return { text, engine: "model", hint: null };
  }
  const text = await translateWithMyMemory(input.text, input.direction, fetcher, input.signal);
  return {
    text,
    engine: "public",
    hint: `মডেল অনুবাদ বন্ধ আছে: ${PROXY_VARIABLE} সেট করুন। চাবি (${KEY_VARIABLE}) শুধু অনুবাদ সার্ভারে রাখুন।`,
  };
}
