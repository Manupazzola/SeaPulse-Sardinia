import { describe, expect, it } from "vitest";
import { defaultDisplayName } from "./useProfile";

const ID = "3f1c2a9e-8b7d-4c21-9e55-0a1b2c3d4e5f";

describe("defaultDisplayName", () => {
  it("usa il nome di Google se c'è", () => {
    expect(defaultDisplayName({ id: ID, user_metadata: { full_name: "Mario Rossi" } })).toBe("Mario Rossi");
  });

  it("altrimenti Surfista con un numero fisso per l'utente, niente dall'email", () => {
    const name = defaultDisplayName({ id: ID, user_metadata: {} });
    expect(name).toMatch(/^Surfista \d{4}$/);
    expect(defaultDisplayName({ id: ID, user_metadata: {} })).toBe(name);
    // ultime 6 cifre esadecimali 0x3d4e5f = 4017759 → 7759
    expect(name).toBe("Surfista 7759");
  });

  it("ignora un nome vuoto", () => {
    expect(defaultDisplayName({ id: ID, user_metadata: { full_name: "   " } })).toMatch(/^Surfista \d{4}$/);
  });

  it("taglia a 40 caratteri", () => {
    expect(defaultDisplayName({ id: ID, user_metadata: { name: "a".repeat(60) } })).toHaveLength(40);
  });
});
