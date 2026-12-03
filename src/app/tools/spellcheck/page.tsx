import type { Metadata } from "next";
import { ToolFrame } from "@/components/tool-frame";
import { TextTools } from "@/components/text-tools";

export const metadata: Metadata = {
  title: "বানান যাচাই",
  description: "নিয়মভিত্তিক বাংলা বানান ও যুক্তাক্ষর যাচাই।",
};

export default function SpellcheckPage() {
  return (
    <ToolFrame
      title="বানান যাচাই"
      blurb="এটা অভিধান নয়, নিয়ম। যা ধরা পড়ে সেগুলো ইউনিকোড বাংলায় সত্যিই ভাঙা — মাঝখানে বসে থাকা ি, ভাঙা ্র, ইংরেজি কমা।"
    >
      <TextTools text="" filename="আপনার লেখা" only="check" standalone />
    </ToolFrame>
  );
}
