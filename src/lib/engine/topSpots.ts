import type { RiskColor } from "@/lib/supabase/enums";

/** Quante ore dopo quella scelta si guardano per "resta buono per Nh". */
export const TOP_SPOTS_LOOKAHEAD_HOURS = 6;
export const TOP_SPOTS_COUNT = 3;

export type SpotHourRisk = {
  spotId: number;
  /** 0 = ora scelta, 1 = ora dopo, … */
  offset: number;
  color: RiskColor;
  /** Punteggio del motore (media pesata 0-2): più basso = migliore. */
  score: number;
};

export type TopSpot = {
  spotId: number;
  color: Extract<RiskColor, "verde" | "giallo">;
  /** Ore consecutive da quella scelta in cui resta almeno di questo colore (max LOOKAHEAD+1). */
  goodHours: number;
  score: number;
};

const COLOR_RANK = { verde: 0, giallo: 1, rosso: 2 } as const;

/**
 * Classifica "dove andare" per UN livello (scelte con l'utente, 2026-09-27):
 * - mai un rosso: se non c'è nessun verde né giallo la lista è vuota (e l'app
 *   lo dice), niente "meno peggio";
 * - prima tutti i verdi, poi i gialli;
 * - a parità di colore vince chi resta buono più a lungo nelle ore dopo, poi il
 *   punteggio del motore più basso.
 * Ore mancanti (buchi nei dati) interrompono il "resta buono".
 */
export function rankTopSpots(rows: SpotHourRisk[], count = TOP_SPOTS_COUNT): TopSpot[] {
  const bySpot = new Map<number, Map<number, SpotHourRisk>>();
  for (const r of rows) {
    if (!bySpot.has(r.spotId)) bySpot.set(r.spotId, new Map());
    bySpot.get(r.spotId)!.set(r.offset, r);
  }

  const candidates: TopSpot[] = [];
  for (const [spotId, hours] of bySpot) {
    const now = hours.get(0);
    if (!now || now.color === "rosso") continue;
    let goodHours = 0;
    for (let h = 0; h <= TOP_SPOTS_LOOKAHEAD_HOURS; h++) {
      const r = hours.get(h);
      if (!r || COLOR_RANK[r.color] > COLOR_RANK[now.color]) break;
      goodHours++;
    }
    candidates.push({ spotId, color: now.color, goodHours, score: now.score });
  }

  return candidates.sort(compare).slice(0, count);
}

export type CombinedTopSpot = TopSpot & {
  /** Buono solo per chi ha esperienza: rosso (o senza dati) per il livello prudente. */
  expertsOnly: boolean;
};

/**
 * Una sola classifica per tutti (scelta con l'utente, 2026-09-27: niente
 * schede Beginner/Surfer nel pannello). Ogni spot conta col livello in cui va
 * meglio; se è buono solo per il livello esperto viene segnato `expertsOnly`,
 * così un verde "da esperti" non sembra adatto a chi comincia.
 */
export function rankTopSpotsCombined(
  cautious: SpotHourRisk[],
  expert: SpotHourRisk[],
  count = TOP_SPOTS_COUNT,
): CombinedTopSpot[] {
  const all = Number.MAX_SAFE_INTEGER;
  const forCautious = rankTopSpots(cautious, all);
  const cautiousIds = new Set(forCautious.map((t) => t.spotId));
  const best = new Map<number, TopSpot>();
  for (const t of [...forCautious, ...rankTopSpots(expert, all)]) {
    const prev = best.get(t.spotId);
    if (!prev || compare(t, prev) < 0) best.set(t.spotId, t);
  }
  return [...best.values()]
    .sort(compare)
    .slice(0, count)
    .map((t) => ({ ...t, expertsOnly: !cautiousIds.has(t.spotId) }));
}

function compare(a: TopSpot, b: TopSpot): number {
  return (
    COLOR_RANK[a.color] - COLOR_RANK[b.color] ||
    b.goodHours - a.goodHours ||
    a.score - b.score ||
    a.spotId - b.spotId
  );
}
