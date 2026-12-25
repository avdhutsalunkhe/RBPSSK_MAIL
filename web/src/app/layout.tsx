import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RMAIL — Self-Hosted Gmail on AWS + S3",
  description:
    "Unlimited custom email addresses & aliases backed by Stalwart Mail Server, AWS S3 storage, and GoDaddy DNS.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
