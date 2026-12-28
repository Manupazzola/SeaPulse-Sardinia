import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  // Il badge "N" di sviluppo di Next.js finiva sempre sopra qualche
  // controllo nostro: in basso a sinistra copriva il toggle vento/onde,
  // spostato in alto a destra copriva i bottoni zoom di MapLibre
  // (segnalato dall'utente). Ogni angolo della mappa ha già un elemento
  // nostro — disattivato del tutto invece di continuare a inseguirne uno
  // libero. Non esiste comunque in produzione, solo con `next dev`.
  devIndicators: false,
  // Umami (analytics) passa dal nostro dominio: i blocca-pubblicità
  // scartano le chiamate dirette a umami.is. Script e invio eventi.
  // Service worker delle notifiche (public/sw.js): mai in cache, così una
  // correzione arriva subito a tutti i telefoni iscritti.
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  // Il sito vive su seapulse.it: il vecchio indirizzo rimanda lì, stesso
  // percorso (link condivisi, app già installate). Solo l'host esatto: le
  // anteprime di Vercel (*-sea-pulse.vercel.app) restano raggiungibili.
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "sea-pulse.vercel.app" }],
        destination: "https://seapulse.it/:path*",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      { source: "/stats/script.js", destination: "https://cloud.umami.is/script.js" },
      { source: "/stats/api/send", destination: "https://gateway.umami.is/api/send" },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  // Gli eventi passano dal nostro dominio: molti blocca-pubblicità
  // scartano le chiamate dirette a sentry.io.
  tunnelRoute: "/monitoring",
  telemetry: false,
  silent: !process.env.CI,
  // Source map caricate su Sentry (codice leggibile negli errori) solo se
  // c'è SENTRY_AUTH_TOKEN (segreto, solo su Vercel); dopo il caricamento
  // vengono cancellate dalla build, quindi non sono pubbliche. Senza token
  // (in locale) la build resta com'era.
  org: "seapulse",
  project: "seapulse",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
  // Solo errori, niente tracing né Replay: nessun hook di navigazione e
  // fuori dal bundle il codice che non usiamo.
  suppressOnRouterTransitionStartWarning: true,
  bundleSizeOptimizations: {
    excludeTracing: true,
    excludeReplayIframe: true,
    excludeReplayShadowDom: true,
    excludeReplayWorker: true,
  },
});
