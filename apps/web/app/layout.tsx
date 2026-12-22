import type { Metadata } from "next";
import { Geist } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font" });

export const metadata: Metadata = {
  title: { default: "Docx", template: "%s · Docx" },
  description: "Write documents together, live. Import a file, share it, and choose who can edit.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={geist.variable}>
      <body>{children}</body>
    </html>
  );
}
