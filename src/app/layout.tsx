import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import Script from "next/script";
import { env } from "@/config/env";
import { NO_FLASH_THEME_SCRIPT } from "@/lib/home/themePreference";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SeaPulse",
  description: "Rischio e surfabilità meteo-mare per surf, kayak e SUP in Sardegna",
  // Versione di prova aperta solo a chi ha il link (31/10): niente indicizzazione
  // dei motori di ricerca finché l'autore non decide il lancio pubblico.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f6f8" },
    { media: "(prefers-color-scheme: dark)", color: "#08161c" },
  ],
};

// Analytics solo in produzione su Vercel (come Sentry, spento in locale e
// nelle anteprime: non sporcano i conteggi) e solo con l'ID del sito.
// Riferimento statico a NEXT_PUBLIC_VERCEL_ENV, v. src/config/env.ts.
const umamiWebsiteId =
  process.env.NEXT_PUBLIC_VERCEL_ENV === "production" ? env.umamiWebsiteId() : undefined;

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
      <body className="min-h-full flex flex-col bg-surface text-ink">
        {children}
        {umamiWebsiteId && (
          // Dal nostro dominio (rewrite /stats in next.config.ts); senza
          // query nell'indirizzo, rispettando "Do Not Track" del browser.
          <Script
            src="/stats/script.js"
            strategy="afterInteractive"
            data-website-id={umamiWebsiteId}
            data-host-url="/stats"
            data-exclude-search="true"
            data-do-not-track="true"
          />
        )}
      </body>
    </html>
  );
}
