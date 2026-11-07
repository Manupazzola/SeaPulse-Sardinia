/**
 * Scala GENERICA di intensità onda per la mappa HOME — non è un giudizio di
 * sicurezza/surfabilità (quello vive nelle soglie per sport+livello in DB),
 * solo un colpo d'occhio orientativo su quanto è mossa una zona. 6 fasce,
 * soglie confermate.
 *
 * Le fasce hanno nomi NEUTRI, non colori: il colore lo decide la mappa
 * (`WAVE_INTENSITY_COLOR` in MapView.tsx, `WAVE_BANDS` in waveLayer.ts) e
 * non è mai verde/giallo/rosso, che sono riservati al semaforo del rischio.
 */
export type WaveIntensityBand = "piatto" | "piccola" | "media" | "formata" | "grande" | "molto-grande";

export function waveIntensityBand(waveHeightM: number): WaveIntensityBand {
  if (waveHeightM < 0.2) return "piatto";
  if (waveHeightM < 0.7) return "piccola";
  if (waveHeightM < 1.5) return "media";
  if (waveHeightM < 2.5) return "formata";
  if (waveHeightM < 3.5) return "grande";
  return "molto-grande";
}
