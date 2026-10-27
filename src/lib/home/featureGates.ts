/**
 * Interruttore unico per le funzioni dietro login (livelli di accesso nel
 * brief v4: Ospite / Registrato / Premium spento). `true` = solo registrati
 * (gratis, con account); `false` = per chiunque. Girare un flag per
 * spostarlo — un solo posto da toccare, non serve riscrivere la logica
 * nei componenti che già chiamano `isFeatureUnlocked`.
 * Mai mettere qui semafori, temporali, avvisi o la previsione a 7 giorni:
 * la sicurezza non si chiude mai.
 */
export const FEATURE_GATES = {
  // Decisione dell'autore (27/10): nuvole e pioggia (livello mappa e metriche
  // in scheda) sono per i registrati. Un avviso di pioggia forte resterebbe
  // aperto a tutti: sicurezza.
  cloudsRain: true,
} as const;

export type GatedFeature = keyof typeof FEATURE_GATES;

/** true se la funzione è visibile per questo utente (loggato o no). */
export function isFeatureUnlocked(feature: GatedFeature, loggedIn: boolean): boolean {
  return !FEATURE_GATES[feature] || loggedIn;
}
