import { describe, expect, it } from "vitest";
import {
  computeSurfHour,
  type SurfHourlyInput,
  type SurfSpotConfig,
  type SurfThresholdSet,
} from "./computeSurfRisk";
import type { ThresholdBand, VariableWeight } from "@/types/engine";

/**
 * Casi di regressione per spot (Porto Ferro, Badesi, Platamona Torretta). Badesi
 * aggiornato il 22/12/2026 (nuovo orientamento e settore) con un caso vero del 21/12.
 *
 * ATTENZIONE: le simulazioni originali fatte con l'autore sono andate perse.
 * Questi casi sono una RICOSTRUZIONE (28/10/2026): gli input sono scenari
 * plausibili per lo spot, i colori attesi sono calcolati a mano dalle regole
 * di supabase/seed.sql (calcolo nel commento di ogni caso), NON validati
 * dall'istruttore. Servono a far fallire il test se una modifica a soglie,
 * schermatura, finestra o fondale cambia un esito oggi noto.
 *
 * Config e soglie sono copiate da supabase/seed.sql (spots, thresholds,
 * risk_weights): se il seed cambia, aggiornare anche qui.
 */

const band = (
  color: ThresholdBand["color"],
  min: number | null,
  max: number | null,
  isVeto = false,
): ThresholdBand => ({
  color,
  minValue: min,
  minInclusive: true,
  maxValue: max,
  maxInclusive: false,
  isVeto,
});

const common = {
  ventoOnshore: [band("verde", null, 10), band("giallo", 10, 15), band("rosso", 15, null)],
  ventoCrossshore: [band("giallo", null, 7), band("verde", 7, 18), band("rosso", 18, null)],
  ventoOffshore: [band("verde", null, 5), band("giallo", 5, 10), band("rosso", 10, null)],
  qualitaOnda: [band("verde", null, 0.4), band("giallo", 0.4, 0.8), band("rosso", 0.8, null)],
  periodo: [band("rosso", null, 5), band("giallo", 5, 8), band("verde", 8, null)],
};

const beginner: SurfThresholdSet = {
  ...common,
  onda: [
    band("rosso", null, 0.4),
    band("verde", 0.4, 0.8),
    band("giallo", 0.8, 1.0),
    band("rosso", 1.0, null, true),
  ],
};

const surfer: SurfThresholdSet = {
  ...common,
  onda: [
    band("rosso", null, 0.5),
    band("giallo", 0.5, 0.8),
    band("verde", 0.8, 2.0),
    band("giallo", 2.0, 2.5),
    band("rosso", 2.5, null, true),
  ],
};

const weights: VariableWeight[] = [
  { variableCode: "vento", weight: 0.35 },
  { variableCode: "onda", weight: 0.3 },
  { variableCode: "qualita_onda", weight: 0.2 },
  { variableCode: "periodo", weight: 0.15 },
];

const portoFerro: SurfSpotConfig = {
  bearingDeg: 270,
  swellWindowMinDeg: 225,
  swellWindowMaxDeg: 315,
  swellWindowWraps: false,
  bottomType: "misto (sabbia prevalente)", // ×1,1
  hasAsinaraShielding: false,
};

// 22/12/2026: orientamento 20° → 320° e settore 0–45° → 250°–40° (la spiaggia guarda a NW,
// come Li Putzi a 316°). Con il settore N-NE lo swell da NW del 21/12 veniva azzerato.
const badesi: SurfSpotConfig = {
  bearingDeg: 320,
  swellWindowMinDeg: 250,
  swellWindowMaxDeg: 40,
  swellWindowWraps: true,
  bottomType: "sabbia", // ×1,0
  hasAsinaraShielding: false,
};

const platamonaTorretta: SurfSpotConfig = {
  windSeaExposure: 0.25, // provvisorio, taratura 24/10 (windSea.ts)
  bearingDeg: 20,
  swellWindowMinDeg: 337.5,
  swellWindowMaxDeg: 0,
  swellWindowWraps: true,
  bottomType: "roccia", // ×1,4
  hasAsinaraShielding: true,
};

