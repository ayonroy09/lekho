import Link from "next/link";
import { Logo } from "./logo";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="shell site-footer__grid">
        <div>
          <div className="brand brand--footer">
            <Logo size={24} />
            <span className="brand__name">লেখো</span>
          </div>
          <p className="site-footer__note">
            বাংলা নথি নিয়ে কাজ করা মানুষদের জন্য একটি ছোট, খোলা যন্ত্র। ফাইল আপনার কম্পিউটার ছেড়ে যায় না।
          </p>
        </div>
        <div>
          <p className="footer-heading">চলাচল</p>
          <Link href="/">স্টুডিও</Link>
          <Link href="/library">লাইব্রেরি</Link>
          <Link href="/tools/">লেখার টুল</Link>
          <Link href="/credits">ক্রেডিট ও লাইসেন্স</Link>
          <a href="https://github.com/ayonroy09/lekho" target="_blank" rel="noreferrer">
            GitHub-এ দেখুন
          </a>
        </div>
        <div>
          <p className="footer-heading">কৃতজ্ঞতা</p>
          <p className="site-footer__small">
            SohojPDF, Kagoj.ai, Shothik ও Borno OCR-এর ধারণা থেকে অনুপ্রাণিত। SutonnyMJ ম্যাপিং{" "}
            <a href="https://github.com/ragib06/ansibangla" rel="noreferrer" target="_blank">
              ansibangla
            </a>{" "}
            (MIT) থেকে।
          </p>
        </div>
      </div>
      <div className="shell site-footer__base">
        <span>MIT License · ২০২৬</span>
        <span>তৈরি হয়েছে বাংলা নথির জন্য</span>
      </div>
    </footer>
  );
}
