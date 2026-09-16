import type { ThresholdBand } from "@/types/engine";
import type { SurfThresholdSet } from "@/lib/engine/computeSurfRisk";
import type { KayakThresholdSet } from "@/lib/engine/computeKayakRisk";

/** Riga grezza della tabella `thresholds`, così come arriva da Supabase. */
export type ThresholdRow = {
  sportId: string;
  levelCode: string | null;
  variableCode: string;
  color: ThresholdBand["color"];
  minValue: number | null;
  minInclusive: boolean;
  maxValue: number | null;
  maxInclusive: boolean;
  isVeto: boolean;
};

function toBand(row: ThresholdRow): ThresholdBand {
  return {
    color: row.color,
    minValue: row.minValue,
    minInclusive: row.minInclusive,
    maxValue: row.maxValue,
    maxInclusive: row.maxInclusive,
    isVeto: row.isVeto,
  };
}

/**
 * Righe applicabili a sport+livello: `level_code` NULL vale per ogni livello
 * (es. vento surf), altrimenti deve combaciare esattamente col livello richiesto.
 */
function rowsFor(rows: ThresholdRow[], sportId: string, levelCode: string): ThresholdRow[] {
  return rows.filter(
    (r) => r.sportId === sportId && (r.levelCode === null || r.levelCode === levelCode),
  );
}

function bandsFor(rows: ThresholdRow[], variableCode: string): ThresholdBand[] {
  const bands = rows.filter((r) => r.variableCode === variableCode).map(toBand);
  if (bands.length === 0) {
    throw new Error(
      `Nessuna soglia trovata per variabile "${variableCode}" — buco nei dati di configurazione, non un valore da inventare.`,
    );
  }
  return bands;
}

export function buildSurfThresholdSet(rows: ThresholdRow[], levelCode: string): SurfThresholdSet {
  const scoped = rowsFor(rows, "surf", levelCode);
  return {
    ventoOnshore: bandsFor(scoped, "vento_onshore"),
    ventoCrossshore: bandsFor(scoped, "vento_crossshore"),
    ventoOffshore: bandsFor(scoped, "vento_offshore"),
    onda: bandsFor(scoped, "onda"),
    qualitaOnda: bandsFor(scoped, "qualita_onda"),
    periodo: bandsFor(scoped, "periodo"),
  };
}

export function buildKayakThresholdSet(
  rows: ThresholdRow[],
  sportId: "kayak" | "sup",
  levelCode: string,
): KayakThresholdSet {
  const scoped = rowsFor(rows, sportId, levelCode);
  return {
    vento: bandsFor(scoped, "vento"),
    corrente: bandsFor(scoped, "corrente"),
    onda: bandsFor(scoped, "onda"),
  };
}
