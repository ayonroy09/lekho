"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AudioLines, Check, Download, Loader2, Mic, MicOff, Pause, Play, ScanSearch, Sparkles, X } from "lucide-react";
import { acceptIssue, acceptSafeIssues, dictateIntoPage, proofPages } from "@/lib/jobs";
import { dictationSupported, startDictation, type Dictation } from "@/lib/dictation";
import { saveBlob } from "@/lib/download";
import type { Issue, IssueKind } from "@/lib/proofing";
import type { JobRecord } from "@/lib/store";
import { pickVoice, speakText, speechSupported, stopSpeaking } from "@/lib/speech";
import { synthesize, TtsError } from "@/lib/tts";

const KIND_LABEL: Record<IssueKind, string> = {
  orthography: "অক্ষর",
  spelling: "বানান",
  punctuation: "যতিচিহ্ন",
  number: "সংখ্যা",
  repeat: "পুনরাবৃত্তি",
};

const PREVIEW_LIMIT = 6000;

function Highlighted({ text, issues }: { text: string; issues: Issue[] }) {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  issues.forEach((issue, index) => {
    if (issue.index < cursor || issue.index >= text.length) return;
    if (issue.index > cursor) nodes.push(text.slice(cursor, issue.index));
    const end = Math.min(text.length, issue.index + issue.length);
    nodes.push(
      <mark key={`${issue.rule}-${issue.index}-${index}`} className={`proof-mark proof-mark--${issue.kind}`} title={issue.message}>
        {text.slice(issue.index, end)}
      </mark>,
    );
    cursor = end;
  });
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return <>{nodes}</>;
}

