import type { Metadata } from "next";
import { ToolFrame } from "@/components/tool-frame";
import { ScriptCheck } from "@/components/script-check";

export const metadata: Metadata = {
  title: "কোন লেখা কেমন",
  description: "পুরনো Bijoy, ইউনিকোড বাংলা আর ইংরেজি — লাইন ধরে আলাদা করে চেনায়।",
};

export default function ScriptPage() {
  return (
    <ToolFrame
      title="কোন লেখা কেমন"
      blurb="মিশ্র কাগজে একই পাতায় পুরনো Bijoy, নতুন বাংলা আর ইংরেজি থাকে। এখানে লাইন ধরে দেখুন কোনটা কী — আর Bijoy অংশটুকু সাথে সাথেই বদলে দেখুন।"
    >
      <ScriptCheck />
    </ToolFrame>
  );
}
