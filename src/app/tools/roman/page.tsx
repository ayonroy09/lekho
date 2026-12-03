import type { Metadata } from "next";
import { ToolFrame } from "@/components/tool-frame";
import { RomanizerTool } from "@/components/bengali-kit";

export const metadata: Metadata = {
  title: "বাংলা → রোমান",
  description: "বাংলা লেখাকে ইংরেজি অক্ষরে লেখা — খোঁজা, টাইপ করা বা শেখার জন্য।",
};

export default function RomanPage() {
  return (
    <ToolFrame
      title="বাংলা → রোমান"
      blurb="বাংলা লেখা ইংরেজি অক্ষরে বদলে নিন — ami bangla likhi-র উল্টো দিক। যুক্তাক্ষর আর মাত্রা মিলিয়ে লেখা হয়, তাই খুঁজতে বা অন্য কোথাও টাইপ করতে সুবিধা।"
    >
      <RomanizerTool />
    </ToolFrame>
  );
}
