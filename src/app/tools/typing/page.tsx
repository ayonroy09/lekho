import type { Metadata } from "next";
import { ToolFrame } from "@/components/tool-frame";
import { TypingTool } from "@/components/bengali-kit";

export const metadata: Metadata = {
  title: "ফোনেটিক টাইপিং",
  description: "রোমানে লিখুন, বাংলা হয়ে যাবে — যুক্তাক্ষর আর সোয়াসহ।",
};

export default function TypingPage() {
  return (
    <ToolFrame
      title="ফোনেটিক টাইপিং"
      blurb="বাংলা কীবোর্ড শেখার দরকার নেই। ইংরেজি অক্ষরে যেভাবে উচ্চারণ, সেভাবেই লিখুন — akkash লিখলে আক্কাশ, kemon acho লিখলে কেমন আছো।"
    >
      <TypingTool />
    </ToolFrame>
  );
}
