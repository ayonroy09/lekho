/**
 * Browser-only translation using the public MyMemory API when the user clicks Translate.
 * Nothing is stored on any Lekho backend or server.
 */
export type Direction = "bn-en" | "en-bn";

export type Translation = { text: string; engine: "public"; hint: string | null };

export class TranslationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TranslationError";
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
      responseDetails?: string;
    };
    if (typeof payload.responseStatus === "number" && payload.responseStatus >= 400) {
      throw new TranslationError(
        payload.responseStatus === 429
          ? "MyMemory-র দৈনিক অনুবাদের সীমা পূর্ণ হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।"
          : `অনুবাদ করা যায়নি (${payload.responseDetails || payload.responseStatus})।`,
      );
    }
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
  const fetcher = input.fetcher ?? fetch;
  const text = await translateWithMyMemory(input.text, input.direction, fetcher, input.signal);
  return {
    text,
    engine: "public",
    hint: null,
  };
}
