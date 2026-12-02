import { Suspense } from "react";
import type { Metadata } from "next";
import { StudioRoute } from "./studio-route";

export const metadata: Metadata = {
  title: "স্টুডিও",
  description: "PDF থেকে Word — মূল পাতা ও রূপান্তরের পাশাপাশি প্রুফ, ব্রাউজারেই।",
};

export default function StudioPage() {
  return (
    <Suspense fallback={<p className="shell" style={{ padding: "60px 0" }}>নথি খোলা হচ্ছে…</p>}>
      <StudioRoute />
    </Suspense>
  );
}
