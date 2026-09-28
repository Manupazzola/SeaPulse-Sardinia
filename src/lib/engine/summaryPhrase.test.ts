import { describe, expect, it } from "vitest";
import { buildSummaryPhrase, type SummaryPhraseInput } from "./summaryPhrase";

const base: SummaryPhraseInput = {
  seaCondition: "organizzato",
  waveHeightM: 0.8,
  windSpeedKt: 8,
  windClassification: "cross-shore",
  windColor: "verde",
};

describe("buildSummaryPhrase", () => {
  it("descrive l'onda secondo la condizione del mare, senza giudizio", () => {
    expect(buildSummaryPhrase(base)).toBe("Onda 0.8m pulita, vento 8kt cross-shore.");
    expect(buildSummaryPhrase({ ...base, seaCondition: "vetroso" })).toBe(
      "Onda 0.8m a specchio, vento quasi assente.",
    );
    expect(buildSummaryPhrase({ ...base, seaCondition: "parzialmente_organizzato" })).toBe(
      "Onda 0.8m un po' mossa, vento 8kt cross-shore.",
    );
    expect(buildSummaryPhrase({ ...base, seaCondition: "disordinato" })).toBe(
      "Onda 0.8m disordinata, vento 8kt cross-shore.",
    );
  });

  it("arrotonda altezza e vento", () => {
    expect(buildSummaryPhrase({ ...base, waveHeightM: 0.86, windSpeedKt: 7.6 })).toBe(
      "Onda 0.9m pulita, vento 8kt cross-shore.",
    );
    expect(buildSummaryPhrase({ ...base, waveHeightM: 2 })).toBe("Onda 2m pulita, vento 8kt cross-shore.");
  });

  it("sotto 0.2 m il mare è piatto (stessa soglia della mappa onde)", () => {
    expect(buildSummaryPhrase({ ...base, waveHeightM: 0.1 })).toBe("Mare quasi piatto, vento 8kt cross-shore.");
    expect(buildSummaryPhrase({ ...base, waveHeightM: 0.1, seaCondition: "vetroso" })).toBe(
      "Mare piatto e a specchio.",
    );
  });

  it("onshore forte aggiunge la penalità, onshore debole o altro vento forte no", () => {
    expect(
      buildSummaryPhrase({ ...base, windClassification: "onshore", windColor: "giallo" }),
    ).toBe("Onda 0.8m pulita, vento 8kt onshore forte, che ne penalizza la qualità.");
    expect(
      buildSummaryPhrase({ ...base, waveHeightM: 0.1, windClassification: "onshore", windColor: "giallo" }),
    ).toBe("Mare quasi piatto, vento 8kt onshore forte.");
    expect(
      buildSummaryPhrase({ ...base, windClassification: "onshore", windColor: "verde" }),
    ).toBe("Onda 0.8m pulita, vento 8kt onshore.");
    expect(
      buildSummaryPhrase({ ...base, windClassification: "offshore", windColor: "rosso" }),
    ).toBe("Onda 0.8m pulita, vento 8kt offshore.");
  });

  it("il trend va in coda solo se noto", () => {
    expect(buildSummaryPhrase({ ...base, trend: "crescita" })).toBe(
      "Onda 0.8m pulita, vento 8kt cross-shore. In crescita nelle prossime ore.",
    );
    expect(buildSummaryPhrase(base)).not.toContain("nelle prossime ore");
  });

  it("appende cielo+pioggia solo quando i campi sono forniti e significativi", () => {
    expect(buildSummaryPhrase({ ...base, cloudCoverPct: 55, precipitationMm: 0.6 })).toBe(
      "Onda 0.8m pulita, vento 8kt cross-shore. Cielo nuvoloso, pioggia debole.",
    );
    expect(buildSummaryPhrase({ ...base, cloudCoverPct: 5, precipitationMm: 0.05 })).toBe(
      "Onda 0.8m pulita, vento 8kt cross-shore.",
    );
    expect(buildSummaryPhrase({ ...base, cloudCoverPct: 90, precipitationMm: 9 })).toBe(
      "Onda 0.8m pulita, vento 8kt cross-shore. Cielo molto nuvoloso, pioggia forte.",
    );
    expect(buildSummaryPhrase({ ...base, cloudCoverPct: 90, precipitationMm: 3 })).toBe(
      "Onda 0.8m pulita, vento 8kt cross-shore. Cielo molto nuvoloso, pioggia moderata.",
    );
    expect(buildSummaryPhrase({ ...base, cloudCoverPct: 55, precipitationMm: null })).toBe(
      "Onda 0.8m pulita, vento 8kt cross-shore. Cielo nuvoloso.",
    );
  });
});
