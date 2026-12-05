"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Printer } from "lucide-react";
import { decodeShare, type ExportedDocument } from "@/lib/exports";

/**
 * A read-only view of a document carried entirely in the link's fragment. Nothing is uploaded, so
 * a shared link works on the static site and cannot be listed or guessed by the host.
 */
export function ShareView() {
  const [doc, setDoc] = useState<ExportedDocument | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const payload = window.location.hash.replace(/^#d=/, "");
      if (!alive) return;
      if (!payload) {
        setMissing(true);
        return;
      }
      try {
        const value = await decodeShare(payload);
        if (alive) setDoc(value);
      } catch {
        if (alive) setError("লিংকটি পড়া যায়নি; এটি অসম্পূর্ণ বা পুরোনো হতে পারে।");
      }
    };
    void Promise.resolve().then(load);
    return () => {
      alive = false;
    };
  }, []);

  const problem = missing ? "লিংকটিতে কোনো নথি নেই — সম্পূর্ণ লিংকটি কপি হয়েছে কি না দেখুন।" : error;

  return (
    <main className="share">
      <div className="share__bar">
        <Link className="btn btn--quiet btn--small" href="/studio/">
          লেখো স্টুডিও
        </Link>
        <button type="button" className="btn btn--quiet btn--small" onClick={() => window.print()}>
          <Printer size={14} /> প্রিন্ট
        </button>
      </div>

      {problem && (
        <p className="note-strip note-strip--warn" role="alert">
          {problem}
        </p>
      )}

      {!doc && !problem && (
        <p className="share__loading">
          <Loader2 className="spin" size={18} /> নথি খোলা হচ্ছে…
        </p>
      )}

      {doc && (
        <article className="share__doc">
          <h1>{doc.name}</h1>
          {doc.pages.map((page) => (
            <section key={page.pageNumber} className="share__page">
              <h2>পাতা {page.pageNumber}</h2>
              {page.text
                .split(/\n+/)
                .filter((line) => line.trim())
                .map((line, index) => (
                  <p key={index}>{line.trim()}</p>
                ))}
            </section>
          ))}
          <p className="share__note">
            এই লিংকে নথিটি কোথাও আপলোড হয়নি — লেখাটি লিংকের ভেতরেই আছে। সম্পাদনার জন্য লেখো স্টুডিওতে নিজের
            PDF আপলোড করুন।
          </p>
        </article>
      )}
    </main>
  );
}
