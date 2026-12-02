import { ArrowRight } from "lucide-react";
import type { DocumentView } from "@/lib/types";
import { PdfPageCanvas } from "./pdf-page-canvas";

export function BeforeConvert({ document, fileUrl }: { document: DocumentView; fileUrl: string }) {
  return (
    <section className="proof" aria-label="রূপান্তরের আগে মূল PDF">
      <div className="proof__bar">
        <h2 className="proof__title">মূল PDF</h2>
        <span className="muted" style={{ fontSize: 12.5 }}>
          এখনো Word তৈরি হয়নি
        </span>
      </div>
      <div className="pane__body">
        <PdfPageCanvas documentId={document.id} fileUrl={fileUrl} pageNumber={1} />
      </div>
      <div className="proof__foot">
        <span className="muted">
          বাঁয়ে মূল পাতা। রূপান্তরের পর এখানেই পাশাপাশি লেখা মিলিয়ে দেখা যাবে।
        </span>
        <span className="mono" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          PDF <ArrowRight size={13} /> DOCX
        </span>
      </div>
    </section>
  );
}
