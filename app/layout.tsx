import type { Metadata } from "next";
import "./globals.css";
import { SiteNav } from "@/components/SiteNav";

export const metadata: Metadata = {
  title: "Vector Autopsy",
  description: "Forensic tracking of AI model drift: recommendations, identity, and refusals, probed daily with raw receipts",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <SiteNav />
        <div className="flex-1">{children}</div>
        <footer className="mx-auto w-full max-w-4xl px-6 pb-8">
          <div className="border-t border-border pt-4 font-mono text-[11px] leading-relaxed text-muted">
            chain of custody: subjects served via opencode zen (identity-probed daily) · objective
            ranks from artificial analysis intelligence index · self-ranks = median of 6 samples/day
            across 2 phrasings, list order randomized · raw responses retained for every probe ·
            drift events require a sustained multi-day shift, never a single noisy day
          </div>
        </footer>
      </body>
    </html>
  );
}
