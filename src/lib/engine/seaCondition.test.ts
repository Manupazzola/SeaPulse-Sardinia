import { describe, expect, it } from "vitest";
import { seaCondition, waveSpeedKt } from "./seaCondition";

describe("waveSpeedKt", () => {
  it("applica 3,03 × periodo", () => {
    expect(waveSpeedKt(10)).toBeCloseTo(30.3, 10);
  });
});

describe("seaCondition", () => {
  it("vetroso quando il vento è sotto 3kt, indipendentemente dal rapporto", () => {
    expect(seaCondition(2, 5)).toBe("vetroso");
  });

  it("organizzato quando il rapporto è sotto 0,4", () => {
    // periodo 10s → velocità onda 30,3kt; vento 10kt → rapporto ~0,33
    expect(seaCondition(10, 10)).toBe("organizzato");
  });

  it("parzialmente organizzato tra 0,4 e 0,7", () => {
    // velocità onda 30,3kt; vento 15kt → rapporto ~0,495
    expect(seaCondition(15, 10)).toBe("parzialmente_organizzato");
  });

  it("mosso tra 0,7 e 1,0", () => {
    // velocità onda 30,3kt; vento 25kt → rapporto ~0,825
    expect(seaCondition(25, 10)).toBe("mosso");
  });

  it("disordinato oltre 1,0", () => {
    // velocità onda 30,3kt; vento 35kt → rapporto ~1,155
    expect(seaCondition(35, 10)).toBe("disordinato");
  });
});
