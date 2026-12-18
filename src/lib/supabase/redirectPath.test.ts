import { describe, expect, it } from "vitest";
import { safeNextPath } from "./redirectPath";

describe("safeNextPath", () => {
  it("accetta i percorsi interni", () => {
    expect(safeNextPath("/nuova-password")).toBe("/nuova-password");
    expect(safeNextPath("/?spot=poetto")).toBe("/?spot=poetto");
  });

  it("rifiuta tutto ciò che può portare fuori dal sito", () => {
    expect(safeNextPath(null)).toBeNull();
    expect(safeNextPath("")).toBeNull();
    expect(safeNextPath("https://esempio.com")).toBeNull();
    expect(safeNextPath("//esempio.com")).toBeNull();
    expect(safeNextPath("/\\esempio.com")).toBeNull();
    expect(safeNextPath("nuova-password")).toBeNull();
  });
});
