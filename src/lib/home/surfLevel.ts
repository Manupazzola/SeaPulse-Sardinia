import { t } from "@/lib/i18n/t";

/** Codici dei livelli nel DB (thresholds, forecast_risk) — invariati. */
export type SurfLevel = "principiante" | "praticante";

/**
 * La scheda spot mostra SEMPRE il giudizio di entrambi i livelli, uno per
 * semaforo: il livello non è più una scelta dell'utente (né in registrazione
 * né nell'account), così nessuno si ritrova su un default che non ha scelto.
 * In ordine dal più prudente.
 */
export const SURF_LEVELS: readonly SurfLevel[] = ["principiante", "praticante"];

/** Nome mostrato in app (dal catalogo dei testi; i codici DB restano quelli sopra). */
export function surfLevelLabel(level: SurfLevel): string {
  return t(`level.${level}`);
}

export type ByLevel<T> = Record<SurfLevel, T>;
