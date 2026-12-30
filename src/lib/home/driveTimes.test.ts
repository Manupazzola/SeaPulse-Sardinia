import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { decodeDriveTable, driveTo, isInSardinia, loadDriveTable, roadMinutes, type DriveTableFile } from "./driveTimes";

const encode = (bytes: number[]) => btoa(String.fromCharCode(...bytes));
const FILE: DriveTableFile = {
  osm: "2026-12-30", lat0: 40, lng0: 8, stepLat: 0.1, stepLng: 0.1, rows: 2, cols: 2, unitMin: 2,
  spots: { vicino: encode([5, 10, 15, 255]), isola: encode([255, 255, 255, 3]) },
};
const table = decodeDriveTable(FILE);
const spot = (slug: string) => ({ slug, lat: 40.5, lng: 8 });

describe("tempi di guida", () => {
  it("sul punto della griglia dà il suo valore, in mezzo la media pesata", () => {
    expect(roadMinutes(table, { lat: 40, lng: 8 }, "vicino")).toBe(10);
    expect(roadMinutes(table, { lat: 40, lng: 8.05 }, "vicino")).toBe(15);
  });

  it("isola e terraferma non si mescolano: dove serve un traghetto è null, mai un tempo inventato", () => {
    // 4° punto = isola minore, collegata solo al suo spot
    expect(roadMinutes(table, { lat: 40.04, lng: 8.04 }, "vicino")).toBe(19);
    expect(driveTo(table, { lat: 40.04, lng: 8.04 }, spot("isola"))).toBeNull();
    expect(roadMinutes(table, { lat: 40.09, lng: 8.09 }, "isola")).toBe(6);
    expect(roadMinutes(table, { lat: 40.09, lng: 8.09 }, "vicino")).toBeNull();
  });

  it("tabella non disponibile o spot assente: solo linea d'aria, dichiarata come stima", () => {
    for (const drive of [driveTo(null, { lat: 40, lng: 8 }, spot("vicino")), driveTo(table, { lat: 40, lng: 8 }, spot("nuovo"))]) {
      expect(drive?.kind).toBe("stima");
      expect(drive?.kind === "stima" && Math.round(drive.km)).toBe(56);
    }
  });

  it("la richiesta non contiene la posizione, e dopo un errore si riprova", async () => {
    const fail = vi.fn().mockRejectedValue(new Error("offline"));
    await expect(loadDriveTable(fail)).rejects.toThrow("offline");
    const ok = vi.fn().mockResolvedValue(new Response(JSON.stringify(FILE)));
    await expect(loadDriveTable(ok)).resolves.toMatchObject({ rows: 2 });
    await loadDriveTable(ok);
    expect(ok).toHaveBeenCalledTimes(1);
    expect(ok.mock.calls[0][0]).toBe("/drive-times.json");
  });

  it("file rovinato: errore, non tempi sbagliati", () => {
    expect(() => decodeDriveTable({ ...FILE, spots: { x: encode([1]) } })).toThrow();
  });

  it("fuori dalla Sardegna", () => {
    expect(isInSardinia({ lat: 39.22, lng: 9.12 })).toBe(true);
    expect(isInSardinia({ lat: 41.9, lng: 12.5 })).toBe(false);
  });
});

describe("public/drive-times.json", () => {
  const path = join(__dirname, "../../../public/drive-times.json");
  it("esiste, si legge e ha tempi credibili", () => {
    expect(existsSync(path)).toBe(true);
    const real = decodeDriveTable(JSON.parse(readFileSync(path, "utf8")));
    expect(real.spots.size).toBeGreaterThan(30);
    // Cagliari → Poetto: pochi minuti. Sassari → Poetto: più di due ore.
    const cagliari = roadMinutes(real, { lat: 39.22, lng: 9.12 }, "poetto")!;
    const sassari = roadMinutes(real, { lat: 40.73, lng: 8.56 }, "poetto")!;
    expect(cagliari).toBeLessThan(25);
    expect(sassari).toBeGreaterThan(110);
    expect(sassari).toBeLessThan(200);
  });
});
