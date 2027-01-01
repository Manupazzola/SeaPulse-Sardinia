import { describe, expect, it } from "vitest";
import { LEGAL_CONTACT, MISSING_CONTACT, resolveLegalContact } from "./controller";

describe("resolveLegalContact", () => {
  it("restituisce il contatto pulito quando c'è", () => {
    expect(resolveLegalContact({ name: " Mario Rossi ", email: "info@esempio.it " }, "production")).toEqual({
      name: "Mario Rossi",
      email: "info@esempio.it",
    });
  });

  it("in sviluppo mostra un segnaposto evidente", () => {
    expect(resolveLegalContact({ name: "", email: "" }, "development")).toEqual({
      name: MISSING_CONTACT,
      email: MISSING_CONTACT,
    });
  });

  it("in produzione si ferma se manca un campo", () => {
    expect(() => resolveLegalContact({ name: "Mario Rossi", email: " " }, "production")).toThrow(/titolare/);
    expect(() => resolveLegalContact({ name: "", email: "info@esempio.it" }, "production")).toThrow(/titolare/);
  });
});

describe("contatto pubblico", () => {
  it("è l'indirizzo del progetto, non uno personale", () => {
    expect(LEGAL_CONTACT.email).toBe("privacy@seapulse.it");
  });
});
