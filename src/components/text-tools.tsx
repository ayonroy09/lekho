"use client";

import { useState } from "react";
import { Languages, Loader2, Mic, MicOff, Sparkles, Volume2, VolumeX, Wrench } from "lucide-react";
import { applySafeFixes, checkText, textStats } from "@/lib/spelling";
import { KEY_VARIABLE, PROXY_VARIABLE, TranslationError, translateText } from "@/lib/translate";

type Tab = "check" | "speak" | "listen" | "translate";

const TABS: Array<{ id: Tab; label: string; icon: typeof Wrench }> = [
  { id: "check", label: "বানান যাচাই", icon: Wrench },
  { id: "speak", label: "পড়ে শোনান", icon: Volume2 },
  { id: "listen", label: "বলে লিখুন", icon: Mic },
  { id: "translate", label: "অনুবাদ", icon: Languages },
];

export function TextTools({
  text,
  filename,
  only,
  standalone = false,
}: {
  text: string;
  filename: string;
  only?: Tab;
  standalone?: boolean;
}) {
  const [tab, setTab] = useState<Tab>(only ?? "check");
  const [working, setWorking] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [edited, setEdited] = useState(text);
  const [translated, setTranslated] = useState<string>("");
  const [engine, setEngine] = useState<"model" | "public" | null>(null);
  const [direction, setDirection] = useState<"bn-en" | "en-bn">("bn-en");
  const [heard, setHeard] = useState<string>("");
  const [speaking, setSpeaking] = useState(false);

  const source = edited || text;
  const findings = checkText(source);
  const stats = textStats(source);

  function speak() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setNote("এই ব্রাউজারে ভয়েস পড়া নেই। Chrome, Edge বা Safari-তে চেষ্টা করুন।");
      return;
    }
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(source.slice(0, 3000));
    const voice = window.speechSynthesis.getVoices().find((item) => item.lang.toLowerCase().startsWith("bn"));
    utterance.lang = voice?.lang ?? "bn-BD";
    if (voice) utterance.voice = voice;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => {
      setSpeaking(false);
      setNote("এই ব্রাউজারে বাংলা ভয়েস নেই। ফোনের সেটিংসে বাংলা টেক্সট-টু-স্পিচ যোগ করুন।");
    };
    window.speechSynthesis.speak(utterance);
    setSpeaking(true);
    setNote(voice ? null : "সিস্টেমে বাংলা ভয়েস পাওয়া যায়নি — ব্রাউজারের ডিফল্ট ভয়েসে পড়া হচ্ছে।");
  }

  function listen() {
    type SpeechCtor = new () => {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };
    const speechWindow = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setNote("এই ব্রাউজারে ভয়েস ইনপুট নেই (Chrome অথবা Edge দরকার)।");
      return;
    }
    const recognition = new Recognition();
    recognition.lang = "bn-BD";
    recognition.continuous = false;
    recognition.interimResults = false;
    setWorking("listen");
    recognition.onresult = (event) => {
      const transcript = Array.from({ length: event.results.length }, (_, index) => event.results[index][0].transcript).join(" ");
      setHeard((previous) => `${previous} ${transcript}`.trim());
    };
    recognition.onerror = () => setNote("মাইক্রোফোন ব্যবহার করা যায়নি। অনুমতি দিন, তারপর আবার চেষ্টা করুন।");
    recognition.onend = () => setWorking(null);
    recognition.start();
  }

  async function translate() {
    if (working === "translate") return;
    setWorking("translate");
    setNote(null);
    setTranslated("");
    try {
      const result = await translateText({ text: source, direction });
      setTranslated(result.text);
      setEngine(result.engine);
      setNote(result.hint);
    } catch (error) {
      setNote(
        error instanceof TranslationError && error.missing
          ? `${error.message} (${error.missing})`
          : error instanceof Error
            ? error.message
            : "অনুবাদ ব্যর্থ হয়েছে।",
      );
    } finally {
      setWorking(null);
    }
  }

  return (
    <div className="tools">
      <div className="tools__head">
        <div>
          <span className="eyebrow">লেখা নিয়ে আরও</span>
          <h2 style={{ fontSize: "1.15rem" }}>{filename}</h2>
        </div>
        <Sparkles size={16} aria-hidden="true" />
      </div>

      {standalone && (
        <textarea
          className="textarea"
          aria-label="আপনার লেখা"
          rows={6}
          value={source}
          placeholder="এখানে বাংলা লেখা দিন…"
          onChange={(event) => setEdited(event.target.value)}
        />
      )}

      {!only && (
        <div className="tools__tabs" role="tablist" aria-label="লেখার টুল">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={`tools__tab${tab === id ? " is-active" : ""}`}
              onClick={() => {
                setTab(id);
                setNote(null);
              }}
            >
              <Icon size={14} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      )}

      {note && (
        <p className="note-strip note-strip--warn" role="status">
          {note}
        </p>
      )}

      {tab === "check" && (
        <div className="stack">
          <p className="tools__hint">
            {stats.words} শব্দ · {stats.sentences} বাক্য · বাংলা অক্ষর {stats.banglaRatio}% · {findings.length} সন্দেহ
          </p>
          <textarea
            className="textarea"
            aria-label="যাচাই করার লেখা"
            value={source}
            rows={5}
            hidden={standalone}
            onChange={(event) => setEdited(event.target.value)}
          />
          <div className="stack">
            {findings.length === 0 ? (
              <p className="note-strip note-strip--info">এই নিয়মগুলোতে কোনো সমস্যা পাওয়া যায়নি।</p>
            ) : (
              <ul className="findings">
                {findings.slice(0, 40).map((finding, index) => (
                  <li key={`${finding.rule}-${finding.index}-${index}`}>
                    <b>{finding.rule}</b> — {finding.message}
                    <code>{finding.excerpt}</code>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button type="button" className="btn btn--quiet btn--small" onClick={() => setEdited(applySafeFixes(source))}>
            <Wrench size={15} aria-hidden="true" /> নিরাপদ সংশোধন প্রয়োগ
          </button>
        </div>
      )}

      {tab === "speak" && (
        <div className="stack">
          <p className="tools__hint">ব্রাউজারের নিজের ভয়েস দিয়ে পড়ে শোনায় — লেখা কোথাও যায় না।</p>
          <button type="button" className="btn btn--primary btn--small" onClick={speak}>
            {speaking ? <VolumeX size={16} /> : <Volume2 size={16} />}
            {speaking ? "থামান" : "পড়ে শোনান"}
          </button>
          <p className="tools__hint">{source.slice(0, 180)}…</p>
        </div>
      )}

      {tab === "listen" && (
        <div className="stack">
          <p className="tools__hint">
            মাইক্রোফোনে বাংলা বলুন, লেখা হয়ে যাবে। ভয়েস ইনপুট ব্রাউজার প্রস্তুতকারকের সার্ভিস ব্যবহার করে।
          </p>
          <button type="button" className="btn btn--primary btn--small" onClick={listen} disabled={working === "listen"}>
            {working === "listen" ? <Loader2 className="spin" size={16} /> : <Mic size={16} />}
            {working === "listen" ? "শুনছি…" : "বলা শুরু করুন"}
          </button>
          {heard && <textarea className="textarea" rows={4} value={heard} onChange={(event) => setHeard(event.target.value)} />}
          {heard && (
            <button type="button" className="btn btn--quiet btn--small" onClick={() => setEdited(`${source}\n${heard}`)}>
              লেখার শেষে যোগ করুন
            </button>
          )}
        </div>
      )}

      {tab === "translate" && (
        <div className="stack">
          <p className="tools__hint">
            অনুবাদ MyMemory সার্ভিসে যায় — শুধু এই বোতাম চাপলে, আর শুধু লেখাটুকু। বাকি সব ব্রাউজারেই থাকে।
          </p>
          <div className="source-choice">
            <label htmlFor="direction">দিক</label>
            <select
              id="direction"
              className="select"
              value={direction}
              onChange={(event) => setDirection(event.target.value as "bn-en" | "en-bn")}
            >
              <option value="bn-en">বাংলা → ইংরেজি</option>
              <option value="en-bn">ইংরেজি → বাংলা</option>
            </select>
          </div>
          <button type="button" className="btn btn--primary btn--small" onClick={translate} disabled={working === "translate"}>
            {working === "translate" ? <Loader2 className="spin" size={16} /> : <Languages size={16} />}
            অনুবাদ করুন
          </button>
          {translated && (
            <>
              <p className="tools__hint">
                {engine === "model" ? "মডেল দিয়ে অনুবাদ" : `সর্বজনীন অনুবাদ (${PROXY_VARIABLE} নেই — চাবি ${KEY_VARIABLE} শুধু সার্ভারে)`}
              </p>
              <textarea className="textarea" rows={5} readOnly value={translated} />
            </>
          )}
        </div>
      )}

      {tab === "check" && (
        <p className="tools__hint" style={{ marginTop: 10 }}>
          নিয়মভিত্তিক যাচাই — অভিধান নয়। এখানে যা ধরা পড়ে তা ইউনিকোড বাংলায় বৈধ নয়, তাই এগুলো সত্যিই ভাঙা লেখা।
        </p>
      )}
      {tab === "speak" && !("speechSynthesis" in (typeof window === "undefined" ? {} : window)) && (
        <p className="tools__hint">এই ব্রাউজারে ভয়েস নেই।</p>
      )}
      <span hidden>
        <MicOff size={1} />
      </span>
    </div>
  );
}
