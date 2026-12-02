import type { RiskColor } from "@/lib/supabase/enums";
import { SURF_LEVELS, type ByLevel } from "./surfLevel";

/** Colori dei due semafori di uno spot a un'ora; `null` = ora mancante (mai un colore inventato). */
export type LevelColors = ByLevel<RiskColor | null>;

export type FavoriteRow<S extends { id: number; name: string }> = {
  spot: S;
  colors: LevelColors;
};

const RANK: Record<RiskColor, number> = { verde: 0, giallo: 1, rosso: 2 };
/** Senza dato: dopo il rosso, mai prima di uno spot con un semaforo vero. */
const MISSING = 3;

const rankOf = (color: RiskColor | null) => (color === null ? MISSING : RANK[color]);

/** Insieme nuovo con `id` aggiunto se mancava, tolto se c'era. */
export function toggleId(ids: ReadonlySet<number>, id: number): Set<number> {
  const next = new Set(ids);
  if (!next.delete(id)) next.add(id);
  return next;
}

/**
 * "I tuoi spot" nel pannello Top spot (brief v4: i preferiti per primi, Top
 * spot tra i propri). A differenza della classifica di tutta l'isola qui c'è
 * OGNI preferito, anche rosso o senza dati: è lo spot che l'utente vuole
 * controllare, e il rosso è un'informazione, non un buco.
 *
 * Ordine: prima il semaforo migliore tra i due livelli (come la classifica
 * Top spot, dove ogni spot conta col livello in cui va meglio), a parità i
 * livelli uno per uno dal più prudente, poi il nome. Spot non più in
 * elenco (tolti dal DB): saltati.
 */
export function rankFavorites<S extends { id: number; name: string }>(
  favoriteIds: ReadonlySet<number>,
  spots: readonly S[],
  colorsBySpot: ReadonlyMap<number, Partial<LevelColors>>,
): FavoriteRow<S>[] {
  return spots
    .filter((spot) => favoriteIds.has(spot.id))
    .map((spot) => {
      const found = colorsBySpot.get(spot.id) ?? {};
      const colors = Object.fromEntries(SURF_LEVELS.map((level) => [level, found[level] ?? null])) as LevelColors;
      return { spot, colors };
    })
    .sort((a, b) => {
      const best = (row: FavoriteRow<S>) => Math.min(...SURF_LEVELS.map((level) => rankOf(row.colors[level])));
      const byLevel = SURF_LEVELS.map((level) => rankOf(a.colors[level]) - rankOf(b.colors[level])).find((d) => d !== 0);
      return best(a) - best(b) || byLevel || a.spot.name.localeCompare(b.spot.name, "it");
    });
}
