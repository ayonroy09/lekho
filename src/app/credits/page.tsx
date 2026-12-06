import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "ক্রেডিট ও লাইসেন্স",
  description: "লেখো যাদের কাজ ও ধারণার উপর দাঁড়িয়ে তৈরি — কৃতজ্ঞতা ও লাইসেন্স।",
};

export default function CreditsPage() {
  return (
    <div className="shell">
      <article className="prose-page">
        <span className="eyebrow">ওপেন সোর্স · MIT</span>
        <h1>যাদের কাজের উপর দাঁড়িয়ে লেখো</h1>
        <p>
          লেখো কোনো বন্ধ সেবার ক্লোন নয়। এটি খোলা লাইব্রেরি, খোলা ফন্ট আর বাংলা কমিউনিটির প্রকাশিত কাজের উপরে
          দাঁড়িয়ে তৈরি। নিচে প্রতিটি ঋণের নাম, কাজের ধরন ও লাইসেন্স।
        </p>

        <h2>অনুপ্রেরণা ও ফিচার-মানদণ্ড</h2>
        <ul className="credit-list">
          <li>
            <b>SohojPDF</b> — TAX Consultant BD। PDF থেকে লেআউটসহ Word, ANSI/Bijoy মেরামত ও পাশাপাশি তুলনার
            ধারণা এখান থেকেই। <a href="https://taxconsultant.com.bd/sohojpdf/" target="_blank" rel="noreferrer">taxconsultant.com.bd/sohojpdf</a>
          </li>
          <li>
            <b>Kagoj.ai</b> — বাংলাদেশ সরকারের বাংলা ভাষা প্রযুক্তির প্ল্যাটফর্ম (EBLICT / Bangla.gov.bd)। OCR,
            টেক্সট-টু-স্পিচ, স্পিচ-টু-টেক্সট, অনুবাদ ও ডাউনলোডযোগ্য আউটপুটের লক্ষ্য এখান থেকেই অনুপ্রাণিত।{" "}
            <a href="https://kagoj.ai/" target="_blank" rel="noreferrer">kagoj.ai</a>
          </li>
          <li>
            <b>Shothik</b>, <b>Borno OCR</b>, <b>Kotha</b> ও <b>Uccaron</b> — বাংলা বানান/ব্যাকরণ, OCR, স্পিচ ও
            ভয়েসের রেফারেন্স। <a href="https://bangla.gov.bd/" target="_blank" rel="noreferrer">bangla.gov.bd</a>
          </li>
          <li>
            <b>doclu</b> — স্টেপ-বাই-স্টেপ পাইপলাইন, পাতা-ভিত্তিক রিপোর্ট ও প্রুফ শিটের UI রেফারেন্স।{" "}
            <a href="https://doclu.com/" target="_blank" rel="noreferrer">doclu.com</a>
          </li>
        </ul>

        <h2>সরাসরি ব্যবহৃত কোড</h2>
        <ul className="credit-list">
          <li>
            <b>ansibangla</b> — Ragib Ahsan (MIT)। SutonnyMJ/Bijoy ANSI-এর গ্লিফ ম্যাপ, প্র-কার, রেফ ও ফলা
            পুনর্বিন্যাসের অ্যালগরিদম এখান থেকে TypeScript-এ রূপান্তরিত।{" "}
            <a href="https://github.com/ragib06/ansibangla" target="_blank" rel="noreferrer">github.com/ragib06/ansibangla</a>
          </li>
          <li>
            <b>bnbphoneticparser</b> — Porimol Chandro (MIT)। রোমান → বাংলা ফোনেটিক ইঞ্জিন।{" "}
            <a href="https://github.com/porimol/bnbphoneticparser" target="_blank" rel="noreferrer">github.com/porimol/bnbphoneticparser</a>
          </li>
          <li>
            <b>banglascriptbot</b> — Joy Bose (MIT)। ITRANS নিয়মে রোমান থেকে বাংলা লেখার ধাঁচ।{" "}
            <a href="https://github.com/joyboseroy/banglascriptbot" target="_blank" rel="noreferrer">github.com/joyboseroy/banglascriptbot</a>
          </li>
          <li>
            <b>PDF.js</b> — Mozilla (Apache-2.0)। PDF-এর লেখার স্তর ও অবস্থান পড়া।
          </li>
          <li>
            <b>docx</b> — Dolan Miu (MIT)। OOXML Word ফাইল তৈরি।
          </li>
          <li>
            <b>Next.js</b> ও <b>React</b> (MIT), <b>Lucide</b> (ISC), <b>JSZip</b> (MIT)।
          </li>
          <li>
            <b>Tesseract.js</b> (Apache-2.0) ও <b>tessdata</b> বাংলা/ইংরেজি মডেল — স্ক্যান করা পাতা OCR। মডেলগুলো
            প্রথম ব্যবহারে ব্রাউজারে নামে।
          </li>
          <li>
            <b>MyMemory Translation API</b> — অনুবাদ শুধু চাপলে ব্যবহৃত হয়, শুধু লেখাটুকু পাঠায়।{" "}
            <a href="https://mymemory.translated.net/" target="_blank" rel="noreferrer">mymemory.translated.net</a>
          </li>
          <li>
            <b>Web Speech API</b> — ব্রাউজারের নিজের ভয়েস (পড়ে শোনানো ও ভয়েস ইনপুট)। সার্ভারে কিছু যায় না।
          </li>
          <li>
            <b>ওপেন-সোর্স বাংলা ফন্ট (SIL OFL 1.1)</b> — <b>Hind Siliguri</b>, <b>Kalpurush</b> (OmicronLab),{" "}
            <b>Noto Sans Bengali</b>, <b>Noto Serif Bengali</b>, <b>Tiro Bangla</b>, <b>Anek Bangla</b>, <b>Mina</b> এবং{" "}
            <b>Baloo Da 2</b>। প্রতিটি ফন্টই অ্যাপের ভেতর সরাসরি প্রিভিউ এবং এক্সপোর্ট করা <code>.docx</code> ফাইলের
            ভেতর এম্বেড করার জন্য যুক্ত।
          </li>
        </ul>

        <h2>লাইসেন্স</h2>
        <p>
          লেখোর নিজের কোড MIT লাইসেন্সে প্রকাশিত — ব্যবহার, পরিবর্তন ও পুনঃবিতরণ অবাধ, কপিরাইট নোট রাখলে। ব্যবহৃত
          লাইব্রেরিগুলোর নিজস্ব লাইসেন্স অপরিবর্তিত। SohojPDF বা Kagoj.ai-এর কোনো সোর্স কোড এখানে নেই; তাদের নাম
          কৃতজ্ঞতা ও প্রোডাক্ট-রেফারেন্স হিসেবে উল্লেখ করা হয়েছে। সোর্স ও সম্পূর্ণ লাইসেন্স তালিকা:{" "}
          <a href="https://github.com/ayonroy09/lekho" target="_blank" rel="noreferrer">
            github.com/ayonroy09/lekho
          </a>।
        </p>

        <h2>অবদান</h2>
        <p>
          বাংলা PDF-এর নতুন নমুনা, ভাঙা যুক্তাক্ষরের রিপোর্ট, নতুন ফন্ট বা OCR ও বানান পরীক্ষার কাজ — সবই স্বাগত।
          প্রথম ধাপের ফোকাস: লেখার স্তরসহ PDF-কে বিশ্বাসযোগ্যভাবে Word বানানো।
        </p>

        <p style={{ marginTop: 28 }}>
          <Link className="btn btn--primary btn--small" href="/">
            স্টুডিওতে ফিরুন
          </Link>
        </p>
      </article>
    </div>
  );
}
