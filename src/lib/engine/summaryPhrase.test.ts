import { describe, expect, it } from "vitest";
import { buildSummaryPhrase, type SummaryPhraseInput } from "./summaryPhrase";

const base: SummaryPhraseInput = {
  color: "verde",
  vetoTriggered: false,
  seaCondition: "organizzato",
  waveHeightM: 0.8,
  windSpeedKt: 8,
  windClassification: "cross-shore",
  windColor: "verde",
};

describe("buildSummaryPhrase", () => {
  it("verde + vetroso: mare a specchio", () => {
    expect(buildSummaryPhrase({ ...base, seaCondition: "vetroso" })).toBe(
      "Mare a specchio, vento quasi assente.",
    );
  });

  it("verde + organizzato: include altezza/vento/direzione formattati", () => {
    expect(buildSummaryPhrase({ ...base, waveHeightM: 0.86, windSpeedKt: 7.6 })).toBe(
      "Onda 0.9m pulita, vento 8kt cross-shore.",
    );
  });

  it("verde + mosso/parz.organizzato: onda un po' mossa", () => {
    expect(buildSummaryPhrase({ ...base, seaCondition: "mosso" })).toBe(
      "Onda buona ma un po' mossa dal vento.",
    );
  });

  it("giallo + organizzato/vetroso: onda piccola ma pulita", () => {
    expect(buildSummaryPhrase({ ...base, color: "giallo", seaCondition: "organizzato" })).toBe(
      "Onda piccola ma pulita.",
    );
    expect(buildSummaryPhrase({ ...base, color: "giallo", seaCondition: "vetroso" })).toBe(
      "Onda piccola ma pulita.",
    );
  });

  it("giallo + mosso/disordinato: condizioni mediocri", () => {
    expect(buildSummaryPhrase({ ...base, color: "giallo", seaCondition: "disordinato" })).toBe(
      "Condizioni mediocri, il vento sta disturbando l'onda.",
    );
  });

  it("rosso senza veto: mare piatto", () => {
    expect(buildSummaryPhrase({ ...base, color: "rosso", vetoTriggered: false })).toBe(
      "Mare piatto, oggi non c'è abbastanza onda.",
    );
  });

  it("rosso con veto + organizzato: potente ma pulita", () => {
    expect(
      buildSummaryPhrase({ ...base, color: "rosso", vetoTriggered: true, seaCondition: "organizzato" }),
    ).toBe("Onda grande ma pulita.");
  });

  it("rosso con veto + disordinato: solo esperti", () => {
    expect(
      buildSummaryPhrase({ ...base, color: "rosso", vetoTriggered: true, seaCondition: "disordinato" }),
    ).toBe("Onda grande e mare disordinato.");
  });

  it("aggiunge l'avviso vento onshore forte solo se onshore e non verde", () => {
    const withOnshoreStrong = buildSummaryPhrase({
      ...base,
      seaCondition: "vetroso",
      windClassification: "onshore",
      windColor: "rosso",
    });
    expect(withOnshoreStrong).toBe(
      "Mare a specchio, vento quasi assente, ma il vento onshore forte ne penalizza la qualità.",
    );

    // onshore ma vento verde: nessun avviso
    expect(
      buildSummaryPhrase({ ...base, seaCondition: "vetroso", windClassification: "onshore", windColor: "verde" }),
    ).toBe("Mare a specchio, vento quasi assente.");

    // vento rosso ma non onshore: nessun avviso (l'addon è specifico onshore)
    expect(
      buildSummaryPhrase({ ...base, seaCondition: "vetroso", windClassification: "offshore", windColor: "rosso" }),
    ).toBe("Mare a specchio, vento quasi assente.");
  });

  it("appende il trend in coda solo se fornito", () => {
    expect(buildSummaryPhrase({ ...base, seaCondition: "vetroso", trend: "crescita" })).toBe(
      "Mare a specchio, vento quasi assente. In crescita nelle prossime ore.",
    );
    expect(buildSummaryPhrase({ ...base, seaCondition: "vetroso" })).not.toContain("nelle prossime ore");
  });

  it("appende cielo+pioggia solo quando i campi sono forniti (omessi = gate chiuso o dato mancante)", () => {
    expect(buildSummaryPhrase({ ...base, seaCondition: "vetroso" })).toBe(
      "Mare a specchio, vento quasi assente.",
    );
    expect(
      buildSummaryPhrase({
        ...base,
        seaCondition: "vetroso",
        cloudCoverPct: 55,
        precipitationProbabilityPct: 25,
      }),
    ).toBe("Mare a specchio, vento quasi assente. Cielo nuvoloso, pioggia poco probabile.");
  });

  it("sereno/pioggia trascurabile non aggiungono nessuna frase (non è rumore da dire sempre)", () => {
    expect(
      buildSummaryPhrase({
        ...base,
        seaCondition: "vetroso",
        cloudCoverPct: 5,
        precipitationProbabilityPct: 5,
      }),
    ).toBe("Mare a specchio, vento quasi assente.");
  });

  it("cielo molto nuvoloso e pioggia probabile usano le soglie più alte", () => {
    expect(
      buildSummaryPhrase({
        ...base,
        seaCondition: "vetroso",
        cloudCoverPct: 90,
        precipitationProbabilityPct: 80,
      }),
    ).toBe("Mare a specchio, vento quasi assente. Cielo molto nuvoloso, pioggia probabile.");
  });

  it("mostra solo la parte disponibile se uno dei due campi è null", () => {
    expect(
      buildSummaryPhrase({
        ...base,
        seaCondition: "vetroso",
        cloudCoverPct: 55,
        precipitationProbabilityPct: null,
      }),
    ).toBe("Mare a specchio, vento quasi assente. Cielo nuvoloso.");
  });
});