export function ProofReader({ job, onCorrected }: { job: JobRecord; onCorrected: (job: JobRecord) => void }) {
  const proofs = useMemo(() => proofPages(job.pages), [job.pages]);
  const [pageNumber, setPageNumber] = useState(job.pages[0]?.pageNumber ?? 1);
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [voiceName, setVoiceName] = useState<string | null>(null);
  const [voicesChecked, setVoicesChecked] = useState(false);
  const [audioBusy, setAudioBusy] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [interim, setInterim] = useState("");
  const dictation = useRef<Dictation | null>(null);
  const signal = useRef<{ cancelled: boolean } | null>(null);

  useEffect(() => {
    if (!speechSupported()) return;
    const load = () => {
      const choice = pickVoice(window.speechSynthesis.getVoices());
      setVoiceName(choice ? choice.label : null);
    };
    load();
    window.speechSynthesis.addEventListener?.("voiceschanged", load);
    const timer = setTimeout(() => setVoicesChecked(true), 1200);
    return () => {
      clearTimeout(timer);
      window.speechSynthesis.removeEventListener?.("voiceschanged", load);
      stopSpeaking();
    };
  }, []);

  if (job.pages.length === 0) return null;

  const current = proofs.find((proof) => proof.pageNumber === pageNumber) ?? proofs[0];
  const page = job.pages.find((candidate) => candidate.pageNumber === current?.pageNumber);
  const text = page?.text ?? "";
  const all = current?.issues ?? [];
  const issues = all.filter((issue) => !dismissed.has(`${issue.rule}:${issue.index}:${issue.before}`));
  const safeCount = issues.filter((issue) => issue.safe && issue.after !== null).length;
  const totals = proofs.reduce<Record<IssueKind, number>>(
    (counts, proof) => {
      for (const issue of proof.issues) counts[issue.kind] += 1;
      return counts;
    },
    { orthography: 0, spelling: 0, punctuation: 0, number: 0, repeat: 0 },
  );
  const total = Object.values(totals).reduce((sum, value) => sum + value, 0);

  async function readAloud() {
    if (!speechSupported()) {
      setNote("এই ব্রাউজারে পড়ে শোনানোর সুবিধা নেই — অডিও নামানোর বোতাম ব্যবহার করুন।");
      return;
    }
    if (speaking) {
      if (signal.current) signal.current.cancelled = true;
      stopSpeaking();
      setSpeaking(false);
      setProgress(null);
      return;
    }
    const choice = pickVoice(window.speechSynthesis.getVoices());
    if (!choice) {
      setNote("এই ডিভাইসে বাংলা (bn-BD) ভয়েস নেই — ফোন/কম্পিউটারের সেটিংসে বাংলা ভয়েস যোগ করুন, অথবা “অডিও নামান” ব্যবহার করুন।");
      return;
    }
    setVoiceName(choice.label);
    signal.current = { cancelled: false };
    setSpeaking(true);
    setNote(null);
    try {
      await speakText(text, {
        voice: choice.voice,
        signal: signal.current,
        onProgress: (done, total) => setProgress({ done, total }),
      });
    } catch (error) {
      setNote(error instanceof Error ? error.message : "পড়ে শোনানো যায়নি।");
    } finally {
      setSpeaking(false);
      setProgress(null);
    }
  }

  function toggleDictation() {
    if (dictating) {
      dictation.current?.stop();
      dictation.current = null;
      setDictating(false);
      setInterim("");
      return;
    }
    if (!dictationSupported()) {
      setNote("এই ব্রাউজারে ডিকটেশন নেই (Firefox-এ নেই) — Chrome বা Edge ব্যবহার করুন।");
      return;
    }
    setNote(null);
    try {
      dictation.current = startDictation({
        onFinal: (phrase) => {
          void dictateIntoPage(job.id, current.pageNumber, phrase)
            .then(onCorrected)
            .catch((error) => setNote(error instanceof Error ? error.message : "ডিকটেশন সংরক্ষণ করা যায়নি।"));
        },
        onInterim: setInterim,
        onError: setNote,
        onEnd: () => {
          dictation.current = null;
          setDictating(false);
          setInterim("");
        },
      });
      setDictating(true);
    } catch (error) {
      setNote(error instanceof Error ? error.message : "ডিকটেশন শুরু করা যায়নি।");
    }
  }

  async function downloadAudio() {    setAudioBusy(true);
    setNote(null);
    try {
      const blob = await synthesize(text);
      saveBlob(blob, `${job.filename.replace(/\.pdf$/i, "")}.mp3`);
      setNote("অডিও ফাইল (MP3) ডাউনলোড হয়েছে।");
    } catch (error) {
      setNote(
        error instanceof TtsError && error.missing
          ? `${error.message} (${error.missing})`
          : error instanceof Error
            ? error.message
            : "অডিও তৈরি করা যায়নি।",
      );
    } finally {
      setAudioBusy(false);
    }
  }

  async function accept(issue: Issue) {
    setBusy(`${issue.rule}:${issue.index}`);
    setNote(null);
    try {
      onCorrected(await acceptIssue(job.id, current.pageNumber, issue));
    } catch (error) {
      setNote(error instanceof Error ? error.message : "সংশোধন সংরক্ষণ করা যায়নি।");
    } finally {
      setBusy(null);
    }
  }

  async function acceptAll() {
    setBusy("all");
    setNote(null);
    try {
      const next = await acceptSafeIssues(job.id, current.pageNumber);
      onCorrected(next);
      setNote("নিরাপদ সংশোধনগুলো লেখা ও Word ফাইলে বসানো হয়েছে।");
    } catch (error) {
      setNote(error instanceof Error ? error.message : "সংশোধন সংরক্ষণ করা যায়নি।");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="proof" aria-labelledby="proof-title">
      <div className="proof__head">
        <div>
          <span className="eyebrow">পাঠ সংশোধন</span>
          <h2 id="proof-title" style={{ fontSize: "1.1rem", marginTop: 4 }}>
            <ScanSearch size={16} aria-hidden="true" style={{ display: "inline", marginRight: 6 }} />
            বাংলা একাডেমির বানান ও যতিচিহ্ন
          </h2>
        </div>
        <p className="proof__count" aria-live="polite">
          {total === 0 ? "কিছু পাওয়া যায়নি" : `${total}টি সন্দেহ`}
        </p>
      </div>

      {total > 0 && (
        <p className="tools__hint">
          {(Object.keys(KIND_LABEL) as IssueKind[])
            .filter((kind) => totals[kind] > 0)
            .map((kind) => `${KIND_LABEL[kind]} ${totals[kind]}`)
            .join(" · ")}
        </p>
      )}

      <div className="proof__pages" role="tablist" aria-label="পাতা">
        {proofs.map((proof) => (
          <button
            key={proof.pageNumber}
            type="button"
            role="tab"
            aria-selected={proof.pageNumber === current.pageNumber}
            className={`proof__page${proof.pageNumber === current.pageNumber ? " is-active" : ""}`}
            onClick={() => {
              setPageNumber(proof.pageNumber);
              setNote(null);
            }}
          >
            {proof.pageNumber}
            {proof.issues.length > 0 && <span className="proof__badge">{proof.issues.length}</span>}
          </button>
        ))}
      </div>

      <div className="proof__text" tabIndex={0} aria-label={`পাতা ${current.pageNumber}-এর লেখা`}>
        <Highlighted text={text.slice(0, PREVIEW_LIMIT)} issues={issues} />
        {text.length > PREVIEW_LIMIT && <span className="proof__more">… বাকি লেখা Word ফাইলে আছে।</span>}
      </div>

      {note && (
        <p className="note-strip note-strip--info" role="status">
          {note}
        </p>
      )}

      {issues.length === 0 ? (
        <p className="note-strip note-strip--info">
          {dismissed.size > 0 ? "বাকি সব বাদ দেওয়া হয়েছে।" : "এই পাতায় এই নিয়মগুলোর কোনো সমস্যা পাওয়া যায়নি।"}
        </p>
      ) : (
        <ul className="proof__issues">
          {issues.slice(0, 60).map((issue) => {
            const key = `${issue.rule}:${issue.index}:${issue.before}`;
            const working = busy === key;
            return (
              <li key={key} className="proof__issue">
                <div className="proof__issue-head">
                  <span className={`proof__kind proof__kind--${issue.kind}`}>{KIND_LABEL[issue.kind]}</span>
                  <span className="proof__rule">{issue.rule}</span>
                </div>
                <p className="proof__message">{issue.message}</p>
                <p className="proof__change">
                  <b>{issue.before}</b>
                  {issue.after !== null ? (
                    <>
                      <span aria-hidden="true"> → </span>
                      <em>{issue.after || "বাদ"}</em>
                    </>
                  ) : (
                    <span className="proof__advice"> · নিজে ঠিক করুন</span>
                  )}
                </p>
                <div className="proof__actions">
                  {issue.after !== null && (
                    <button
                      type="button"
                      className="btn btn--primary btn--small"
                      onClick={() => accept(issue)}
                      disabled={busy !== null}
                    >
                      {working ? <Loader2 className="spin" size={14} /> : <Check size={14} />}
                      গ্রহণ
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn--quiet btn--small"
                    onClick={() =>
                      setDismissed((previous) => new Set(previous).add(`${issue.rule}:${issue.index}:${issue.before}`))
                    }
                    disabled={busy !== null}
                  >
                    <X size={14} /> বাদ
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="proof__foot">
        <button
          type="button"
          className="btn btn--quiet btn--small"
          onClick={acceptAll}
          disabled={safeCount === 0 || busy !== null}
        >
          {busy === "all" ? <Loader2 className="spin" size={15} /> : <Sparkles size={15} />}
          {safeCount > 0 ? `নিরাপদ ${safeCount}টি একসাথে` : "নিরাপদ সংশোধন নেই"}
        </button>
        <p className="tools__hint">গৃহীত সংশোধন লেখার সঙ্গে Word (.docx) ফাইলেও বসে যায়।</p>
      </div>

      <div className="proof__voice">
        <button type="button" className="btn btn--quiet btn--small" onClick={readAloud}>
          {speaking ? <Pause size={15} /> : <Play size={15} />}
          {speaking ? "থামান" : "এই পাতা পড়ে শোনান"}
        </button>
        <button type="button" className="btn btn--quiet btn--small" onClick={downloadAudio} disabled={audioBusy}>
          {audioBusy ? <Loader2 className="spin" size={15} /> : <Download size={15} />} অডিও নামান
        </button>
        <button
          type="button"
          className={`btn btn--small ${dictating ? "btn--primary" : "btn--quiet"}`}
          onClick={toggleDictation}
          aria-pressed={dictating}
        >
          {dictating ? <MicOff size={15} /> : <Mic size={15} />}
          {dictating ? "ডিকটেশন বন্ধ" : "বলে লিখুন"}
        </button>
        {interim && <p className="proof__interim">{interim}…</p>}
        <span className="tools__hint">
          <AudioLines size={12} aria-hidden="true" />{" "}
          {progress
            ? `${progress.done}/${progress.total} বাক্য`
            : voiceName
              ? voiceName
              : !speechSupported()
                ? "এই ব্রাউজারে ভয়েস নেই"
                : voicesChecked
                  ? "বাংলা ভয়েস পাওয়া যায়নি — ফোনের সেটিংসে যোগ করুন"
                  : "বাংলা ভয়েস খোঁজা হচ্ছে…"}
        </span>
      </div>
    </section>
  );
}
