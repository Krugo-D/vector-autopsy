import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "honestea",
  description: "What AI models say about themselves vs what they actually score",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
