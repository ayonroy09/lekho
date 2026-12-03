import Link from "next/link";
import type { ReactNode } from "react";

export function ToolFrame({
  title,
  blurb,
  children,
}: {
  title: string;
  blurb: string;
  children: ReactNode;
}) {
  return (
    <div className="shell" style={{ paddingBlock: 48 }}>
      <Link href="/tools/" className="btn btn--quiet btn--small">
        ← সব টুল
      </Link>
      <header style={{ marginBlock: "18px 22px" }}>
        <span className="eyebrow">একটা টুল</span>
        <h1 className="bangla-book" style={{ fontSize: "clamp(1.6rem, 3vw, 2.2rem)", marginTop: 6 }}>{title}</h1>
        <p className="bangla-book" style={{ color: "var(--muted)", marginTop: 10, maxWidth: "60ch" }}>{blurb}</p>
      </header>
      {children}
    </div>
  );
}
