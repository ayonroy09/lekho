import Link from "next/link";
import { Logo } from "./logo";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="shell site-footer__grid">
        <div>
          <div className="brand brand--footer">
            <Logo size={28} />
            <span className="brand__name">লেখো</span>
          </div>
          <p className="site-footer__note">
            বাংলা ডকুমেন্ট কনভার্সন, OCR টেবিল রিকনস্ট্রাকশন, Bijoy মেরামত, ফোনেটিক টাইপিং ও প্রুফিং — সবই চলে
            আপনার ব্রাউজারে, শূন্য সার্ভার আপলোডে।
          </p>
        </div>
        <div>
          <p className="footer-heading">ওয়ার্কস্পেস</p>
          <Link href="/">ওয়ার্কবেঞ্চ</Link>
          <Link href="/studio/">PDF → Word স্টুডিও</Link>
          <Link href="/library/">লাইব্রেরি</Link>
          <Link href="/tools/">সব ভাষা টুল</Link>
          <Link href="/credits/">ক্রেডিট ও লাইসেন্স</Link>
        </div>
        <div>
          <p className="footer-heading">ওপেন সোর্স</p>
          <p className="site-footer__small">
            ansibangla, bnbphoneticparser, PDF.js, Tesseract.js ও docx-এর ভিত্তির ওপর তৈরি। সম্পূর্ণ সোর্স কোড{" "}
            <a href="https://github.com/ayonroy09/lekho" target="_blank" rel="noreferrer">
              github.com/ayonroy09/lekho
            </a>{" "}
            ঠিকানায় MIT লাইসেন্সে উন্মুক্ত।
          </p>
        </div>
      </div>
      <div className="shell site-footer__base">
        <span>লেখো · MIT License · ২০২৬</span>
        <span>১০০% ক্লায়েন্ট-সাইড প্রাইভেসি</span>
      </div>
    </footer>
  );
}
