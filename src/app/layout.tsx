import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { NO_FLASH_THEME_SCRIPT } from "@/lib/home/themePreference";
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
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f7fa" },
    { media: "(prefers-color-scheme: dark)", color: "#05121c" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: lo script no-flash in <head> scrive
    // data-theme su questo nodo prima che React idrati, apposta — è un
    // mismatch atteso (v. NO_FLASH_THEME_SCRIPT), non un bug da segnalare.
    <html lang="it" className={`${geistSans.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Applica un tema scelto esplicitamente prima del primo paint, così
            non si vede un lampo del tema di sistema mentre React idrata. */}
        <script dangerouslySetInnerHTML={{ __html: NO_FLASH_THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-surface text-ink">{children}</body>
    </html>
  );
}
