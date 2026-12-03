import type { Metadata } from "next";
import { ToolFrame } from "@/components/tool-frame";
import { TextTools } from "@/components/text-tools";

export const metadata: Metadata = {
  title: "পড়ে শোনান",
  description: "লেখা ফোন বা কম্পিউটারের ভয়েসে শুনুন — লেখা কোথাও যায় না।",
};

export default function ReadPage() {
  return (
    <ToolFrame
      title="পড়ে শোনান"
      blurb="চোখ ক্লান্ত? লেখাটা এখানে বসিয়ে শুনুন। ভয়েস না থাকলে সাইট সেটা সোজা বলে দেবে — ফাঁকা ওয়াদা নয়।"
    >
      <TextTools text="" filename="আপনার লেখা" only="speak" standalone />
    </ToolFrame>
  );
}
