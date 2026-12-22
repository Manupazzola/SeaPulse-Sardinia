/**
 * Storico orario per la calibrazione (migrazione 0033, decisione dell'autore 22/12/2026):
 * prima che la pulizia cancelli le righe orarie più vecchie di 2 giorni, si copiano le
 * ORE DI LUCE di ogni spot con gli ingressi del modello e i colori mostrati. È l'ultima
 * previsione fatta per quell'ora (i giri sovrascrivono), da confrontare con il mare vero.
 *
 * Mai un dato inventato: un'ora mancante (is_missing) o assente resta null.
 * Il mare si legge dalla cella del mare dello spot (`wave_grid_cell_id`, se c'è), il vento
 * dalla cella dello spot, come nel calcolo (updateForecast.ts).
 */
import { daylightHours, italianDay, type SummaryRiskRow, type SummarySpot } from "./dailySummary";

export type HistorySpot = SummarySpot & { wave_grid_cell_id: number | null };

export type HistoryRiskRow = SummaryRiskRow & { veto_reason: string | null };

export type HistoryDerivedRow = {
  spot_id: number;
  forecast_time: string;
  swell_effective_height_m: number | null;
  is_missing: boolean;
};

export type HistoryWindRow = {
  grid_cell_id: number;
  forecast_time: string;
  wind_speed_10m_kt: number | null;
  wind_direction_10m_deg: number | null;
  is_missing: boolean;
};

export type HistoryMarineRow = {
  grid_cell_id: number;
  forecast_time: string;
  swell_wave_height_m: number | null;
  swell_wave_direction_deg: number | null;
  swell_wave_period_s: number | null;
  wind_wave_height_m: number | null;
  wind_wave_direction_deg: number | null;
  wave_height_cmems_m: number | null;
  wave_height_wam_m: number | null;
  is_missing: boolean;
};

export type HourlyHistoryRow = {
  spot_id: number;
  forecast_time: string;
  swell_wave_height_m: number | null;
  swell_wave_direction_deg: number | null;
  swell_wave_period_s: number | null;
  wind_wave_height_m: number | null;
  wind_wave_direction_deg: number | null;
  wave_height_cmems_m: number | null;
  wave_height_wam_m: number | null;
  wind_speed_kt: number | null;
  wind_direction_deg: number | null;
  wave_at_spot_m: number | null;
  beginner_color: SummaryRiskRow["color"] | null;
  beginner_veto: string | null;
  surfer_color: SummaryRiskRow["color"] | null;
  surfer_veto: string | null;
};

const key = (id: number, ms: number) => `${id}|${ms}`;

/** Una riga per spot e ora di luce in cui c'è almeno un rischio o un derivato. */
export function buildHourlyHistory(
  spots: HistorySpot[],
  risk: HistoryRiskRow[],
  derived: HistoryDerivedRow[],
  wind: HistoryWindRow[],
  marine: HistoryMarineRow[],
): HourlyHistoryRow[] {
  const riskBy = new Map<string, HistoryRiskRow>();
  for (const r of risk) riskBy.set(`${r.level_code}|${key(r.spot_id, Date.parse(r.forecast_time))}`, r);
  const derivedBy = new Map(derived.map((d) => [key(d.spot_id, Date.parse(d.forecast_time)), d]));
  const windBy = new Map(wind.map((w) => [key(w.grid_cell_id, Date.parse(w.forecast_time)), w]));
  const marineBy = new Map(marine.map((m) => [key(m.grid_cell_id, Date.parse(m.forecast_time)), m]));

  const days = new Map<number, Set<string>>();
  for (const r of [...risk, ...derived]) {
    const set = days.get(r.spot_id) ?? new Set<string>();
    set.add(italianDay(Date.parse(r.forecast_time)));
    days.set(r.spot_id, set);
  }

  const out: HourlyHistoryRow[] = [];
  for (const spot of spots) {
    const waveCell = spot.wave_grid_cell_id ?? spot.grid_cell_id;
    for (const day of [...(days.get(spot.id) ?? [])].sort()) {
      for (const t of daylightHours(spot, day)) {
        const b = riskBy.get(`principiante|${key(spot.id, t)}`);
        const s = riskBy.get(`praticante|${key(spot.id, t)}`);
        const d = derivedBy.get(key(spot.id, t));
        if (!b && !s && !d) continue;
        const w = spot.grid_cell_id === null ? undefined : windBy.get(key(spot.grid_cell_id, t));
        const m = waveCell === null ? undefined : marineBy.get(key(waveCell, t));
        const wOk = w && !w.is_missing ? w : null;
        const mOk = m && !m.is_missing ? m : null;
        out.push({
          spot_id: spot.id,
          forecast_time: new Date(t).toISOString(),
          swell_wave_height_m: mOk?.swell_wave_height_m ?? null,
          swell_wave_direction_deg: mOk?.swell_wave_direction_deg ?? null,
          swell_wave_period_s: mOk?.swell_wave_period_s ?? null,
          wind_wave_height_m: mOk?.wind_wave_height_m ?? null,
          wind_wave_direction_deg: mOk?.wind_wave_direction_deg ?? null,
          wave_height_cmems_m: mOk?.wave_height_cmems_m ?? null,
          wave_height_wam_m: mOk?.wave_height_wam_m ?? null,
          wind_speed_kt: wOk?.wind_speed_10m_kt ?? null,
          wind_direction_deg: wOk?.wind_direction_10m_deg ?? null,
          wave_at_spot_m: d && !d.is_missing ? d.swell_effective_height_m : null,
          beginner_color: b && !b.is_missing ? b.color : null,
          beginner_veto: b && !b.is_missing ? b.veto_reason : null,
          surfer_color: s && !s.is_missing ? s.color : null,
          surfer_veto: s && !s.is_missing ? s.veto_reason : null,
        });
      }
    }
  }
  return out;
}
