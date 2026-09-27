import { describe, expect, it } from "vitest";
import { defaultDisplayName } from "./useProfile";

describe("defaultDisplayName", () => {
  it("usa il nome di Google se c'è", () => {
    expect(defaultDisplayName({ email: "mario.rossi@gmail.com", user_metadata: { full_name: "Mario Rossi" } })).toBe(
      "Mario Rossi",
    );
  });

  it("altrimenti la parte prima della @, mai l'email intera", () => {
    expect(defaultDisplayName({ email: "surfer99@example.com", user_metadata: {} })).toBe("surfer99");
  });

  it("taglia a 40 caratteri", () => {
    expect(defaultDisplayName({ email: "x@y.z", user_metadata: { name: "a".repeat(60) } })).toHaveLength(40);
  });
});
