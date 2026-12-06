import type { Metadata } from "next";
import localFont from "next/font/local";
import "@fontsource/tiro-bangla/400.css";
import "@fontsource/hind-siliguri/400.css";
import "@fontsource/hind-siliguri/500.css";
import "@fontsource/hind-siliguri/600.css";
import "@fontsource/hind-siliguri/700.css";
import "@fontsource/noto-sans-bengali/400.css";
import "@fontsource/noto-sans-bengali/600.css";
import "@fontsource/noto-sans-bengali/700.css";
import "@fontsource/noto-serif-bengali/400.css";
import "@fontsource/noto-serif-bengali/600.css";
import "@fontsource/noto-serif-bengali/700.css";
import "@fontsource/anek-bangla/400.css";
import "@fontsource/anek-bangla/600.css";
import "@fontsource/anek-bangla/700.css";
import "@fontsource/mina/400.css";
import "@fontsource/mina/700.css";
import "@fontsource/baloo-da-2/400.css";
import "@fontsource/baloo-da-2/600.css";
import "@fontsource/baloo-da-2/700.css";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

/** Kalpurush (OFL, Tanbin Islam Siyam / OmicronLab) — traditional Bengali editorial typography. */
const kalpurush = localFont({
  src: "../../public/fonts/Kalpurush-Regular.ttf",
  variable: "--font-kalpurush",
  weight: "400",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "লেখো — বাংলা PDF, OCR ও ডকুমেন্ট স্টুডিও",
    template: "%s · লেখো",
  },
  description:
    "PDF ও স্ক্যান করা নথি থেকে নির্ভুল টেবিলসহ এডিটেবল Word, Bijoy ফিক্স, ফোনেটিক টাইপিং, বানান যাচাই ও অনুবাদ — শতভাগ আপনার ব্রাউজারেই।",
  applicationName: "লেখো (Lekho)",
  authors: [{ name: "Lekho open-source contributors" }],
  openGraph: {
    title: "লেখো — বাংলা PDF, OCR ও ডকুমেন্ট স্টুডিও",
    description: "স্ক্যান করা বাংলা PDF থেকে টেবিলসহ Word, Bijoy মেরামত ও ১১টি বাংলা ভাষা টুল — একদম ব্রাউজারেই।",
    type: "website",
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var k="lekho-theme";var s=localStorage.getItem(k);var d=s==="dark"||(s!=="light"&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light";}catch(e){document.documentElement.dataset.theme="light";}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="bn" data-scroll-behavior="smooth" className={kalpurush.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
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
