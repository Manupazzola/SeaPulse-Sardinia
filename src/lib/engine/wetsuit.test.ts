import { describe, expect, it } from "vitest";
import { displayedWaterTemp, wetsuitRecommendation } from "./wetsuit";

describe("wetsuitRecommendation", () => {
  it("segue le fasce dell'autore sui gradi interi", () => {
    expect(wetsuitRecommendation(27)).toBe("lycra");
    expect(wetsuitRecommendation(26)).toBe("lycra");
    expect(wetsuitRecommendation(25)).toBe("shorty_1_5mm");
    expect(wetsuitRecommendation(23)).toBe("shorty_1_5mm");
    expect(wetsuitRecommendation(22)).toBe("wetsuit_3_2mm");
    expect(wetsuitRecommendation(20)).toBe("wetsuit_3_2mm");
    expect(wetsuitRecommendation(19)).toBe("wetsuit_4_3mm");
    expect(wetsuitRecommendation(15)).toBe("wetsuit_4_3mm");
    expect(wetsuitRecommendation(14)).toBe("wetsuit_5_4mm_booties");
    expect(wetsuitRecommendation(12.5)).toBe("wetsuit_5_4mm_booties");
  });

  it("ai confini dei decimali decide il valore mostrato, non quello grezzo", () => {
    expect(wetsuitRecommendation(25.4)).toBe("shorty_1_5mm"); // si legge 25
    expect(wetsuitRecommendation(25.5)).toBe("lycra"); // si legge 26
    expect(wetsuitRecommendation(22.6)).toBe("shorty_1_5mm"); // si legge 23
    expect(wetsuitRecommendation(19.5)).toBe("wetsuit_3_2mm"); // si legge 20
    expect(wetsuitRecommendation(14.5)).toBe("wetsuit_4_3mm"); // si legge 15
    expect(wetsuitRecommendation(14.4)).toBe("wetsuit_5_4mm_booties"); // si legge 14
  });

  it("dato mancante o non plausibile ⇒ nessun consiglio", () => {
    for (const bad of [null, undefined, NaN, Infinity, 0, 4.9, 35.1, 40, -2]) {
      expect(wetsuitRecommendation(bad)).toBeNull();
      expect(displayedWaterTemp(bad)).toBeNull();
    }
    expect(wetsuitRecommendation(5)).toBe("wetsuit_5_4mm_booties");
    expect(wetsuitRecommendation(35)).toBe("lycra");
  });
});
