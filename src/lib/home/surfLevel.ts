export type SurfLevel = "principiante" | "praticante";

/** Più prudente in assenza di un account: usato per chi non è loggato e come
 *  ripiego se, per qualche motivo, l'account non ha ancora un livello salvato. */
export const DEFAULT_SURF_LEVEL: SurfLevel = "principiante";

export function isSurfLevel(value: string | null | undefined): value is SurfLevel {
  return value === "principiante" || value === "praticante";
}
