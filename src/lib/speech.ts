/**
 * Bengali speech with the browser's own engine.
 *
 * Chrome, Safari and Edge ship a Bangla voice on most systems; Firefox on Linux often ships none.
 * A missing voice is reported, never silently replaced by an English reader that mangles Bangla.
 */
export type VoiceChoice = { voice: SpeechSynthesisVoice; label: string; exact: boolean };

export function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** Voices that can read Bangla, best match first (bn-BD before bn-IN before a bare `bn`). */
export function banglaVoices(voices: SpeechSynthesisVoice[]): VoiceChoice[] {
  const scored = voices
    .map((voice) => {
      const lang = voice.lang.toLowerCase().replace("_", "-");
      if (!lang.startsWith("bn")) return null;
      const exact = lang === "bn-bd";
      return { voice, label: `${voice.name} (${voice.lang})`, exact, rank: exact ? 0 : lang === "bn-in" ? 1 : 2 };
    })
    .filter((entry): entry is VoiceChoice & { rank: number } => entry !== null)
    .sort((a, b) => a.rank - b.rank);
  return scored.map(({ voice, label, exact }) => ({ voice, label, exact }));
}

export function pickVoice(voices: SpeechSynthesisVoice[]): VoiceChoice | null {
  return banglaVoices(voices)[0] ?? null;
}

/** Sentence-sized pieces: the engine truncates long utterances and loses its place. */
export function speechChunks(text: string, size = 180): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const sentences = clean.match(/[^।.!?\n]+[।.!?]?/g) ?? [clean];
  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    const piece = sentence.trim();
    if (!piece) continue;
    if (piece.length > size) {
      for (let index = 0; index < piece.length; index += size) chunks.push(piece.slice(index, index + size));
      current = "";
      continue;
    }
    if ((current + " " + piece).trim().length > size && current) {
      chunks.push(current);
      current = piece;
    } else {
      current = (current + " " + piece).trim();
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export type SpeechOptions = {
  voice: SpeechSynthesisVoice | null;
  rate?: number;
  signal?: { cancelled: boolean };
  onProgress?: (done: number, total: number) => void;
};

/** Reads the text aloud, one sentence at a time, and resolves when it finishes or is cancelled. */
export function speakText(text: string, options: SpeechOptions): Promise<void> {
  if (!speechSupported()) return Promise.reject(new Error("এই ব্রাউজারে পড়ে শোনানোর সুবিধা নেই।"));
  const synth = window.speechSynthesis;
  synth.cancel();
  const chunks = speechChunks(text);
  if (chunks.length === 0) return Promise.resolve();

  return new Promise((resolve, reject) => {
    let index = 0;
    const next = () => {
      if (options.signal?.cancelled) {
        resolve();
        return;
      }
      if (index >= chunks.length) {
        resolve();
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      if (options.voice) {
        utterance.voice = options.voice;
        utterance.lang = options.voice.lang;
      } else {
        utterance.lang = "bn-BD";
      }
      utterance.rate = options.rate ?? 0.95;
      utterance.onend = () => {
        index += 1;
        options.onProgress?.(index, chunks.length);
        next();
      };
      utterance.onerror = (event) => {
        if (event.error === "interrupted" || event.error === "canceled") resolve();
        else reject(new Error(`পড়ে শোনানো বন্ধ হয়ে গেছে (${event.error})।`));
      };
      synth.speak(utterance);
    };
    next();
  });
}

export function stopSpeaking() {
  if (speechSupported()) window.speechSynthesis.cancel();
}
