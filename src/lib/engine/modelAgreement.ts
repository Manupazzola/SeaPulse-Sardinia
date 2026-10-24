/**
 * Indice di accordo tra modelli: quanto si somigliano le previsioni di modelli
 * diversi per la stessa cella e la stessa ora. Più si discostano, meno è sicura
 * la previsione, anche a poche ore di distanza.
 *
 *   vento: ICON-2I, ICON-EU, ECMWF IFS (velocità e direzione a 10 m);
 *   onde:  Copernicus Marine (Mediterraneo) ed ECMWF WAM (altezza significativa totale).
 *
 * È un'INFORMAZIONE, non un giudizio: semafori e finestre migliori non cambiano.
 * Soglie proposte da Claude e confermate dall'autore il 24/10/2026.
 */

export type AgreementLevel = "buono" | "medio" | "scarso";

export type Agreement = {
  level: AgreementLevel;
  /** Quanti modelli hanno il dato a quell'ora (sempre ≥ 2). */
  models: number;
};

export type WindAgreement = Agreement & {
  /** Velocità più alta meno la più bassa, in nodi. */
  speedSpreadKt: number;
  /** Massima differenza di direzione tra due modelli in gradi; null se non conta (vento debole). */
  dirSpreadDeg: number | null;
};

export type WaveAgreement = Agreement & {
  /** Differenza di altezza tra i due modelli, in metri. */
  heightDiffM: number;
};

export type ModelWind = { speedKt: number | null; dirDeg: number | null };

/** Scarto massimo di velocità per un accordo buono / medio (nodi). */
export const WIND_SPREAD_KT = { buono: 4, medio: 8 } as const;
/** Scarto massimo di direzione per un accordo buono / medio (gradi). */
export const WIND_DIR_SPREAD_DEG = { buono: 30, medio: 60 } as const;
/** Sotto questa velocità (in almeno un modello) la direzione non conta: col vento debole gira e basta. */
export const WIND_DIR_MIN_KT = 6;
/** Differenza d'onda per un accordo buono / medio: in metri OPPURE in frazione dell'altezza media. */
export const WAVE_DIFF_M = { buono: 0.3, medio: 0.6 } as const;
export const WAVE_DIFF_FRACTION = { buono: 0.25, medio: 0.5 } as const;

/** I dati arrivano a 0,1 kt e al centimetro: le differenze si arrotondano uguale (niente 0,6000000001 > 0,6). */
const round = (x: number, decimals: number) => Math.round(x * 10 ** decimals) / 10 ** decimals;

function angleDiff(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** Accordo sul vento; null se meno di due modelli hanno velocità e direzione. */
export function windAgreement(models: ModelWind[]): WindAgreement | null {
  const ok = models.filter(
    (m): m is { speedKt: number; dirDeg: number } => m.speedKt !== null && m.dirDeg !== null,
  );
  if (ok.length < 2) return null;
  const speeds = ok.map((m) => m.speedKt);
  const speedSpreadKt = round(Math.max(...speeds) - Math.min(...speeds), 1);
  let dirSpreadDeg: number | null = null;
  if (Math.min(...speeds) >= WIND_DIR_MIN_KT) {
    dirSpreadDeg = 0;
    for (let i = 0; i < ok.length; i++)
      for (let j = i + 1; j < ok.length; j++) dirSpreadDeg = Math.max(dirSpreadDeg, angleDiff(ok[i].dirDeg, ok[j].dirDeg));
  }
  const within = (band: "buono" | "medio") =>
    speedSpreadKt <= WIND_SPREAD_KT[band] && (dirSpreadDeg === null || dirSpreadDeg <= WIND_DIR_SPREAD_DEG[band]);
  const level: AgreementLevel = within("buono") ? "buono" : within("medio") ? "medio" : "scarso";
  return { level, models: ok.length, speedSpreadKt, dirSpreadDeg };
}

/** Accordo sulle onde tra due modelli; null se ne manca uno. */
export function waveAgreement(a: number | null, b: number | null): WaveAgreement | null {
  if (a === null || b === null) return null;
  const heightDiffM = round(Math.abs(a - b), 2);
  const mean = (a + b) / 2;
  const fraction = mean > 0 ? heightDiffM / mean : 0;
  const within = (band: "buono" | "medio") =>
    heightDiffM <= WAVE_DIFF_M[band] || fraction <= WAVE_DIFF_FRACTION[band];
  const level: AgreementLevel = within("buono") ? "buono" : within("medio") ? "medio" : "scarso";
  return { level, models: 2, heightDiffM };
}
