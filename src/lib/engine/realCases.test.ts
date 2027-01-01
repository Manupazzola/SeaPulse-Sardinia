import { describe, expect, it } from "vitest";
import {
  computeSurfHour,
  type SurfHourlyInput,
  type SurfSpotConfig,
  type SurfThresholdSet,
} from "./computeSurfRisk";
import { DEFAULT_WIND_SEA_EXPOSURE } from "./windSea";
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
  windSeaExposure: DEFAULT_WIND_SEA_EXPOSURE, // quota di partenza per tutti dal 22/12/2026
};

// 22/12/2026: orientamento 20° → 320° e settore 0–45° → 250°–40° (la spiaggia guarda a NW, 31/12: punto a Li Junchi, 307°.
// come Li Putzi a 316°). Con il settore N-NE lo swell da NW del 21/12 veniva azzerato.
const badesi: SurfSpotConfig = {
  bearingDeg: 307,
  swellWindowMinDeg: 250,
  swellWindowMaxDeg: 40,
  swellWindowWraps: true,
  bottomType: "sabbia", // ×1,0
  hasAsinaraShielding: false,
  windSeaExposure: DEFAULT_WIND_SEA_EXPOSURE, // quota di partenza per tutti dal 22/12/2026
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

  it("lo swell da NW arriva allo spot: 1,96 m (swell 1,92 + 25% del mare di vento), non mare piatto", () => {
    const r = run(badesi, input);
    expect(r.surfer.derived.swellEffectiveHeightM).toBeCloseTo(Math.hypot(1.92, 0.25 * 1.57), 10);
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

// 22/12/2026: orientamenti e settori dati dall'autore per gli altri spot del nord senza
// copertura per direzione (prima guardavano a 20° o 222° e accettavano solo il NW stretto).
const luBagnu: SurfSpotConfig = {
  bearingDeg: 318,
  swellWindowMinDeg: 250,
  swellWindowMaxDeg: 40,
  swellWindowWraps: true,
  bottomType: "sabbia/roccia", // ×1,2
  hasAsinaraShielding: false,
  windSeaExposure: DEFAULT_WIND_SEA_EXPOSURE, // quota di partenza per tutti dal 22/12/2026
};
const laCiaccia: SurfSpotConfig = {
  bearingDeg: 342,
  swellWindowMinDeg: 260,
  swellWindowMaxDeg: 50,
  swellWindowWraps: true,
  bottomType: "sabbia/roccia", // ×1,2
  hasAsinaraShielding: false,
  windSeaExposure: DEFAULT_WIND_SEA_EXPOSURE, // quota di partenza per tutti dal 22/12/2026
};
const laMarinedda: SurfSpotConfig = {
  bearingDeg: 320,
  swellWindowMinDeg: 240,
  swellWindowMaxDeg: 30,
  swellWindowWraps: true,
  bottomType: "sabbia/roccia", // ×1,2
  hasAsinaraShielding: false,
  windSeaExposure: DEFAULT_WIND_SEA_EXPOSURE, // quota di partenza per tutti dal 22/12/2026
};
const scogliolungo: SurfSpotConfig = {
  bearingDeg: 38,
  swellWindowMinDeg: 320,
  swellWindowMaxDeg: 90,
  swellWindowWraps: true,
  bottomType: "roccia", // ×1,4
  hasAsinaraShielding: true, // tabella a gradini: 320–345° ×0,2, 345–360° ×0,45
  windSeaExposure: DEFAULT_WIND_SEA_EXPOSURE, // quota di partenza per tutti dal 22/12/2026
};

describe("casi reali del nord, domenica 21/12/2026 alle 19 UTC (swell da NW)", () => {
  it("Lu Bagnu: swell 1,4 m da 313° entra; maestrale onshore 16 kt ⇒ Surfer giallo, Beginner veto", () => {
    // Vento da 291° con spiaggia a 318° (27°) ⇒ onshore ≥ 15 kt ⇒ rosso (0,70). Onda 1,4 × 1,2 = 1,68 verde;
    // qualità 1,9/1,4 rosso (+0,40); periodo 9,8 s verde ⇒ 1,10 ⇒ giallo.
    const r = run(luBagnu, {
      windSpeedKt: 16.4,
      windDirectionDeg: 291,
      swellWaveHeightM: 1.4,
      swellWaveDirectionDeg: 313,
      swellWavePeriodS: 9.8,
      windWaveHeightM: 1.9,
    });
    expect(r.surfer.derived.swellEffectiveHeightM).toBeCloseTo(Math.hypot(1.4, 0.25 * 1.9), 10); // 1,48 m
    expect(r.surfer.risk.score).toBeCloseTo(1.1, 10);
    expect(r.surfer.risk.color).toBe("giallo");
    expect(r.beginner.risk.color).toBe("rosso");
    expect(r.beginner.risk.vetoTriggered).toBe(true);
  });

  it("La Ciaccia: swell 2,07 m da 317° entra; col 25% del mare di vento l'onda percepita supera 2,5 m ⇒ veto anche per il Surfer", () => {
    // Vento da 295° al traverso (47°): il mare di vento conta. sqrt(2,07² + (0,25 × 1,55)²) = 2,11 × 1,2 = 2,53 ≥ 2,5.
    // Senza la quota sarebbe stato giallo (2,48 percepita, punteggio 0,50).
    const r = run(laCiaccia, {
      windSpeedKt: 14.3,
      windDirectionDeg: 295,
      swellWaveHeightM: 2.07,
      swellWaveDirectionDeg: 317,
      swellWavePeriodS: 8.1,
      windWaveHeightM: 1.55,
    });
    expect(r.surfer.derived.swellEffectiveHeightM).toBeCloseTo(Math.hypot(2.07, 0.25 * 1.55), 10);
    expect(r.surfer.risk.vetoReason).toBe("onda");
    expect(r.surfer.risk.vetoReason).not.toBe("mare_piatto");
    expect(r.beginner.risk.vetoTriggered).toBe(true);
  });

  it("La Marinedda: swell 2,21 m da 313° entra (prima: dentro, ma con spiaggia a SW il maestrale risultava al traverso)", () => {
    // Onda 2,21 × 1,2 = 2,65 ≥ 2,5 ⇒ veto anche per il Surfer; vento da 290° con spiaggia a 320° ⇒ onshore.
    const r = run(laMarinedda, {
      windSpeedKt: 17.3,
      windDirectionDeg: 290,
      swellWaveHeightM: 2.21,
      swellWaveDirectionDeg: 313,
      swellWavePeriodS: 8.5,
      windWaveHeightM: 1.72,
    });
    expect(r.surfer.derived.swellEffectiveHeightM).toBeCloseTo(Math.hypot(2.21, 0.25 * 1.72), 10); // 2,25 m
    expect(r.surfer.risk.vetoReason).toBe("onda");
    expect(r.beginner.risk.vetoReason).toBe("onda");
  });

  it("Scogliolungo: swell 0,88 m da 359° ⇒ ×0,45 (Asinara) = 0,40 m, +25% del mare di vento = 0,49 m; Surfer giallo", () => {
    // Vento da 290° con spiaggia a 38° (108°) ⇒ traverso 8,5 kt verde. Onda 0,49 × 1,4 = 0,68 giallo (+0,30);
    // qualità 1,13/0,40 rosso (+0,40); periodo 5,8 s giallo (+0,15) ⇒ 0,85 ⇒ giallo.
    const r = run(scogliolungo, {
      windSpeedKt: 8.5,
      windDirectionDeg: 290,
      swellWaveHeightM: 0.88,
      swellWaveDirectionDeg: 359,
      swellWavePeriodS: 5.8,
      windWaveHeightM: 1.13,
    });
    expect(r.surfer.derived.swellEffectiveHeightM).toBeCloseTo(Math.hypot(0.396, 0.25 * 1.13), 10);
    expect(r.surfer.risk.score).toBeCloseTo(0.85, 10);
    expect(r.surfer.risk.color).toBe("giallo");
  });
});

describe("Scogliolungo: quanto lascia passare l'Asinara nella parte NW del nuovo settore (320–345° ×0,2)", () => {
  it("swell 2 m da 320° entra nel settore ma arriva 0,4 m (percepita 0,56): non piatto per il Surfer", () => {
    const r = run(scogliolungo, {
      windSpeedKt: 5,
      windDirectionDeg: 180,
      swellWaveHeightM: 2,
      swellWaveDirectionDeg: 320,
      swellWavePeriodS: 9,
      windWaveHeightM: 0.1,
    });
    expect(r.surfer.derived.swellEffectiveHeightM).toBeCloseTo(0.4, 10);
    expect(r.surfer.risk.vetoReason).not.toBe("mare_piatto");
  });

  it("swell 1,5 m da 330° arriva 0,3 m (percepita 0,42): piatto per il Surfer", () => {
    const r = run(scogliolungo, {
      windSpeedKt: 5,
      windDirectionDeg: 180,
      swellWaveHeightM: 1.5,
      swellWaveDirectionDeg: 330,
      swellWavePeriodS: 9,
      windWaveHeightM: 0.1,
    });
    expect(r.surfer.derived.swellEffectiveHeightM).toBeCloseTo(0.3, 10);
    expect(r.surfer.risk.vetoReason).toBe("mare_piatto");
  });
});

describe("il verde richiede swell vero: col solo mare di vento al massimo giallo (regola del 22/12/2026)", () => {
  // Ore vere del 21/12/2026 trovate nella simulazione della quota 0,25: il Beginner diventava verde
  // con lo swell allo spot sotto la soglia minima (rosso "piatto" senza mare di vento).
  it("Turri, 21/12 alle 22 UTC: swell 1,6 m da 308° fuori settore, mare di vento 1,68 m, 16,7 kt al traverso ⇒ Beginner giallo", () => {
    const turri: SurfSpotConfig = {
      bearingDeg: 136,
      swellWindowMinDeg: 125,
      swellWindowMaxDeg: 215,
      swellWindowWraps: false,
      bottomType: "sabbia/roccia",
      hasAsinaraShielding: false,
      swellCoverage: [
        0.05, 0.05, 0.05, 0.05, 0.05, 0.04, 0.04, 0.04, 0.04, 0.04, 0.05, 0.06, 0.08, 0.1, 0.12, 0.15, 0.18, 0.22,
        0.26, 0.32, 0.38, 0.45, 0.53, 0.61, 0.7, 0.77, 0.84, 0.88, 0.92, 0.93, 0.94, 0.94, 0.93, 0.93, 0.93, 0.93,
        0.94, 0.95, 0.95, 0.96, 0.97, 0.97, 0.97, 0.97, 0.96, 0.94, 0.92, 0.88, 0.84, 0.78, 0.71, 0.63, 0.54, 0.46,
        0.37, 0.3, 0.23, 0.18, 0.15, 0.12, 0.11, 0.1, 0.09, 0.08, 0.08, 0.07, 0.07, 0.07, 0.06, 0.06, 0.06, 0.06,
      ],
      windSeaExposure: DEFAULT_WIND_SEA_EXPOSURE,
    };
    const input = {
      windSpeedKt: 16.7,
      windDirectionDeg: 255,
      swellWaveHeightM: 1.6,
      swellWaveDirectionDeg: 308,
      swellWavePeriodS: 9.8,
      windWaveHeightM: 1.68,
    };
    const r = run(turri, input);
    expect(r.beginner.derived.swellEffectiveHeightM).toBeCloseTo(0.25 * 1.68, 10); // solo mare di vento
    expect(r.beginner.risk.color).toBe("giallo");
    // senza la regola la media pesata dava verde
    expect(computeSurfHour(turri, { ...input, windWaveHeightM: 0 }, beginner, weights).risk.vetoReason).toBe("mare_piatto");
  });

  it("Rena Bianca, 21/12 alle 5 UTC: swell 0,52 m da 281° (×0,62 = 0,32 m), mare di vento 2,54 m, 14,2 kt al traverso ⇒ Beginner giallo", () => {
    const renaBianca: SurfSpotConfig = {
      bearingDeg: 0,
      swellWindowMinDeg: 280,
      swellWindowMaxDeg: 320,
      swellWindowWraps: false,
      bottomType: "sabbia",
      hasAsinaraShielding: false,
      swellCoverage: [
        0.19, 0.23, 0.3, 0.37, 0.46, 0.55, 0.64, 0.71, 0.76, 0.79, 0.8, 0.78, 0.73, 0.67, 0.59, 0.52, 0.44, 0.37,
        0.31, 0.26, 0.21, 0.18, 0.14, 0.11, 0.09, 0.07, 0.06, 0.05, 0.05, 0.04, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05,
        0.06, 0.06, 0.06, 0.07, 0.07, 0.07, 0.08, 0.09, 0.1, 0.11, 0.14, 0.17, 0.21, 0.26, 0.32, 0.38, 0.45, 0.52,
        0.58, 0.64, 0.7, 0.74, 0.76, 0.77, 0.76, 0.73, 0.67, 0.61, 0.53, 0.45, 0.37, 0.3, 0.25, 0.2, 0.17, 0.17,
      ],
      windSeaExposure: DEFAULT_WIND_SEA_EXPOSURE,
    };
    const r = run(renaBianca, {
      windSpeedKt: 14.2,
      windDirectionDeg: 270,
      swellWaveHeightM: 0.52,
      swellWaveDirectionDeg: 281,
      swellWavePeriodS: 10.4,
      windWaveHeightM: 2.54,
    });
    expect(r.beginner.derived.swellEffectiveHeightM).toBeGreaterThan(0.4); // col mare di vento supera la soglia...
    expect(r.beginner.risk.color).toBe("giallo"); // ...ma senza swell vero non è verde
  });

  it("con swell vero sopra soglia il verde resta possibile anche se c'è mare di vento", () => {
    const r = run(badesi, {
      windSpeedKt: 8,
      windDirectionDeg: 230, // traverso (90°): il mare di vento conta
      swellWaveHeightM: 0.6,
      swellWaveDirectionDeg: 320,
      swellWavePeriodS: 9,
      windWaveHeightM: 0.2,
    });
    expect(r.beginner.risk.color).toBe("verde");
  });
});

// 01/01/2027: settore 0–45° → 300°–45° e niente tabella dell'Asinara, perché la cella del mare è già dentro il golfo.
// Dal modello ~0,9 m; l'autore ha visto ~0,5 m da lontano: quota da tarare col diario, ma non era "mare piatto".
describe("caso reale: Platamona Beachbreak, 01/01/2027 06 UTC (swell 0,86 m da 336°, 8,6 s nella cella del golfo)", () => {
  const before: SurfSpotConfig = {
    bearingDeg: 20,
    swellWindowMinDeg: 0,
    swellWindowMaxDeg: 45,
    swellWindowWraps: false,
    bottomType: "sabbia", // ×1,0
    hasAsinaraShielding: true,
    windSeaExposure: DEFAULT_WIND_SEA_EXPOSURE,
  };
  const now: SurfSpotConfig = { ...before, swellWindowMinDeg: 300, swellWindowWraps: true, hasAsinaraShielding: false };
  // Mare di vento a zero: qui si controlla solo lo swell.
  const input: SurfHourlyInput = {
    windSpeedKt: 4,
    windDirectionDeg: 200,
    swellWaveHeightM: 0.86,
    swellWaveDirectionDeg: 336,
    swellWavePeriodS: 8.6,
    windWaveHeightM: 0,
  };

  it("prima: fuori settore ⇒ 0 m e \"mare piatto\"", () => {
    const r = run(before, input);
    expect(r.surfer.derived.swellEffectiveHeightM).toBe(0);
    expect(r.surfer.risk.vetoReason).toBe("mare_piatto");
  });

  it("adesso: lo swell conta una volta sola, senza la seconda riduzione", () => {
    const r = run(now, input);
    expect(r.surfer.derived.swellEffectiveHeightM).toBeCloseTo(0.86);
    expect(r.surfer.risk.vetoReason).toBeNull();
  });

  it("i bordi: 300° e 45° contano, 299° e 46° no", () => {
    const height = (deg: number) => run(now, { ...input, swellWaveDirectionDeg: deg }).surfer.derived.swellEffectiveHeightM;
    expect([300, 45].map(height)).toEqual([0.86, 0.86]);
    expect([299, 46].map(height)).toEqual([0, 0]);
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

  it("semafori: Beginner giallo (era verde fino al 22/12), Surfer giallo (0,7 m percepiti; qualità rossa per il mare di vento)", () => {
    // Percepiti 0,505×1,4 = 0,71 m. Vento 17,3 kt al traverso verde, periodo 8,4 s verde,
    // qualità = 2,02/0,072 (solo swell) rossa (+0,40). Beginner: onda verde ⇒ 0,40 ⇒ verde, ma lo swell
    // da solo (0,07 m) è sotto la soglia: col solo mare di vento al massimo giallo (regola del 22/12/2026).
    // Surfer: onda gialla (0,5–0,8, +0,30) ⇒ 0,70 ⇒ giallo.
    // Questo è il calcolo grezzo di computeSurfHour. Alla Torretta il Beginner è poi
    // portato SEMPRE a rosso da capRiskColor (spotLevelCap.ts): corrente forte, decisione
    // dell'autore 28/10. Il Surfer resta giallo = "mini onda possibilmente surfabile".
    const r = run(platamonaTorretta, input);
    expect(r.beginner.risk.score).toBeCloseTo(0.4, 10);
    expect(r.beginner.risk.color).toBe("giallo");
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