function run(config: SurfSpotConfig, input: SurfHourlyInput) {
  return {
    beginner: computeSurfHour(config, input, beginner, weights),
    surfer: computeSurfHour(config, input, surfer, weights),
  };
}

describe("casi reali: Porto Ferro (baia aperta, nessuna schermatura)", () => {
  it("groundswell da W con vento offshore leggero: Beginner rosso per veto, Surfer verde", () => {
    // 1,2 m ×1,1 = 1,32 m percepiti. Beginner: ≥ 1,0 m ⇒ veto. Surfer: onda verde
    // (0,8–2), vento offshore 5 kt giallo, qualità 0,1/1,2 verde, periodo 11 s verde
    // ⇒ score 0,35 ⇒ verde.
    const r = run(portoFerro, {
      windSpeedKt: 5,
      windDirectionDeg: 90,
      swellWaveHeightM: 1.2,
      swellWaveDirectionDeg: 280,
      swellWavePeriodS: 11,
      windWaveHeightM: 0.1,
    });
    expect(r.beginner.derived.swellEffectiveHeightM).toBeCloseTo(1.2, 10); // nessuna schermatura
    expect(r.beginner.derived.energyKj).toBeCloseTo(15 * 1.2 ** 2 * 11, 5);
    expect(r.beginner.risk.color).toBe("rosso");
    expect(r.beginner.risk.vetoTriggered).toBe(true);
    expect(r.beginner.risk.vetoReason).toBe("onda");
    expect(r.surfer.risk.color).toBe("verde");
    expect(r.surfer.risk.vetoTriggered).toBe(false);
  });

  it("giornata piccola e pulita: Beginner verde, Surfer verde (onda gialla ma non pesa abbastanza)", () => {
    // 0,6 m ×1,1 = 0,66. Beginner: onda verde (0,4–0,8), tutto verde. Surfer: onda
    // gialla (0,5–0,8), vento offshore 4 kt verde ⇒ score 0,3 ⇒ verde.
    const r = run(portoFerro, {
      windSpeedKt: 4,
      windDirectionDeg: 90,
      swellWaveHeightM: 0.6,
      swellWaveDirectionDeg: 270,
      swellWavePeriodS: 9,
      windWaveHeightM: 0.1,
    });
    expect(r.beginner.risk.color).toBe("verde");
    expect(r.beginner.risk.score).toBeCloseTo(0, 10);
    expect(r.surfer.risk.color).toBe("verde");
    expect(r.surfer.risk.score).toBeCloseTo(0.3, 10);
  });

  it("swell da SE, fuori finestra (225–315°): conta come 0 ⇒ rosso senza veto per entrambi", () => {
    const r = run(portoFerro, {
      windSpeedKt: 3,
      windDirectionDeg: 90,
      swellWaveHeightM: 1.5,
      swellWaveDirectionDeg: 135,
      swellWavePeriodS: 10,
      windWaveHeightM: 0.1,
    });
    expect(r.beginner.derived.swellEffectiveHeightM).toBe(0);
    expect(r.beginner.derived.energyKj).toBe(0);
    expect(r.beginner.risk.color).toBe("rosso");
    expect(r.beginner.risk.vetoTriggered).toBe(false);
    expect(r.surfer.risk.color).toBe("rosso");
    expect(r.surfer.risk.vetoTriggered).toBe(false);
  });

  it("mareggiata 2,4 m con vento onshore forte: 2,64 m percepiti ⇒ rosso per veto sia Beginner che Surfer", () => {
    // Surfer: 2,64 m ≥ 2,5 ⇒ veto (coda pericolosa) anche per il Surfer.
    const r = run(portoFerro, {
      windSpeedKt: 20,
      windDirectionDeg: 270,
      swellWaveHeightM: 2.4,
      swellWaveDirectionDeg: 290,
      swellWavePeriodS: 12,
      windWaveHeightM: 0.8,
    });
    expect(r.beginner.risk.color).toBe("rosso");
    expect(r.beginner.risk.vetoReason).toBe("onda");
    expect(r.surfer.risk.color).toBe("rosso");
    expect(r.surfer.risk.vetoReason).toBe("onda");
  });
});

