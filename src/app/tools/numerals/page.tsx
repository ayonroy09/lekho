import type { Metadata } from "next";
import { ToolFrame } from "@/components/tool-frame";
import { NumeralsTool } from "@/components/bengali-kit";

export const metadata: Metadata = {
  title: "সংখ্যা বদল",
  description: "বাংলা ও ইংরেজি অঙ্ক একসাথে — লেখার ভেতরের সংখ্যাগুলোও।",
};

export default function NumeralsPage() {
  return (
    <ToolFrame
      title="সংখ্যা বদল"
      blurb="সরকারি কাগজে বাংলা অঙ্ক, ফর্মে ইংরেজি অঙ্ক। পুরো লেখার ভেতরের সংখ্যাগুলো এক ক্লিকে বদলে নিন।"
    >
      <NumeralsTool />
    </ToolFrame>
  );
}
