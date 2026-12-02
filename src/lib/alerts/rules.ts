import type { RiskColor } from "@/lib/supabase/enums";

/**
 * Regole degli avvisi sui preferiti: decisioni dell'autore del 02/12/2026.
 * Un posto solo: le usano il calcolo degli avvisi (pipeline) e i testi
 * dell'app che le spiegano, così non possono divergere.
 *
 * Comodità, non sicurezza: un avviso non cambia nessun semaforo, e la sua
 * assenza non vuol dire che il mare sia brutto.
 */

/** Ore consecutive di luce che servono per una finestra da segnalare. */
export const ALERT_MIN_HOURS = 2;

/** Quanti giorni avanti si guarda: oltre, la previsione è meno affidabile. */
export const ALERT_DAYS_AHEAD = 3;

/** Colori che fanno scattare l'avviso, su uno qualsiasi dei due livelli (Beginner o Surfer). */
export const ALERT_COLORS: readonly RiskColor[] = ["verde", "giallo"];

/** Avviso anche quando una finestra già segnalata sparisce al giro dopo. */
export const ALERT_ON_CANCEL = true;
