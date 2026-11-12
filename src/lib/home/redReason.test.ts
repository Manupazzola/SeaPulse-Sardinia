import { describe, expect, it } from "vitest";
import { redWindReason } from "./redReason";

const base = {
  color: "rosso",
  nothingToSurf: null,
  capReason: null,
  windColor: "rosso",
  windClassification: "onshore",
} as const;

describe("perché il rosso: etichetta del vento", () => {
  it("vento rosso da mare", () => {
    expect(redWindReason(base)).toBe("risk.reason.windOnshore");
  });

  it("vento rosso da terra", () => {
    expect(redWindReason({ ...base, windClassification: "offshore" })).toBe("risk.reason.windOffshore");
  });

  it("vento rosso laterale", () => {
    expect(redWindReason({ ...base, windClassification: "cross-shore" })).toBe("risk.reason.windCrossShore");
  });

  it("mai su un semaforo che non è rosso", () => {
    expect(redWindReason({ ...base, color: "giallo" })).toBeNull();
    expect(redWindReason({ ...base, color: "verde" })).toBeNull();
  });

  it("mai se il vento non è rosso o non si conosce", () => {
    expect(redWindReason({ ...base, windColor: "giallo" })).toBeNull();
    expect(redWindReason({ ...base, windColor: null })).toBeNull();
    expect(redWindReason({ ...base, windClassification: null })).toBeNull();
  });

  it("mare piatto o periodo corto: la causa è un'altra", () => {
    expect(redWindReason({ ...base, nothingToSurf: "mare_piatto" })).toBeNull();
    expect(redWindReason({ ...base, nothingToSurf: "periodo_corto" })).toBeNull();
  });

  it("col tetto per spot resta solo la sua etichetta", () => {
    expect(redWindReason({ ...base, capReason: "risk.cap.correnteForte" })).toBeNull();
  });
});
