import { describe, expect, it } from "vitest";
import { rankFavorites, toggleId, type LevelColors } from "./favorites";

const spot = (id: number, name: string) => ({ id, name });
const SPOTS = [spot(1, "Poetto"), spot(2, "Capo Mannu"), spot(3, "Scivu"), spot(4, "Buggerru"), spot(5, "Mini Capo")];

describe("toggleId", () => {
  it("aggiunge se manca e toglie se c'è, senza toccare l'insieme di partenza", () => {
    const start = new Set([1, 2]);
    expect([...toggleId(start, 3)].sort()).toEqual([1, 2, 3]);
    expect([...toggleId(start, 2)]).toEqual([1]);
    expect([...start].sort()).toEqual([1, 2]);
  });
});

describe("rankFavorites", () => {
  const colors = new Map<number, Partial<LevelColors>>([
    [1, { principiante: "rosso", praticante: "rosso" }],
    [2, { principiante: "rosso", praticante: "verde" }],
    [3, { principiante: "giallo", praticante: "verde" }],
    // 4: nessun dato
    [5, { principiante: "verde", praticante: "verde" }],
  ]);

  it("mostra solo i preferiti, anche rossi e senza dati", () => {
    const rows = rankFavorites(new Set([1, 4]), SPOTS, colors);
    expect(rows.map((r) => r.spot.name)).toEqual(["Poetto", "Buggerru"]);
    expect(rows[1].colors).toEqual({ principiante: null, praticante: null });
  });

  it("prima il semaforo migliore tra i due livelli, a parità i livelli dal prudente, poi il nome; senza dati in fondo", () => {
    const rows = rankFavorites(new Set([1, 2, 3, 4, 5]), SPOTS, colors);
    expect(rows.map((r) => r.spot.name)).toEqual(["Mini Capo", "Scivu", "Capo Mannu", "Poetto", "Buggerru"]);
  });

  it("a parità di Beginner conta il Surfer, non il nome", () => {
    const rows = rankFavorites(
      new Set([1, 4]),
      SPOTS,
      new Map<number, Partial<LevelColors>>([
        [1, { principiante: "verde", praticante: "rosso" }],
        [4, { principiante: "verde", praticante: "giallo" }],
      ]),
    );
    expect(rows.map((r) => r.spot.name)).toEqual(["Buggerru", "Poetto"]);
  });

  it("un livello senza dato resta null, l'altro conta", () => {
    const rows = rankFavorites(new Set([1, 2]), SPOTS, new Map([[1, { praticante: "giallo" }]]));
    expect(rows[0].spot.name).toBe("Poetto");
    expect(rows[0].colors).toEqual({ principiante: null, praticante: "giallo" });
  });

  it("salta i preferiti di spot non più in elenco", () => {
    expect(rankFavorites(new Set([99]), SPOTS, colors)).toEqual([]);
  });
});
