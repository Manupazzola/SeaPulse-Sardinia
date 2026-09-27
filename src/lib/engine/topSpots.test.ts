import { describe, expect, it } from "vitest";
import { rankTopSpots, rankTopSpotsCombined, type SpotHourRisk } from "./topSpots";

const hours = (spotId: number, colors: SpotHourRisk["color"][], score = 0.5): SpotHourRisk[] =>
  colors.map((color, offset) => ({ spotId, offset, color, score }));

describe("rankTopSpots", () => {
  it("mai un rosso, anche se non resta altro", () => {
    expect(rankTopSpots([...hours(1, ["rosso", "verde"]), ...hours(2, ["rosso"])])).toEqual([]);
  });

  it("prima i verdi, poi i gialli", () => {
    const top = rankTopSpots([...hours(1, ["giallo", "giallo"]), ...hours(2, ["verde"])]);
    expect(top.map((t) => [t.spotId, t.color])).toEqual([
      [2, "verde"],
      [1, "giallo"],
    ]);
  });

  it("a parità di colore vince chi resta buono più a lungo, poi il punteggio", () => {
    const top = rankTopSpots([
      ...hours(1, ["verde", "giallo"], 0.1),
      ...hours(2, ["verde", "verde", "verde"], 0.4),
      ...hours(3, ["verde", "verde", "verde"], 0.3),
    ]);
    expect(top.map((t) => [t.spotId, t.goodHours])).toEqual([
      [3, 3],
      [2, 3],
      [1, 1],
    ]);
  });

  it("un giallo resta 'buono' finché non diventa rosso; un buco nei dati interrompe", () => {
    const [giallo] = rankTopSpots(hours(1, ["giallo", "verde", "giallo", "rosso"]));
    expect(giallo.goodHours).toBe(3);
    const [bucato] = rankTopSpots([
      { spotId: 2, offset: 0, color: "verde", score: 0 },
      { spotId: 2, offset: 2, color: "verde", score: 0 },
    ]);
    expect(bucato.goodHours).toBe(1);
  });

  it("al massimo 3", () => {
    const rows = [1, 2, 3, 4, 5].flatMap((id) => hours(id, ["verde"]));
    expect(rankTopSpots(rows)).toHaveLength(3);
  });
});

describe("rankTopSpotsCombined", () => {
  it("una classifica sola col livello migliore di ogni spot; segna gli spot solo da esperti", () => {
    const cautious = [...hours(1, ["giallo"]), ...hours(2, ["rosso"])];
    const expert = [...hours(1, ["verde"]), ...hours(2, ["verde", "verde"])];
    const top = rankTopSpotsCombined(cautious, expert);
    expect(top.map((t) => [t.spotId, t.color, t.expertsOnly])).toEqual([
      [2, "verde", true],
      [1, "verde", false],
    ]);
  });

  it("nessun buono per nessun livello → lista vuota", () => {
    expect(rankTopSpotsCombined(hours(1, ["rosso"]), hours(1, ["rosso"]))).toEqual([]);
  });
});