describe("casi reali: Badesi (NW, sabbia, foce Coghinas)", () => {
  it("swell N-NE 0,9 m da 30°, periodo 7 s, vento offshore (da SE) 12 kt: giallo per entrambi", () => {
    // Vento da 140° con spiaggia a 320° ⇒ offshore; ≥ 10 kt ⇒ rosso (0,35×2 = 0,70). Periodo 7 s giallo (0,15).
    // Beginner: onda 0,9 giallo (+0,30) ⇒ 1,15 ⇒ giallo. Surfer: onda verde ⇒ 0,85 ⇒ giallo.
    const r = run(badesi, {
      windSpeedKt: 12,
      windDirectionDeg: 140,
      swellWaveHeightM: 0.9,
      swellWaveDirectionDeg: 30,
      swellWavePeriodS: 7,
      windWaveHeightM: 0.1,
    });
    expect(r.beginner.risk.score).toBeCloseTo(1.15, 10);
    expect(r.beginner.risk.color).toBe("giallo");
    expect(r.surfer.risk.score).toBeCloseTo(0.85, 10);
    expect(r.surfer.risk.color).toBe("giallo");
  });

  it("mare quasi piatto (0,3 m): rosso senza veto per entrambi, anche con vento e periodo buoni", () => {
    const r = run(badesi, {
      windSpeedKt: 6,
      windDirectionDeg: 140,
      swellWaveHeightM: 0.3,
      swellWaveDirectionDeg: 320,
      swellWavePeriodS: 8,
      windWaveHeightM: 0.05,
    });
    expect(r.beginner.risk.color).toBe("rosso");
    expect(r.beginner.risk.vetoTriggered).toBe(false);
    expect(r.surfer.risk.color).toBe("rosso");
    expect(r.surfer.risk.vetoTriggered).toBe(false);
  });

  it("periodo 4 s (mare di vento): rosso forzato senza veto, per entrambi", () => {
    const r = run(badesi, {
      windSpeedKt: 15,
      windDirectionDeg: 320,
      swellWaveHeightM: 0.8,
      swellWaveDirectionDeg: 320,
      swellWavePeriodS: 4,
      windWaveHeightM: 0.7,
    });
    expect(r.beginner.risk.color).toBe("rosso");
    expect(r.beginner.risk.vetoTriggered).toBe(false);
    expect(r.surfer.risk.color).toBe("rosso");
    expect(r.surfer.risk.vetoTriggered).toBe(false);
  });

  it("swell da S (180°), fuori dal settore 250°→40°: conta come 0 ⇒ rosso senza veto", () => {
    const r = run(badesi, {
      windSpeedKt: 6,
      windDirectionDeg: 140,
      swellWaveHeightM: 1.2,
      swellWaveDirectionDeg: 180,
      swellWavePeriodS: 8,
      windWaveHeightM: 0.1,
    });
    expect(r.surfer.derived.swellEffectiveHeightM).toBe(0);
    expect(r.surfer.risk.color).toBe("rosso");
    expect(r.surfer.risk.vetoTriggered).toBe(false);
  });
});

