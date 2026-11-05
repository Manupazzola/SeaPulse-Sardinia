// Moltiplicatori confermati con l'istruttore (il brief indicava solo "sabbia vs
// roccia" senza numeri): sabbia 1.0, roccia 1.4, varianti miste interpolate
// linearmente in base a quanto sono vicine a sabbia/roccia pura.
export const BOTTOM_MULTIPLIERS: Readonly<Record<string, number>> = {
  sabbia: 1.0,
  "misto (sabbia prevalente)": 1.1,
  "sabbia/roccia": 1.2,
  roccia: 1.4,
};

/** Fondali che il motore conosce (es. per controllare le schede dei nuovi spot). */
export const BOTTOM_TYPES = Object.keys(BOTTOM_MULTIPLIERS);

export function bottomMultiplier(bottomType: string): number {
  const key = bottomType.trim().toLowerCase();
  const multiplier = BOTTOM_MULTIPLIERS[key];
  if (multiplier === undefined) {
    throw new Error(`Tipo di fondale sconosciuto: "${bottomType}"`);
  }
  return multiplier;
}

/** Altezza onda percepita = altezza effettiva (post-schermatura) × moltiplicatore bottom. */
export function perceivedWaveHeight(effectiveHeightM: number, bottomType: string): number {
  return effectiveHeightM * bottomMultiplier(bottomType);
}
