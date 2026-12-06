"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";

const LINKS = [
  { href: "/", label: "ওয়ার্কবেঞ্চ", exact: true },
  { href: "/studio/", label: "PDF স্টুডিও" },
  { href: "/library/", label: "লাইব্রেরি" },
  { href: "/tools/", label: "ভাষা টুল" },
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
        <Link href="/" className="brand" aria-label="লেখো — মূল পাতা" onClick={() => setOpen(false)}>
          <Logo />
          <span className="brand__name">লেখো</span>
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
        </nav>

        <div className="header-actions">
          <ThemeToggle />
          <a
            className="header-note"
            href="https://github.com/ayonroy09/lekho"
            target="_blank"
            rel="noreferrer"
          >
            MIT · GitHub
          </a>
          <Link className="site-nav__cta" href="/studio/">
            নতুন রূপান্তর <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>

        <div className="header-mobile-controls">
          <ThemeToggle compact />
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
            PDF → Word স্টুডিও
          </Link>
        </nav>
      )}
    </header>
  );
}
