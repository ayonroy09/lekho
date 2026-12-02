/**
 * Dictation with the browser's speech recogniser.
 *
 * Chrome and Edge expose `SpeechRecognition`/`webkitSpeechRecognition`; Firefox and most Safari
 * builds do not, so support is detected instead of assumed. Recognition usually needs HTTPS or
 * localhost — the Pages site qualifies, a plain-HTTP LAN address does not.
 */
type RecognitionResult = {
  isFinal: boolean;
  0: { transcript: string; confidence: number };
};

type RecognitionEvent = { resultIndex: number; results: { length: number; [index: number]: RecognitionResult } };

export type RecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

type RecognitionCtor = new () => RecognitionLike;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const scope = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export function dictationSupported(): boolean {
  return recognitionCtor() !== null;
}

const ERRORS: Record<string, string> = {
  "not-allowed": "মাইক্রোফোনের অনুমতি দেওয়া হয়নি। ব্রাউজারের ঠিকানা-বারের অনুমতি দিন।",
  "service-not-allowed": "ব্রাউজারটি বক্তৃতা সার্ভিস ব্যবহার করতে দিচ্ছে না।",
  "no-speech": "কিছু শোনা যায়নি — মাইক্রোফোনের কাছে গিয়ে আবার বলুন।",
  network: "বক্তৃতা সার্ভিসে পৌঁছানো যায়নি; ইন্টারনেট সংযোগ দেখুন।",
  aborted: "",
};

export function dictationError(code: string | undefined): string | null {
  if (!code) return null;
  const message = ERRORS[code];
  if (message !== undefined) return message || null;
  return `ডিকটেশন বন্ধ হয়ে গেছে (${code})।`;
}

export type Dictation = {
  stop(): void;
};

export type DictationHandlers = {
  onFinal: (text: string) => void;
  onInterim?: (text: string) => void;
  onError?: (message: string) => void;
  onEnd?: () => void;
  lang?: string;
};

/** Starts Bangla dictation; final phrases are handed over as they arrive. */
export function startDictation(
  handlers: DictationHandlers,
  make: (() => RecognitionLike) | null = (() => {
    const Ctor = recognitionCtor();
    return Ctor ? () => new Ctor() : null;
  })(),
): Dictation {
  if (!make) throw new Error("এই ব্রাউজারে ডিকটেশন নেই — Chrome বা Edge ব্যবহার করুন।");
  const recognition = make();
  recognition.lang = handlers.lang ?? "bn-BD";
  recognition.continuous = true;
  recognition.interimResults = true;

  recognition.onresult = (event: RecognitionEvent) => {
    let interim = "";
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const result = event.results[index];
      const transcript = result?.[0]?.transcript ?? "";
      if (!transcript) continue;
      if (result.isFinal) handlers.onFinal(transcript.trim());
      else interim += transcript;
    }
    if (interim) handlers.onInterim?.(interim.trim());
  };
  recognition.onerror = (event: { error?: string }) => {
    const message = dictationError(event.error);
    if (message) handlers.onError?.(message);
  };
  recognition.onend = () => handlers.onEnd?.();

  recognition.start();
  return {
    stop() {
      recognition.onend = null;
      recognition.onresult = null;
      recognition.onerror = null;
      try {
        recognition.stop();
      } catch {
        recognition.abort();
      }
    },
  };
}

/** Joins dictated phrases into the page text without gluing words together. */
export function appendDictation(text: string, dictated: string): string {
  const addition = dictated.replace(/\s+/g, " ").trim();
  if (!addition) return text;
  if (!text.trim()) return addition;
  const needsSpace = !/[\s\n]$/.test(text);
  return `${text}${needsSpace ? " " : ""}${addition}`;
}
