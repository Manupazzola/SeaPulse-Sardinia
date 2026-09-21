import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Il badge "N" di sviluppo di Next.js finiva sempre sopra qualche
  // controllo nostro: in basso a sinistra copriva il toggle vento/onde,
  // spostato in alto a destra copriva i bottoni zoom di MapLibre
  // (segnalato dall'utente). Ogni angolo della mappa ha già un elemento
  // nostro — disattivato del tutto invece di continuare a inseguirne uno
  // libero. Non esiste comunque in produzione, solo con `next dev`.
  devIndicators: false,
};

export default nextConfig;
