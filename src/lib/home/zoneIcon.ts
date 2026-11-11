import { formatFixed, formatNumber } from "@/lib/i18n/t";
import { windRgb } from "./weatherGrid";
import { WAVE_BANDS } from "./waveLayer";

/** Sotto questa altezza il mare è piatto: nessuna direzione da mostrare. */
export const FLAT_SEA_M = 0.2;

export type ZoneIconMode = "wind" | "wave" | "cloud" | "rain";

export type ZoneIconInput = {
  windSpeedKt: number | null;
  windDirectionDeg: number | null;
  waveHeightM: number | null;
  waveDirectionDeg: number | null;
};

export type ZoneIconSpec = {
  kind: "wind" | "wave";
  /** Rotazione del glifo: la freccia punta DOVE VA il vento / l'onda (provenienza + 180). 0 = dritto. */
  rotationDeg: number;
  /** Colore di intensità (scala della mappa, mai il semaforo), CSS. */
  color: string;
  /** Numero mostrato sotto il glifo, es. "12 kt" / "1,3 m". */
  label: string;
};

const css = ([r, g, b]: [number, number, number]) => `rgb(${r} ${g} ${b})`;

/**
 * Iconcina del versante (S3, 11/11): una per zona, segue il livello scelto
 * sulla mappa. Vento = freccia con i nodi, mare = cresta con i metri; con
 * nuvole o pioggia nessuna icona. Dato mancante ⇒ null: mai un'icona
 * inventata. Colore = intensità (lilla per il vento, azzurro→magenta per le
 * onde), stesse scale delle macchie.
 */
export function zoneIconSpec(mode: ZoneIconMode, zone: ZoneIconInput): ZoneIconSpec | null {
  if (mode === "wind") {
    const kt = zone.windSpeedKt;
    if (kt === null || !Number.isFinite(kt)) return null;
    return {
      kind: "wind",
      rotationDeg: zone.windDirectionDeg === null ? 0 : (zone.windDirectionDeg + 180) % 360,
      color: css(windRgb(kt)),
      label: `${formatNumber(Math.round(kt))} kt`,
    };
  }
  if (mode === "wave") {
    const m = zone.waveHeightM;
    if (m === null || !Number.isFinite(m)) return null;
    const flat = m < FLAT_SEA_M;
    const [, rgb] = WAVE_BANDS.find(([max]) => m < max)!;
    return {
      kind: "wave",
      rotationDeg: flat || zone.waveDirectionDeg === null ? 0 : (zone.waveDirectionDeg + 180) % 360,
      color: css(rgb),
      label: `${formatFixed(m, 1)} m`,
    };
  }
  return null;
}

/** Glifo SVG (viewBox 0 0 48 48) del tipo di icona, senza colore: lo mette chi disegna. */
export function zoneGlyph(kind: ZoneIconSpec["kind"]): string {
  return kind === "wind"
    ? // freccia doppia: punta dove va il vento
      `<path d="M15 25 L24 15 L33 25" /><path d="M15 34 L24 24 L33 34" opacity="0.55" />`
    : // due creste, la seconda più leggera
      `<path d="M10 22c4-6 10-6 14 0s10 6 14 0" /><path d="M10 32c4-6 10-6 14 0s10 6 14 0" opacity="0.55" />`;
}
