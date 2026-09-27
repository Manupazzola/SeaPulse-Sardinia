import { describe, expect, it } from "vitest";
import { thunderAlertText } from "./ThunderAlertCard";

describe("thunderAlertText", () => {
  it("temporale all'ora scelta", () => {
    expect(thunderAlertText({ kind: "now", fromOffset: 0, toOffset: 0, hail: false }, 0)).toBe(
      "Temporale previsto a quest'ora",
    );
  });

  it("in arrivo, con grandine, con fascia oraria", () => {
    const text = thunderAlertText({ kind: "soon", fromOffset: 2, toOffset: 3, hail: true }, 0);
    expect(text).toMatch(/^Temporale con grandine in arrivo: \d\d:00–\d\d:00$/);
  });
});
