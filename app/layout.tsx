import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Vector Autopsy",
  description: "Forensic tracking of AI models' self-image against their measured capability",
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
