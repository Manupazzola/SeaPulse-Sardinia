import { describe, expect, it } from "vitest";
import { isEmailDerivedName, numberedDisplayName } from "./displayName";

describe("isEmailDerivedName", () => {
  it("vero solo se il nome è identico alla parte prima della @", () => {
    expect(isEmailDerivedName("mario.rossi", "mario.rossi@example.com")).toBe(true);
    expect(isEmailDerivedName("Mario Rossi", "mario.rossi@example.com")).toBe(false);
    // cambiato a mano, anche se somiglia: lo tiene (decisione dell'autore, 19/12/2026)
    expect(isEmailDerivedName("Mario.Rossi", "mario.rossi@example.com")).toBe(false);
    expect(isEmailDerivedName("mario.rossi ", "mario.rossi@example.com")).toBe(false);
  });

  it("falso senza email", () => {
    expect(isEmailDerivedName("mario", null)).toBe(false);
    expect(isEmailDerivedName("mario", undefined)).toBe(false);
    expect(isEmailDerivedName("mario", "mario")).toBe(false);
    expect(isEmailDerivedName("", "@example.com")).toBe(false);
  });
});

describe("numberedDisplayName", () => {
  it("Surfista e 4 cifre, stabile per lo stesso id", () => {
    const id = "6f1c2a3b-0000-4000-8000-00000000abcd";
    expect(numberedDisplayName(id)).toMatch(/^Surfista \d{4}$/);
    expect(numberedDisplayName(id)).toBe(numberedDisplayName(id));
  });
});
