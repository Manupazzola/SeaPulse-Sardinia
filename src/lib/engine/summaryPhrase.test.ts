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
      "Mare a specchio, vento quasi assente. Condizioni ideali.",
    );
  });

  it("verde + organizzato: include altezza/vento/direzione formattati", () => {
    expect(buildSummaryPhrase({ ...base, waveHeightM: 0.86, windSpeedKt: 7.6 })).toBe(
      "Onda 0.9m pulita, vento 8kt cross-shore. Buone condizioni.",
    );
  });

  it("verde + mosso/parz.organizzato: onda un po' mossa", () => {
    expect(buildSummaryPhrase({ ...base, seaCondition: "mosso" })).toBe(
      "Onda buona ma un po' mossa dal vento. Si surfa bene comunque.",
    );
  });

  it("giallo + organizzato/vetroso: onda piccola ma pulita", () => {
    expect(buildSummaryPhrase({ ...base, color: "giallo", seaCondition: "organizzato" })).toBe(
      "Onda piccola ma pulita. Va bene per allenarsi.",
    );
    expect(buildSummaryPhrase({ ...base, color: "giallo", seaCondition: "vetroso" })).toBe(
      "Onda piccola ma pulita. Va bene per allenarsi.",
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
    ).toBe("Onda grande ma pulita. Potente, solo esperti.");
  });

  it("rosso con veto + disordinato: solo esperti", () => {
    expect(
      buildSummaryPhrase({ ...base, color: "rosso", vetoTriggered: true, seaCondition: "disordinato" }),
    ).toBe("Onda grande e mare disordinato. Solo esperti.");
  });

  it("aggiunge l'avviso vento onshore forte solo se onshore e non verde", () => {
    const withOnshoreStrong = buildSummaryPhrase({
      ...base,
      seaCondition: "vetroso",
      windClassification: "onshore",
      windColor: "rosso",
    });
    expect(withOnshoreStrong).toBe(
      "Mare a specchio, vento quasi assente. Condizioni ideali, ma il vento onshore forte ne penalizza la qualità.",
    );

    // onshore ma vento verde: nessun avviso
    expect(
      buildSummaryPhrase({ ...base, seaCondition: "vetroso", windClassification: "onshore", windColor: "verde" }),
    ).toBe("Mare a specchio, vento quasi assente. Condizioni ideali.");

    // vento rosso ma non onshore: nessun avviso (l'addon è specifico onshore)
    expect(
      buildSummaryPhrase({ ...base, seaCondition: "vetroso", windClassification: "offshore", windColor: "rosso" }),
    ).toBe("Mare a specchio, vento quasi assente. Condizioni ideali.");
  });

  it("appende il trend in coda solo se fornito", () => {
    expect(buildSummaryPhrase({ ...base, seaCondition: "vetroso", trend: "crescita" })).toBe(
      "Mare a specchio, vento quasi assente. Condizioni ideali. In crescita nelle prossime ore.",
    );
    expect(buildSummaryPhrase({ ...base, seaCondition: "vetroso" })).not.toContain("nelle prossime ore");
  });
});
