import type { Metadata } from "next";
import localFont from "next/font/local";
import "@fontsource/tiro-bangla/400.css";
import "@fontsource/hind-siliguri/400.css";
import "@fontsource/hind-siliguri/500.css";
import "@fontsource/hind-siliguri/600.css";
import "@fontsource/hind-siliguri/700.css";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

/** Kalpurush (OFL, Tanbin Islam Siyam / OmicronLab) — the face Bengali readers know from Avro. */
const kalpurush = localFont({
  src: "../../public/fonts/Kalpurush-Regular.ttf",
  variable: "--font-kalpurush",
  weight: "400",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "লেখো — PDF থেকে এডিটযোগ্য বাংলা Word",
    template: "%s · লেখো",
  },
  description:
    "বাংলা PDF-এর লেখা, যুক্তাক্ষর ও টেবিল অটুট রেখে এডিটযোগ্য Word (.docx) বানায়। SutonnyMJ/Bijoy ANSI মেরামত করে। ওপেন সোর্স, MIT।",
  applicationName: "Lekho",
  authors: [{ name: "Lekho contributors" }],
  openGraph: {
    title: "লেখো — বাংলা ডকুমেন্ট স্টুডিও",
    description: "PDF থেকে Word, বাংলা অটুট। ওপেন সোর্স।",
    type: "website",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="bn" data-scroll-behavior="smooth" className={kalpurush.variable}>
      <body>
        <a className="skip-link" href="#main">
          মূল অংশে যান
        </a>
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
