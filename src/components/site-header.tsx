import Link from "next/link";
import { Logo } from "./logo";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="shell site-header__inner">
        <Link href="/" className="brand" aria-label="লেখো — প্রথম পাতা">
          <Logo />
          <span className="brand__name">লেখো</span>
          <span className="brand__sub">LEKHO</span>
        </Link>
        <nav className="site-nav" aria-label="মূল নেভিগেশন">
          <Link href="/">PDF → Word</Link>
          <Link href="/library">লাইব্রেরি</Link>
          <Link href="/tools/">লেখার টুল</Link>
          <Link href="/credits">ক্রেডিট</Link>
        </nav>
        <a
          className="header-note"
          href="https://github.com/ayonroy09/lekho"
          target="_blank"
          rel="noreferrer"
          aria-label="GitHub-এ লেখো — ওপেন সোর্স, MIT"
        >
          <span className="header-note__dot" aria-hidden="true" />
          ওপেন সোর্স · MIT
        </a>
      </div>
    </header>
  );
}
