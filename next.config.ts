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
};

export default withSentryConfig(nextConfig, {
  // Gli eventi passano dal nostro dominio: molti blocca-pubblicità
  // scartano le chiamate dirette a sentry.io.
  tunnelRoute: "/monitoring",
  telemetry: false,
  silent: !process.env.CI,
  // Caricamento delle source map rimandato (serve SENTRY_AUTH_TOKEN, segreto):
  // per ora gli errori arrivano con il codice minificato.
  sourcemaps: { disable: true },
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
