/**
 * Interruttore unico per ogni funzione "freemium" prevista dal brief
 * (nuvole/pioggia, in futuro swell/corrente dettagliati, webcam, previsione
 * 7gg...). Oggi tutto `false` = gratis per chiunque, loggato o no; girare un
 * flag a `true` quando si deciderà di metterlo dietro login (o pagamento) —
 * un solo posto da toccare, non serve riscrivere la logica nei componenti
 * che già chiamano `isFeatureUnlocked`.
 */
export const FEATURE_GATES = {
  cloudsRain: false,
} as const;

export type GatedFeature = keyof typeof FEATURE_GATES;

/** true se la funzione è visibile per questo utente (loggato o no). */
export function isFeatureUnlocked(feature: GatedFeature, loggedIn: boolean): boolean {
  return !FEATURE_GATES[feature] || loggedIn;
}
