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
    default: "লেখো — বাংলা লেখার সব টুল এক জায়গায়",
    template: "%s · লেখো",
  },
  description:
    "PDF-কে এডিটেবল Word, ANSI ফিক্স, ফোনেটিক টাইপিং, বানান চেক, ভয়েস, রোমান আর অনুবাদ — বাংলা লেখার সব টুল এক সাইটে, সাইনআপ ছাড়া।",
  applicationName: "Lekho",
  authors: [{ name: "Lekho contributors" }],
  openGraph: {
    title: "লেখো — বাংলা লেখার সব টুল এক জায়গায়",
    description: "PDF থেকে Word, টাইপিং, বানান, ভয়েস আর অনুবাদ — এক জায়গায়, ব্রাউজারেই।",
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
