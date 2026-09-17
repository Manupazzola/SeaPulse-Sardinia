import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SeaPulse",
  description: "Rischio e surfabilità meteo-mare per surf, kayak e SUP in Sardegna",
};

export const viewport: Viewport = {
  themeColor: "#05121c",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="it" className={`${geistSans.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-ocean-950 text-foam">{children}</body>
    </html>
  );
}
