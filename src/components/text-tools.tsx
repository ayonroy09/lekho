"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Languages, Loader2, Mic, MicOff, Sparkles, Volume2, VolumeX, Wrench } from "lucide-react";
import { dictationSupported, startDictation, type Dictation } from "@/lib/dictation";
import { pickVoice, speakText, speechSupported, stopSpeaking } from "@/lib/speech";
import { applySafeFixes, checkText, textStats } from "@/lib/spelling";
import { TranslationError, translateText } from "@/lib/translate";

type Tab = "check" | "speak" | "listen" | "translate";

const TABS: Array<{ id: Tab; label: string; icon: typeof Wrench }> = [
  { id: "check", label: "বানান যাচাই", icon: Wrench },
  { id: "speak", label: "পড়ে শোনান", icon: Volume2 },
  { id: "listen", label: "বলে লিখুন", icon: Mic },
  { id: "translate", label: "অনুবাদ", icon: Languages },
];

const RULE_LABELS: Record<string, string> = {
  "pre-kar": "আগে বসা কার",
  "vowel-sign": "অসম্পূর্ণ কার",
  hasanta: "ঝুলে থাকা হসন্ত",
  "zero-width": "অদৃশ্য চিহ্ন",
  "mixed-script": "মিশ্র লিপি",
  "repeated-letter": "অতিরিক্ত অক্ষর",
  "repeated-word": "পুনরাবৃত্ত শব্দ",
  "double-space": "একাধিক ফাঁকা",
  "space-before-punctuation": "চিহ্নের আগে ফাঁকা",
  "danda-spacing": "দাঁড়ির পর ফাঁকা",
  "double-danda": "দুইবার দাঁড়ি",
  "doubled-mark": "দুইবার যতিচিহ্ন",
  "latin-full-stop": "ইংরেজি ফুলস্টপ",
  "comma-spacing": "কমার পর ফাঁকা",
  "numeric-date": "তারিখ বিন্যাস",
  time: "সময় বিন্যাস",
  "ascii-numeral": "ইংরেজি অঙ্ক",
  lexicon: "বাংলা একাডেমি বানান",
  suggestion: "সম্ভাব্য বানান",
};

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
  const [copied, setCopied] = useState(false);
  const [direction, setDirection] = useState<"bn-en" | "en-bn">("bn-en");
  const [heard, setHeard] = useState<string>("");
  const [interim, setInterim] = useState<string>("");
  const [speaking, setSpeaking] = useState(false);
  const [voiceLabel, setVoiceLabel] = useState<string | null>(null);
  const dictationRef = useRef<Dictation | null>(null);
  const speechSignalRef = useRef<{ cancelled: boolean } | null>(null);

  useEffect(() => {
    if (!speechSupported()) return;
    const syncVoice = () => {
      const picked = pickVoice(window.speechSynthesis.getVoices());
      setVoiceLabel(picked ? picked.label : null);
    };
    syncVoice();
    window.speechSynthesis.addEventListener?.("voiceschanged", syncVoice);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", syncVoice);
      if (speechSignalRef.current) speechSignalRef.current.cancelled = true;
      stopSpeaking();
      dictationRef.current?.stop();
    };
  }, []);

  const source = edited || text;
  const findings = checkText(source);
  const stats = textStats(source);

  async function speak() {
    if (!speechSupported()) {
      setNote("এই ব্রাউজারে ভয়েস পড়া নেই। Chrome, Edge বা Safari-তে চেষ্টা করুন।");
      return;
    }
    if (speaking) {
      if (speechSignalRef.current) speechSignalRef.current.cancelled = true;
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const clean = source.trim();
    if (!clean) {
      setNote("আগে কিছু বাংলা লেখা দিন।");
      return;
    }
    const voice = pickVoice(window.speechSynthesis.getVoices());
    if (!voice) {
      setNote("এই ডিভাইসে বাংলা (bn-BD) ভয়েস নেই — সিস্টেম সেটিংসে বাংলা টেক্সট-টু-স্পিচ যোগ করুন।");
      return;
    }
    setVoiceLabel(voice.label);
    setNote(null);
    speechSignalRef.current = { cancelled: false };
    setSpeaking(true);
    try {
      await speakText(clean, { voice: voice.voice, signal: speechSignalRef.current });
    } catch (error) {
      setNote(error instanceof Error ? error.message : "পড়ে শোনানো যায়নি।");
    } finally {
      setSpeaking(false);
    }
  }

  function toggleListen() {
    if (working === "listen") {
      dictationRef.current?.stop();
      dictationRef.current = null;
      setWorking(null);
      setInterim("");
      return;
    }
    if (!dictationSupported()) {
      setNote("এই ব্রাউজারে ভয়েস ইনপুট নেই (Chrome অথবা Edge দরকার)।");
      return;
    }
    setNote(null);
    try {
      dictationRef.current = startDictation({
        onFinal: (phrase) => {
          setHeard((previous) => `${previous} ${phrase}`.trim());
          setInterim("");
        },
        onInterim: setInterim,
        onError: setNote,
        onEnd: () => {
          dictationRef.current = null;
          setWorking(null);
          setInterim("");
        },
      });
      setWorking("listen");
    } catch (error) {
      setNote(error instanceof Error ? error.message : "ডিকটেশন শুরু করা যায়নি।");
    }
  }

  async function translate() {
    if (working === "translate") return;
    if (!source.trim()) {
      setNote("অনুবাদের জন্য কিছু লেখা দিন।");
      return;
    }
    setWorking("translate");
    setNote(null);
    setTranslated("");
    try {
      const result = await translateText({ text: source, direction });
      setTranslated(result.text);
      setNote(result.hint);
    } catch (error) {
      setNote(
        error instanceof TranslationError
          ? error.message
          : error instanceof Error
            ? error.message
            : "অনুবাদ ব্যর্থ হয়েছে।",
      );
    } finally {
      setWorking(null);
    }
  }

  async function copyValue(value: string) {
    if (!value) return;
    try {
      await navigator.clipboard?.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setNote("ক্লিপবোর্ডে কপি করা যায়নি।");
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
                    <b>{RULE_LABELS[finding.rule] ?? finding.rule}</b> — {finding.message}
                    <code>{finding.excerpt}</code>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="docx-tool__actions">
            <button type="button" className="btn btn--quiet btn--small" onClick={() => setEdited(applySafeFixes(source))}>
              <Wrench size={15} aria-hidden="true" /> নিরাপদ সংশোধন প্রয়োগ
            </button>
            {source && (
              <button type="button" className="btn btn--quiet btn--small" onClick={() => copyValue(source)}>
                {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                {copied ? "কপি হয়েছে" : "কপি করুন"}
              </button>
            )}
          </div>
        </div>
      )}

      {tab === "speak" && (
        <div className="stack">
          <p className="tools__hint">
            ব্রাউজারের নিজের বাংলা ভয়েস দিয়ে পড়ে শোনায় — লেখা কোথাও যায় না।
            {voiceLabel ? ` (${voiceLabel})` : ""}
          </p>
          <button type="button" className="btn btn--primary btn--small" onClick={speak}>
            {speaking ? <VolumeX size={16} /> : <Volume2 size={16} />}
            {speaking ? "থামান" : "পড়ে শোনান"}
          </button>
          {source && <p className="tools__hint">{source.slice(0, 180)}{source.length > 180 ? "…" : ""}</p>}
        </div>
      )}

      {tab === "listen" && (
        <div className="stack">
          <p className="tools__hint">
            মাইক্রোফোনে বাংলা বলুন, লেখা হয়ে যাবে। ভয়েস ইনপুট ব্রাউজার প্রস্তুতকারকের সার্ভিস ব্যবহার করে।
          </p>
          <button type="button" className="btn btn--primary btn--small" onClick={toggleListen}>
            {working === "listen" ? <MicOff size={16} /> : <Mic size={16} />}
            {working === "listen" ? "শোনা বন্ধ করুন" : "বলা শুরু করুন"}
          </button>
          {interim && <p className="tools__hint">{interim}…</p>}
          {heard && <textarea className="textarea" rows={4} value={heard} onChange={(event) => setHeard(event.target.value)} />}
          {heard && (
            <div className="docx-tool__actions">
              <button
                type="button"
                className="btn btn--quiet btn--small"
                onClick={() => setEdited(source ? `${source}\n${heard}` : heard)}
              >
                লেখার শেষে যোগ করুন
              </button>
              <button type="button" className="btn btn--quiet btn--small" onClick={() => copyValue(heard)}>
                {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                {copied ? "কপি হয়েছে" : "কপি করুন"}
              </button>
            </div>
          )}
        </div>
      )}

      {tab === "translate" && (
        <div className="stack">
          <p className="tools__hint">
            “অনুবাদ করুন” চাপলে শুধু এই লেখাটুকু MyMemory-তে যায় — বাকি সব ব্রাউজারেই থাকে।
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
              <textarea className="textarea" rows={5} readOnly value={translated} aria-label="অনুবাদ" />
              <button type="button" className="btn btn--quiet btn--small" onClick={() => copyValue(translated)}>
                {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                {copied ? "কপি হয়েছে" : "অনুবাদ কপি করুন"}
              </button>
            </>
          )}
        </div>
      )}

      {tab === "check" && (
        <p className="tools__hint" style={{ marginTop: 10 }}>
          নিয়ম ও বাংলা একাডেমির তালিকাভিত্তিক যাচাই — সম্পূর্ণ আপনার ব্রাউজারে।
        </p>
      )}
    </div>
  );
}
