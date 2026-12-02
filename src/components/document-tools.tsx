"use client";

import { useState } from "react";
import { Languages } from "lucide-react";
import { TextTools } from "@/components/text-tools";

export function DocumentTools({
  filename,
  pages,
}: {
  filename: string;
  pages: Array<{ pageNumber: number; text: string }>;
}) {
  const [open, setOpen] = useState(false);
  const text = pages.map((page) => page.text).join("\n\n");

  if (!open) {
    return (
      <button type="button" className="btn btn--quiet btn--wide" onClick={() => setOpen(true)}>
        <Languages size={16} aria-hidden="true" /> বানান যাচাই · পড়ে শোনান · অনুবাদ
      </button>
    );
  }

  return <TextTools text={text} filename={filename} />;
}
