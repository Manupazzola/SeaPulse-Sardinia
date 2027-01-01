import type { RiskColor } from "@/lib/supabase/enums";
import { isWithinSwellWindow } from "./exposureWindow";
import type { MessageKey } from "@/lib/i18n/t";

type WindCap = {
  color: RiskColor;
  /** Settore di provenienza del vento, gradi [min, max] (a cavallo di 0 se min > max). */
  windFromMinDeg: number;
  windFromMaxDeg: number;
  /** Vento minimo (nodi, incluso) da cui il tetto scatta. */
  minWindKt: number;
  /** Perché, mostrato nella scheda accanto al semaforo: chiave del testo dell'autore. */
  reason: MessageKey;
};

/**
 * Pericoli che il motore non misura (es. corrente), decisi dall'autore per spot e
 * livello: con la condizione di vento indicata il colore non può essere migliore
 * del tetto. Tetto "rosso" = rosso. Solo il colore finale: punteggio e veto
 * del motore non cambiano.
 *
 * - platamona-torretta / principiante (28/10/2026, istruttore): con maestrale
 *   la corrente in quel tratto porta via fino a 3 spiagge di distanza ⇒ rosso.
 *   Soglia 15 kt scelta dall'autore. Settore NW 292,5°–337,5° PROVVISORIO: scelto
 *   da Claude attorno al caso del 24/10 (vento 296–310°), l'autore non ha dato i
 *   gradi. Il Surfer non cambia.
 * - platamona-beachbreak / principiante (01/01/2027, istruttore): stessa corrente della
 *   Torretta, a ~600 m ⇒ rosso da 15 kt. Settore 280°–337,5° proposto da Claude (più
 *   largo: il maestrale previsto per l'8/1 era a 290°) e confermato dall'autore.
 * - scivu / principiante e praticante (15/11/2026, scheda dello spot): col maestrale
 *   si formano correnti di risacca ⇒ rosso per tutti e due. Soglia 15 kt: nessuna
 *   fonte dà i nodi, l'ha proposta Claude in chat su richiesta dell'autore (motivo
 *   nel commento della scheda) e l'autore l'ha consegnata così. Settore NW
 *   292,5°–337,5°, lo stesso della Torretta: confermato dall'autore il 15/11/2026.
 */
const SCIVU_MAESTRALE: WindCap = {
  color: "rosso",
  windFromMinDeg: 292.5,
  windFromMaxDeg: 337.5,
  minWindKt: 15,
  reason: "risk.cap.correntiRisacca",
};

const WIND_CAPS: Record<string, Partial<Record<string, WindCap>>> = {
  "platamona-torretta": {
    principiante: {
      color: "rosso",
      windFromMinDeg: 292.5,
      windFromMaxDeg: 337.5,
      minWindKt: 15,
      reason: "risk.cap.correnteForte",
    },
  },
  "platamona-beachbreak": {
    principiante: {
      color: "rosso",
      windFromMinDeg: 280,
      windFromMaxDeg: 337.5,
      minWindKt: 15,
      reason: "risk.cap.correnteForte",
    },
  },
  scivu: {
    principiante: SCIVU_MAESTRALE,
    praticante: SCIVU_MAESTRALE,
  },
};

/** Tutti i tetti, per spiegarli (pagina "Come calcoliamo"). */
export function listSpotLevelCaps(): { slug: string; levelCode: string; cap: Readonly<WindCap> }[] {
  return Object.entries(WIND_CAPS).flatMap(([slug, byLevel]) =>
    Object.entries(byLevel ?? {}).flatMap(([levelCode, cap]) => (cap ? [{ slug, levelCode, cap }] : [])),
  );
}

/** Lo spot ha almeno un tetto nel codice (serve alle schede dei nuovi spot con pericoli particolari). */
export function hasSpotLevelCap(slug: string): boolean {
  return WIND_CAPS[slug] !== undefined;
}

const ORDER: Record<RiskColor, number> = { verde: 0, giallo: 1, rosso: 2 };

type Wind = { speedKt: number; directionDeg: number };

function activeCap(slug: string, levelCode: string, wind: Wind): WindCap | null {
  const cap = WIND_CAPS[slug]?.[levelCode];
  if (!cap) return null;
  const inSector = isWithinSwellWindow(
    wind.directionDeg,
    cap.windFromMinDeg,
    cap.windFromMaxDeg,
    cap.windFromMinDeg > cap.windFromMaxDeg,
  );
  return inSector && wind.speedKt >= cap.minWindKt ? cap : null;
}

export function capRiskColor(slug: string, levelCode: string, color: RiskColor, wind: Wind): RiskColor {
  const cap = activeCap(slug, levelCode, wind);
  if (!cap) return color;
  return ORDER[color] >= ORDER[cap.color] ? color : cap.color;
}

/** Motivo del tetto se scatta con questo vento (null = nessun tetto). */
export function capReason(slug: string, levelCode: string, wind: Wind): MessageKey | null {
  return activeCap(slug, levelCode, wind)?.reason ?? null;
}
