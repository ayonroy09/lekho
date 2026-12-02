import type { Metadata } from "next";
import { ToolsPageClient } from "./tools-client";

export const metadata: Metadata = {
  title: "লেখার টুল",
  description: "বাংলা লেখার বানান যাচাই, পড়ে শোনানো, ভয়েস ইনপুট ও অনুবাদ — ব্রাউজারেই।",
};

export default function ToolsPage() {
  return <ToolsPageClient />;
}
