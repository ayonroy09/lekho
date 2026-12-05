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
      blurb="ছোট অনুচ্ছেদ, চিঠি বা সার্কুলারের লাইন — বাংলা থেকে ইংরেজি বা উল্টোদিকে। শুধু অনুবাদ চাপলেই লেখাটুকু MyMemory-তে যায়, কোনো অ্যাকাউন্ট লাগে না।"
    >
      <TextTools text="" filename="আপনার লেখা" only="translate" standalone />
    </ToolFrame>
  );
}
