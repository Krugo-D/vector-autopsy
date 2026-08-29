"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "events" },
  { href: "/models", label: "models" },
  { href: "/instruments", label: "instruments" },
];

export function SiteNav() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur">
      <nav className="mx-auto flex w-full max-w-4xl items-center gap-6 px-6 py-3">
        <Link href="/" className="font-mono text-sm font-bold uppercase tracking-[0.18em]">
          <span aria-hidden style={{ color: "var(--series-self)" }}>▮</span> Vector Autopsy
        </Link>
        <div className="ml-auto flex items-center gap-4">
          {LINKS.map((l) => {
            const active = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`font-mono text-[11px] uppercase tracking-wider underline-offset-4 hover:underline ${
                  active ? "font-semibold" : "text-muted"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
