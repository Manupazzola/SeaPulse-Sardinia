/**
 * Interruttore unico per le funzioni dietro login (livelli di accesso nel
 * brief v4: Ospite / Registrato / Premium spento). Oggi tutto `false` =
 * gratis per chiunque, loggato o no; girare un flag a `true` per metterlo
 * dietro login — un solo posto da toccare, non serve riscrivere la logica
 * nei componenti che già chiamano `isFeatureUnlocked`.
 * Mai mettere qui semafori, temporali, avvisi o la previsione a 7 giorni:
 * la sicurezza non si chiude mai.
 */
export const FEATURE_GATES = {
  cloudsRain: false,
} as const;

export type GatedFeature = keyof typeof FEATURE_GATES;

/** true se la funzione è visibile per questo utente (loggato o no). */
export function isFeatureUnlocked(feature: GatedFeature, loggedIn: boolean): boolean {
  return !FEATURE_GATES[feature] || loggedIn;
}
