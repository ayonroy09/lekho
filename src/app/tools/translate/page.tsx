import type { Metadata } from "next";
import { ToolFrame } from "@/components/tool-frame";
import { TextTools } from "@/components/text-tools";

export const metadata: Metadata = {
  title: "অনুবাদ",
  description: "বাংলা ↔ ইংরেজি অনুবাদ, এক বোতামে।",
};

export default function TranslatePage() {
  return (
    <ToolFrame
      title="অনুবাদ"
      blurb="ছোট অনুচ্ছেদ, চিঠি বা সার্কুলারের লাইন — বাংলা থেকে ইংরেজি বা উল্টোদিকে। সার্ভারে মডেল না থাকলে সাধারণ অনুবাদকেই কাজ চালাবে।"
    >
      <TextTools text="" filename="আপনার লেখা" only="translate" standalone />
    </ToolFrame>
  );
}
