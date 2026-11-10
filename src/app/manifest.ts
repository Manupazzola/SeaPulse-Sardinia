import type { MetadataRoute } from "next";

/**
 * Convenzione nativa App Router: Next.js serve questo automaticamente su
 * /manifest.webmanifest e inietta da solo il <link rel="manifest"> — non
 * serve aggiungerlo a mano in layout.tsx. Sfondo di avvio = blu del logo
 * (icona senza stacco), barra = superficie scura della UI: valgono per l'avvio
 * dell'app installata, non per la UI, quindi restano fissi indipendentemente dal
 * tema scelto in-app.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SeaPulse",
    short_name: "SeaPulse",
    description: "Rischio e surfabilità meteo-mare per surf, kayak e SUP in Sardegna",
    start_url: "/",
    display: "standalone",
    background_color: "#10262f",
    theme_color: "#08161c",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      // Android ritaglia l'icona con la sua sagoma: fondo pieno e onda nella zona
      // sicura. Rigenerarle con `node scripts/build-maskable-icons.mjs`.
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
