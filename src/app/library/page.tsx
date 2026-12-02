import type { Metadata } from "next";
import { LibraryClient } from "./library-client";

export const metadata: Metadata = {
  title: "লাইব্রেরি",
  description: "এই ব্রাউজারে রাখা রূপান্তর করা বাংলা PDF নথির তালিকা।",
};

export default function LibraryPage() {
  return <LibraryClient />;
}
