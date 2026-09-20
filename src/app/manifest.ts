import type { MetadataRoute } from "next";

/**
 * Convenzione nativa App Router: Next.js serve questo automaticamente su
 * /manifest.webmanifest e inietta da solo il <link rel="manifest"> — non
 * serve aggiungerlo a mano in layout.tsx. Colori del brand (blu notte del
 * logo) invece del tema chiaro di default: è lo sfondo di avvio/splash
 * dell'app installata, non la UI, quindi resta fisso indipendentemente dal
 * tema scelto in-app.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SeaPulse",
    short_name: "SeaPulse",
    description: "Rischio e surfabilità meteo-mare per surf, kayak e SUP in Sardegna",
    start_url: "/",
    display: "standalone",
    background_color: "#05121c",
    theme_color: "#05121c",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
