import type { Metadata } from "next";
import { ToolFrame } from "@/components/tool-frame";
import { StemmerTool } from "@/components/bengali-kit";

export const metadata: Metadata = {
  title: "শব্দমূল",
  description: "বাংলা শব্দের সাধারণ বিভক্তি ছেঁটে মূল শব্দ বের করে।",
};

export default function StemmerPage() {
  return (
    <ToolFrame
      title="শব্দমূল"
      blurb="খোঁজার আগে শব্দটাকে একটু ছোট করে নিলে বেশি ফল পাওয়া যায় — মানুষেরা → মানুষ, বইগুলোকে → বই।"
    >
      <StemmerTool />
    </ToolFrame>
  );
}
