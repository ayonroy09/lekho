import type { Metadata } from "next";
import { ToolFrame } from "@/components/tool-frame";
import { StopwordTool } from "@/components/bengali-kit";

export const metadata: Metadata = {
  title: "স্টপওয়ার্ড",
  description: "লেখায় কোন সাধারণ শব্দ কতবার আছে গুনে দেখায়।",
};

export default function StopwordsPage() {
  return (
    <ToolFrame
      title="স্টপওয়ার্ড"
      blurb="কোন শব্দগুলো শুধু বাক্য জোড়ে, অর্থ বহন করে না — সেগুলো গুনে দেখলে লেখার আসল বিষয়টা সহজে ধরা পড়ে।"
    >
      <StopwordTool />
    </ToolFrame>
  );
}
