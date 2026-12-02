import { describe, expect, it } from "vitest";
import { spotFromSearch, spotLinkPath } from "./spotLink";

const spots = [
  { slug: "la-cinta", name: "La Cinta" },
  { slug: "s-ena-e-sa-chitta", name: "S'Ena 'e Sa Chitta" },
];

describe("link diretto a uno spot", () => {
  it("andata e ritorno: dal link si ritrova lo stesso spot", () => {
    for (const spot of spots) {
      expect(spotFromSearch(spotLinkPath(spot.slug).slice(1), spots)).toBe(spot);
    }
  });

  it("senza parametro o con uno spot che non c'è: niente", () => {
    expect(spotFromSearch("", spots)).toBeNull();
    expect(spotFromSearch("?spot=", spots)).toBeNull();
    expect(spotFromSearch("?spot=inventato", spots)).toBeNull();
    expect(spotFromSearch("?altro=la-cinta", spots)).toBeNull();
  });
});
