import { describe, expect, it } from "vitest";
import { feelingLabel, REVIEW_WAVE_BANDS, seaQualityLabel, waveBandLabel, windBandLabel } from "./reviewScales";

describe("etichette delle scelte rapide (dal catalogo)", () => {
  it("restano quelle di prima", () => {
    expect(REVIEW_WAVE_BANDS.map((b) => b.label)).toEqual([
      "Piatto",
      "Fino a 0,5 m",
      "0,5–1 m",
      "1–1,5 m",
      "1,5–2 m",
      "Oltre 2 m",
    ]);
    expect(windBandLabel("0-5")).toBe("0–5 nodi");
    expect(windBandLabel("25+")).toBe("25+ nodi");
    expect(seaQualityLabel("vetroso")).toBe("Vetroso");
    expect(feelingLabel("troppo")).toBe("Troppo");
    expect(waveBandLabel("sconosciuto")).toBeNull();
  });
});
