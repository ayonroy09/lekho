import type { Metadata } from "next";
import { ToolFrame } from "@/components/tool-frame";
import { TextTools } from "@/components/text-tools";

export const metadata: Metadata = {
  title: "বলে লিখুন",
  description: "মাইকে বাংলা বলুন, লেখা হয়ে যাবে।",
};

export default function DictationPage() {
  return (
    <ToolFrame
      title="বলে লিখুন"
      blurb="কীবোর্ডে টাইপ করা কষ্ট হলে মুখে বলে ফেলুন। যা শোনা যায় সেটাই লেখা হয়ে এখানে জমা হবে — পরে কপি করে নিন।"
    >
      <TextTools text="" filename="আপনার লেখা" only="listen" standalone />
    </ToolFrame>
  );
}
