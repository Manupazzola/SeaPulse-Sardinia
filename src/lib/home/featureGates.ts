/**
 * Interruttore unico per le funzioni dietro login (livelli di accesso nel
 * brief v4: Ospite / Registrato / Premium spento). `true` = solo registrati
 * (gratis, con account); `false` = per chiunque. Girare un flag per
 * spostarlo — un solo posto da toccare, non serve riscrivere la logica
 * nei componenti che già chiamano `isFeatureUnlocked`.
 * Mai mettere qui semafori, temporali, avvisi, pioggia o la previsione a
 * 7 giorni: la sicurezza non si chiude mai.
 */
export const FEATURE_GATES = {
  // Decisione dell'autore (02/01/2027): nuvole e pioggia tornano aperte a tutti;
  // per i registrati ci sono giorni e orari delle finestre migliori (l'ospite
  // vede quante sono: riassumono semafori che può già scorrere ora per ora)…
  bestWindows: true,
  // …e l'elenco delle cam nelle vicinanze (l'ospite vede che ci sono e quante).
  webcams: true,
  // Tabella ora per ora (02/01/2027): comodità. Gli stessi dati, semafori e
  // temporali compresi, l'ospite li vede nella scheda scorrendo le ore.
  hourlyDetail: true,
} as const;

export type GatedFeature = keyof typeof FEATURE_GATES;

/** true se la funzione è visibile per questo utente (loggato o no). */
export function isFeatureUnlocked(feature: GatedFeature, loggedIn: boolean): boolean {
  return !FEATURE_GATES[feature] || loggedIn;
}