describe("caso reale: Badesi, domenica 21/12/2026 pomeriggio (bug del settore N-NE)", () => {
  // Modello per la cella di Badesi alle 15:00 UTC (16:00 italiane): swell 1,92 m da 315°,
  // 8,0 s; mare di vento 1,57 m; vento 19,7 kt da 285°. L'autore ha visto "una bella misura";
  // l'app diceva "mare piatto" (swell da 315° fuori dal vecchio settore 0–45°).
  const input = {
    windSpeedKt: 19.7,
    windDirectionDeg: 285,
    swellWaveHeightM: 1.92,
    swellWaveDirectionDeg: 315,
    swellWavePeriodS: 8,
    windWaveHeightM: 1.57,
  };

  it("lo swell da NW arriva allo spot: 1,92 m, non mare piatto", () => {
    const r = run(badesi, input);
    expect(r.surfer.derived.swellEffectiveHeightM).toBeCloseTo(1.92, 10);
    expect(r.surfer.risk.vetoReason).not.toBe("mare_piatto");
    expect(r.beginner.risk.vetoReason).not.toBe("mare_piatto");
  });

  it("Beginner rosso per veto (onda ≥ 1 m); Surfer giallo per il maestrale onshore", () => {
    // Vento da 285° con spiaggia a 320° (35°) ⇒ onshore ≥ 15 kt ⇒ rosso (0,70).
    // Surfer: onda 1,92 verde (0), qualità 1,57/1,92 = 0,82 rosso (+0,40), periodo 8 s verde ⇒ 1,10 ⇒ giallo.
    const r = run(badesi, input);
    expect(r.beginner.risk.color).toBe("rosso");
    expect(r.beginner.risk.vetoTriggered).toBe(true);
    expect(r.surfer.risk.score).toBeCloseTo(1.1, 10);
    expect(r.surfer.risk.color).toBe("giallo");
  });
});

describe("casi reali: Platamona Torretta (N-NNW, roccia, schermatura Asinara)", () => {
  it("maestrale 2,0 m da 340° con 25 kt al traverso: schermo 0,2 ⇒ 0,4 m, onda piccola ma giallo (vento rosso senza veto)", () => {
    // 340° è dentro la finestra 337,5→0 (a cavallo) e nella banda 315–345 ⇒ ×0,2.
    // 2,0×0,2 = 0,4 m effettivi; roccia ×1,4 ⇒ 0,56 m percepiti.
    // Vento da 315° con bearing 20°: scarto 65° ⇒ cross-shore, 25 kt ⇒ rosso (0,70).
    // Qualità: onde di vento 0,5/0,4 = 1,25 ⇒ rosso (0,40). Periodo 9 s verde.
    // Beginner: onda 0,56 verde ⇒ 1,10 ⇒ giallo. Surfer: onda gialla (+0,30) ⇒ 1,40 ⇒ giallo.
    // NOTA per l'autore: vento rosso 25 kt + qualità rossa NON dà rosso, solo giallo.
    const r = run(platamonaTorretta, {
      windSpeedKt: 25,
      windDirectionDeg: 315,
      swellWaveHeightM: 2.0,
      swellWaveDirectionDeg: 340,
      swellWavePeriodS: 9,
      windWaveHeightM: 0.5,
    });
    // + mare di vento 0,5×0,25 = 0,125 m sommato in energia ⇒ sqrt(0,4² + 0,125²) = 0,419 m
    // (percepiti 0,587: stesse fasce di colore di prima, quindi stessi punteggi).
    expect(r.beginner.derived.swellEffectiveHeightM).toBeCloseTo(Math.sqrt(0.4 ** 2 + 0.125 ** 2), 10);
    expect(r.beginner.risk.score).toBeCloseTo(1.1, 10);
    expect(r.beginner.risk.color).toBe("giallo");
    expect(r.surfer.risk.score).toBeCloseTo(1.4, 10);
    expect(r.surfer.risk.color).toBe("giallo");
  });

  it("swell NNW 1,8 m da 350° (schermo 0,45), vento offshore 6 kt: 1,13 m percepiti ⇒ Beginner veto, Surfer verde", () => {
    // 1,8×0,45 = 0,81 effettivi; ×1,4 = 1,134 ⇒ Beginner ≥ 1,0 ⇒ veto.
    // Surfer: onda verde, vento offshore 6 kt giallo (0,35), qualità 0,1/0,81 verde,
    // periodo 10 s verde ⇒ 0,35 ⇒ verde.
    const r = run(platamonaTorretta, {
      windSpeedKt: 6,
      windDirectionDeg: 200,
      swellWaveHeightM: 1.8,
      swellWaveDirectionDeg: 350,
      swellWavePeriodS: 10,
      windWaveHeightM: 0.1,
    });
    expect(r.beginner.derived.swellEffectiveHeightM).toBeCloseTo(0.81, 10);
    expect(r.beginner.risk.color).toBe("rosso");
    expect(r.beginner.risk.vetoReason).toBe("onda");
    expect(r.surfer.risk.color).toBe("verde");
    expect(r.surfer.risk.score).toBeCloseTo(0.35, 10);
  });

  it("swell NE da 30°, fuori dalla finestra 337,5→0: conta come 0 ⇒ rosso senza veto", () => {
    const r = run(platamonaTorretta, {
      windSpeedKt: 5,
      windDirectionDeg: 200,
      swellWaveHeightM: 1.5,
      swellWaveDirectionDeg: 30,
      swellWavePeriodS: 9,
      windWaveHeightM: 0.1,
    });
    expect(r.beginner.derived.swellEffectiveHeightM).toBe(0);
    expect(r.beginner.risk.color).toBe("rosso");
    expect(r.beginner.risk.vetoTriggered).toBe(false);
    expect(r.surfer.risk.color).toBe("rosso");
    expect(r.surfer.risk.vetoTriggered).toBe(false);
  });
});

