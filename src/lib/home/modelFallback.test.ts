import { describe, expect, it } from "vitest";
import { missingModels, modelFallbackNotice } from "./modelFallback";

describe("missingModels", () => {
  it("conta un modello caduto solo nelle ore che avrebbe coperto", () => {
    expect(missingModels(["iconeu"], 10)).toEqual({ names: ["ICON-EU"], left: 2 });
    expect(missingModels(["iconeu"], 100)).toEqual({ names: ["ICON-EU"], left: 1 });
    expect(missingModels(["iconeu"], 150)).toEqual({ names: [], left: 1 });
    expect(missingModels(["ecmwf"], 150)).toEqual({ names: ["ECMWF"], left: 0 });
  });
  it("niente di caduto o stato non noto: nessun modello mancante", () => {
    expect(missingModels([], 10).names).toEqual([]);
    expect(missingModels(undefined, 10).names).toEqual([]);
  });
});

describe("modelFallbackNotice", () => {
  it("nessun avviso se tutte le fonti sono regolari o l'informazione manca", () => {
    expect(modelFallbackNotice([])).toBeNull();
    expect(modelFallbackNotice(undefined)).toBeNull();
  });

  it("ICON-2I caduta: dice che il ripiego è meno dettagliato", () => {
    const t = modelFallbackNotice(["icon2i"])!;
    expect(t).toContain("ICON-2I non è disponibile");
    expect(t).toContain("meno dettagliati");
  });

  it("ECMWF caduta da sola: dice che oltre le 120 ore mancano i dati", () => {
    const t = modelFallbackNotice(["ecmwf"])!;
    expect(t).toContain("oltre le 120 ore vento e meteo mancano (—)");
  });

  it("più fonti cadute: le elenca tutte", () => {
    const t = modelFallbackNotice(["icon2i", "iconeu"])!;
    expect(t).toContain("ICON-2I e ICON-EU non sono disponibili");
  });

  it("tutte cadute: mai un ripiego inventato", () => {
    expect(modelFallbackNotice(["icon2i", "iconeu", "ecmwf"])).toContain("mancano (—)");
  });
});
