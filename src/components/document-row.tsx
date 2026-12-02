import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { DocumentView } from "@/lib/types";
import { formatBytes, formatDate, formatNumber } from "@/lib/format";
import { SourceLabel, StatusPill } from "./status-pill";

export function DocumentRow({ document }: { document: DocumentView }) {
  return (
    <Link href={`/studio/?id=${document.id}`} className="doc-row">
      <div>
        <span className="doc-row__name">{document.filename}</span>
        <span className="doc-row__meta">
          {formatDate(document.createdAt)} · {formatBytes(document.bytes)} · <SourceLabel source={document.source} />
        </span>
      </div>
      <div className="doc-row__status">
        <StatusPill status={document.status} />
      </div>
      <div className="doc-row__num">
        {document.pageCount ? `${formatNumber(document.pageCount)} পাতা` : "— পাতা"}
      </div>
      <div className="doc-row__num doc-row__num--hide">
        {document.stats.words ? `${formatNumber(document.stats.words)} শব্দ` : "— শব্দ"}
      </div>
      <ChevronRight size={17} className="doc-row__chev" aria-hidden="true" />
    </Link>
  );
}