describe("caso reale: Platamona Torretta, sabato 24/10/2026 ~12:20 (taratura mare di vento)", () => {
  // Dati: rianalisi Open-Meteo (modello, non osservazioni) alle 12 UTC; l'autore ha
  // visto ~0,5 m. Swell 0,36 m da 336° (fuori finestra), wind_wave 2,02 m, 17,3 kt
  // da 301°. L'esposizione 0,25 è tarata proprio su questo punto: il test tiene
  // fermo il risultato, NON lo convalida (una sola osservazione).
  const input: SurfHourlyInput = {
    windSpeedKt: 17.3,
    windDirectionDeg: 301,
    swellWaveHeightM: 0.36,
    swellWaveDirectionDeg: 336,
    swellWavePeriodS: 8.4,
    windWaveHeightM: 2.02,
  };

  it("l'onda mostrata è ~0,5 m (prima: 0)", () => {
    const r = run(platamonaTorretta, input);
    expect(r.beginner.derived.swellEffectiveHeightM).toBeCloseTo(0.505, 2);
  });

  it("semafori: Beginner verde, Surfer giallo (0,7 m percepiti; qualità rossa per il mare di vento)", () => {
    // Percepiti 0,505×1,4 = 0,71 m. Vento 17,3 kt al traverso verde, periodo 8,4 s verde,
    // qualità = 2,02/0,072 (solo swell) rossa (+0,40). Beginner: onda verde ⇒ 0,40 ⇒ verde.
    // Surfer: onda gialla (0,5–0,8, +0,30) ⇒ 0,70 ⇒ giallo.
    // Questo è il calcolo grezzo di computeSurfHour. Alla Torretta il Beginner è poi
    // portato SEMPRE a rosso da capRiskColor (spotLevelCap.ts): corrente forte, decisione
    // dell'autore 28/10. Il Surfer resta giallo = "mini onda possibilmente surfabile".
    const r = run(platamonaTorretta, input);
    expect(r.beginner.risk.color).toBe("verde");
    expect(r.surfer.risk.color).toBe("giallo");
    expect(r.surfer.risk.score).toBeCloseTo(0.7, 10);
  });

  it("senza esposizione tarata torna il comportamento di prima: onda 0, rosso", () => {
    const r = computeSurfHour({ ...platamonaTorretta, windSeaExposure: 0 }, input, beginner, weights);
    expect(r.derived.swellEffectiveHeightM).toBe(0);
    expect(r.risk.color).toBe("rosso");
  });

  it("vento offshore: il mare di vento non conta, resta solo lo swell (qui 0)", () => {
    const r = run(platamonaTorretta, { ...input, windDirectionDeg: 200 });
    expect(r.beginner.derived.swellEffectiveHeightM).toBe(0);
  });
});
