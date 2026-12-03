"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { Logo } from "./logo";

const LINKS = [
  { href: "/", label: "টুলবক্স", exact: true },
  { href: "/studio/", label: "রূপান্তর" },
  { href: "/library/", label: "লাইব্রেরি" },
  { href: "/tools/", label: "সব টুল" },
  { href: "/credits/", label: "ক্রেডিট" },
];

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

function isCurrent(pathname: string, href: string, exact = false) {
  const path = BASE && pathname.startsWith(BASE) ? pathname.slice(BASE.length) : pathname;
  if (exact) return path === "/" || path === "";
  return path === href || path.startsWith(href);
}

export function SiteHeader() {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);

  return (
    <header className="site-header">
      <div className="shell site-header__inner">
        <Link href="/" className="brand" aria-label="লেখো — প্রথম পাতা" onClick={() => setOpen(false)}>
          <Logo />
          <span className="brand__name">লেখো</span>
          <span className="brand__sub">LEKHO</span>
        </Link>

        <nav className="site-nav" aria-label="মূল নেভিগেশন">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isCurrent(pathname, link.href, link.exact) ? "page" : undefined}
            >
              {link.label}
            </Link>
          ))}
          <Link className="site-nav__cta" href="/studio/">
            PDF → Word <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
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

        <button
          type="button"
          className="nav-toggle"
          aria-expanded={open}
          aria-controls="site-menu"
          aria-label={open ? "মেনু বন্ধ করুন" : "মেনু খুলুন"}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
        </button>
      </div>

      {open && (
        <nav id="site-menu" className="site-menu shell" aria-label="মোবাইল নেভিগেশন">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isCurrent(pathname, link.href, link.exact) ? "page" : undefined}
              onClick={() => setOpen(false)}
            >
              {link.label}
            </Link>
          ))}
          <Link className="site-menu__cta" href="/studio/" onClick={() => setOpen(false)}>
            PDF → Word
          </Link>
        </nav>
      )}
    </header>
  );
}
