/**
 * Scala GENERICA di intensità onda per la mappa HOME — non è un giudizio di
 * sicurezza/surfabilità (quello vive nelle soglie per sport+livello in DB),
 * solo un colpo d'occhio orientativo su quanto è mossa una zona. In stile
 * Windy (6 fasce: due verdi per distinguere quasi piatto da onda piccola), soglie confermate — colori DIVERSI dal
 * semaforo verde/giallo/rosso usato per il rischio vero, apposta per non far
 * pensare che sia lo stesso giudizio (vedi anche windIntensity.ts, stessa
 * logica ma 3 fasce/semaforo perché quella scala vento è già confermata).
 */
export type WaveIntensityColor = "verde-chiaro" | "verde" | "blu" | "viola-chiaro" | "viola-scuro" | "rosso";

export function waveIntensityColor(waveHeightM: number): WaveIntensityColor {
  if (waveHeightM < 0.2) return "verde-chiaro";
  if (waveHeightM < 0.7) return "verde";
  if (waveHeightM < 1.5) return "blu";
  if (waveHeightM < 2.5) return "viola-chiaro";
  if (waveHeightM < 3.5) return "viola-scuro";
  return "rosso";
}
