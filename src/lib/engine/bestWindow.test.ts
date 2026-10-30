import { describe, expect, it } from "vitest";
import { findBestWindows, type HourlyColorSample } from "./bestWindow";

function samples(spec: [number, HourlyColorSample["color"]][]): HourlyColorSample[] {
  return spec.map(([hourOffset, color]) => ({ hourOffset, color }));
}

describe("findBestWindows", () => {
  it("un blocco verde puro con margini giallo su entrambi i lati", () => {
    const result = findBestWindows(
      samples([
        [8, "giallo"],
        [9, "verde"],
        [10, "verde"],
        [11, "verde"],
        [12, "giallo"],
      ]),
    );
    expect(result).toHaveLength(1);
    expect(result[0].sampleHourOffsets).toEqual([8, 9, 10, 11, 12]);
    expect(result[0].startHourOffset).toBeCloseTo(8.25, 10);
    expect(result[0].endHourOffset).toBeCloseTo(12.75, 10);
    expect(result[0].durationMinutes).toBeCloseTo(270, 10);
  });

  it("un giallo che separa due cluster verde diventa due finestre distinte", () => {
    const result = findBestWindows(
      samples([
        [0, "verde"],
        [1, "verde"],
        [2, "giallo"],
        [3, "giallo"],
        [4, "verde"],
        [5, "verde"],
        [6, "verde"],
      ]),
    );
    expect(result).toHaveLength(2);
    // il moato giallo va al cluster precedente come coda (max 1 ora), mai al successivo come testa
    expect(result[0].sampleHourOffsets).toEqual([0, 1, 2]);
    expect(result[1].sampleHourOffsets).toEqual([4, 5, 6]);
  });

  it("il rosso interrompe sempre la continuità", () => {
    const result = findBestWindows(
      samples([
        [0, "verde"],
        [1, "verde"],
        [2, "verde"],
        [3, "rosso"],
        [4, "verde"],
        [5, "verde"],
        [6, "verde"],
      ]),
    );
    expect(result).toHaveLength(2);
    expect(result[0].sampleHourOffsets).toEqual([0, 1, 2]);
    expect(result[1].sampleHourOffsets).toEqual([4, 5, 6]);
  });

  it("un buco nei dati (ore non consecutive) interrompe la continuità", () => {
    const result = findBestWindows(
      samples([
        [0, "verde"],
        [1, "verde"],
        [2, "verde"],
        // buco: manca l'ora 3
        [4, "verde"],
        [5, "verde"],
        [6, "verde"],
      ]),
    );
    expect(result).toHaveLength(2);
  });

  it("un blocco tutto giallo, senza core verde, non produce nessuna finestra", () => {
    const result = findBestWindows(
      samples([
        [0, "giallo"],
        [1, "giallo"],
        [2, "giallo"],
      ]),
    );
    expect(result).toHaveLength(0);
  });

  it("scarta le finestre sotto i 120 minuti netti (servono almeno 3 campioni)", () => {
    const twoSamples = findBestWindows(
      samples([
        [0, "verde"],
        [1, "verde"],
      ]),
    );
    expect(twoSamples).toHaveLength(0); // 2h - 30min buffer = 90min < 120min

    const threeSamples = findBestWindows(
      samples([
        [0, "verde"],
        [1, "verde"],
        [2, "verde"],
      ]),
    );
    expect(threeSamples).toHaveLength(1); // 3h - 30min buffer = 150min ≥ 120min
  });

  it("basta una sola ora verde se ha un'ora gialla per lato (comportamento attuale)", () => {
    const result = findBestWindows(
      samples([
        [9, "giallo"],
        [10, "verde"],
        [11, "giallo"],
      ]),
    );
    expect(result).toHaveLength(1);
    expect(result[0].durationMinutes).toBeCloseTo(150, 10);

    // con un rosso accanto il margine sparisce e la finestra non basta più
    const withRed = findBestWindows(
      samples([
        [9, "rosso"],
        [10, "verde"],
        [11, "giallo"],
      ]),
    );
    expect(withRed).toHaveLength(0);
  });

  it("ordina i campioni anche se arrivano fuori ordine", () => {
    const result = findBestWindows(
      samples([
        [2, "verde"],
        [0, "verde"],
        [1, "verde"],
      ]),
    );
    expect(result).toHaveLength(1);
    expect(result[0].sampleHourOffsets).toEqual([0, 1, 2]);
  });

  it("al massimo 1 ora di giallo per lato: 3 ore verdi in un giorno giallo non fanno una finestra di 2 giorni", () => {
    const spec: [number, HourlyColorSample["color"]][] = [];
    for (let h = 0; h < 40; h++) spec.push([h, h >= 20 && h <= 22 ? "verde" : "giallo"]);
    const result = findBestWindows(samples(spec));
    expect(result).toHaveLength(1);
    expect(result[0].sampleHourOffsets).toEqual([19, 20, 21, 22, 23]);
  });
});
