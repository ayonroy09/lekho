import type { DocumentStatus } from "@/lib/types";

const LABELS: Record<DocumentStatus, string> = {
  uploaded: "জমা হয়েছে",
  converting: "চলছে",
  ready: "প্রস্তুত",
  failed: "ব্যর্থ",
};

export function StatusPill({ status }: { status: DocumentStatus }) {
  return <span className={`pill pill--${status}`}>{LABELS[status]}</span>;
}

const SOURCE_LABELS: Record<string, string> = {
  unicode: "ইউনিকোড",
  bijoy: "ANSI মেরামত",
  empty: "OCR দরকার",
  unknown: "যাচাই হয়নি",
};

export function SourceLabel({ source }: { source: string }) {
  return <span>{SOURCE_LABELS[source] ?? source}</span>;
}

const QUALITY_LABELS: Record<string, string> = {
  clean: "পরিষ্কার লেখা",
  repaired: "মেরামত করা",
  empty: "লেখা নেই",
};

export function QualityStamp({ quality }: { quality: string }) {
  return <span className={`quality quality--${quality}`}>{QUALITY_LABELS[quality] ?? quality}</span>;
}
