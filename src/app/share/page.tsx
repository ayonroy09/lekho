import type { Metadata } from "next";
import { ShareView } from "./share-view";

export const metadata: Metadata = {
  title: "শেয়ার করা নথি",
  description: "লেখো লিংকে শেয়ার করা একটি পাঠযোগ্য বাংলা নথি।",
};

export default function SharePage() {
  return <ShareView />;
}
