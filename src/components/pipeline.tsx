import { Check, Clock3, Minus } from "lucide-react";
import type { DocumentView } from "@/lib/types";
import { formatBytes, formatDuration } from "@/lib/format";

type StepState = "done" | "active" | "waiting" | "skipped";

export function Pipeline({ document }: { document: DocumentView }) {
  const ready = document.status === "ready";
  const converting = document.status === "converting";
  const failed = document.status === "failed";

  const steps: Array<{ label: string; note: string; state: StepState }> = [
    {
      label: "নথি জমা",
      note: `${formatBytes(document.bytes)} · PDF`,
      state: "done",
    },
    {
      label: "লেখার স্তর পড়া",
      note: ready
        ? `${document.stats.words} শব্দ · ${document.report.timings.extractMs} ms`
        : failed
          ? "পড়া যায়নি"
          : converting
            ? "চলছে…"
            : "রূপান্তর শুরু হয়নি",
      state: ready ? "done" : converting ? "active" : failed ? "skipped" : "waiting",
    },
    {
      label: "ANSI / Bijoy মেরামত",
      note:
        ready && document.source === "bijoy"
          ? "SutonnyMJ গ্লিফ → ইউনিকোড"
          : ready && document.source === "unicode"
            ? "প্রয়োজন হয়নি"
            : "স্বয়ংক্রিয় সনাক্তকরণ",
      state:
        ready && document.source === "bijoy"
          ? "done"
          : ready && document.source === "unicode"
            ? "skipped"
            : "waiting",
    },
    {
      label: "Word তৈরি",
      note: ready
        ? `${document.stats.tables} টেবিল · ${formatDuration(document.report.timings.totalMs)}`
        : converting
          ? "টাইপসেট হচ্ছে…"
          : "অপেক্ষমাণ",
      state: ready ? "done" : converting ? "active" : "waiting",
    },
  ];

  return (
    <ol className="pipeline">
      {steps.map((step) => (
        <li key={step.label} className={`is-${step.state}`}>
          <span className="pipe-dot" aria-hidden="true">
            {step.state === "done" ? (
              <Check size={13} />
            ) : step.state === "skipped" ? (
              <Minus size={13} />
            ) : step.state === "active" ? (
              <Clock3 size={13} />
            ) : (
              "·"
            )}
          </span>
          <div>
            <p className="pipe-label">{step.label}</p>
            <p className="pipe-note">{step.note}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
