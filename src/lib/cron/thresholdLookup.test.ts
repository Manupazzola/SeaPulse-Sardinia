import { describe, expect, it } from "vitest";
import { buildKayakThresholdSet, buildSurfThresholdSet, type ThresholdRow } from "./thresholdLookup";

const row = (
  sportId: string,
  levelCode: string | null,
  variableCode: string,
  color: ThresholdRow["color"],
  minValue: number | null,
  maxValue: number | null,
  isVeto = false,
): ThresholdRow => ({
  sportId,
  levelCode,
  variableCode,
  color,
  minValue,
  minInclusive: true,
  maxValue,
  maxInclusive: false,
  isVeto,
});

describe("buildSurfThresholdSet", () => {
  const rows: ThresholdRow[] = [
    row("surf", null, "vento_onshore", "verde", null, 10),
    row("surf", null, "vento_onshore", "rosso", 10, null),
    row("surf", null, "vento_crossshore", "verde", null, 18),
    row("surf", null, "vento_offshore", "verde", null, 5),
    row("surf", "principiante", "onda", "verde", 0.4, 0.8),
    row("surf", "praticante", "onda", "verde", 0.8, 2.0),
    row("surf", null, "qualita_onda", "verde", null, 0.4),
    row("surf", null, "periodo", "verde", 8, null),
    row("kayak", "principiante", "vento", "verde", null, 5), // sport diverso, deve restare escluso
  ];

  it("include le righe senza livello e quelle del livello richiesto, esclude gli altri livelli", () => {
    const set = buildSurfThresholdSet(rows, "principiante");
    expect(set.onda).toEqual([
      { color: "verde", minValue: 0.4, minInclusive: true, maxValue: 0.8, maxInclusive: false, isVeto: false },
    ]);
    expect(set.ventoOnshore).toHaveLength(2);
  });

  it("livelli diversi prendono bande onda diverse", () => {
    const principiante = buildSurfThresholdSet(rows, "principiante");
    const praticante = buildSurfThresholdSet(rows, "praticante");
    expect(principiante.onda[0].maxValue).toBe(0.8);
    expect(praticante.onda[0].maxValue).toBe(2.0);
  });

  it("lancia un errore se manca una variabile richiesta (buco di configurazione)", () => {
    const incomplete = rows.filter((r) => r.variableCode !== "periodo");
    expect(() => buildSurfThresholdSet(incomplete, "principiante")).toThrow(/periodo/);
  });
});

describe("buildKayakThresholdSet", () => {
  const rows: ThresholdRow[] = [
    row("kayak", "principiante", "vento", "verde", null, 5),
    row("kayak", "principiante", "corrente", "verde", null, 0.5),
    row("kayak", "principiante", "onda", "verde", null, 0.3),
    row("sup", "principiante", "vento", "giallo", 0, 5), // sport diverso, deve restare escluso
  ];

  it("filtra per sport e livello", () => {
    const set = buildKayakThresholdSet(rows, "kayak", "principiante");
    expect(set.vento).toEqual([
      { color: "verde", minValue: null, minInclusive: true, maxValue: 5, maxInclusive: false, isVeto: false },
    ]);
  });

  it("non mischia kayak e sup", () => {
    const set = buildKayakThresholdSet(rows, "kayak", "principiante");
    expect(set.vento.every((b) => b.color !== "giallo")).toBe(true);
  });
});
