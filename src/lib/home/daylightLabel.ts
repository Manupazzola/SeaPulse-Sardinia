import { sunTimesForDay } from "@/lib/engine/sunTimes";
import { formatClock, hourOffsetToDate, italianDayKey } from "./hourOffset";

export type DaySun = { sunrise: string; sunset: string };

/**
 * Alba e tramonto (ora italiana, "HH:MM") del giorno italiano dell'ora `offset`.
 * Si calcolano i giorni UTC attorno e si tiene quello il cui sorgere cade nel
 * giorno italiano guardato: a queste latitudini coincide con il giorno UTC, ma
 * così non dipende da questa coincidenza. Null se il sole non sorge o non tramonta.
 */
export function daySunLabels(lat: number, lng: number, offset: number, now: Date = new Date()): DaySun | null {
  const target = italianDayKey(offset, now);
  const centerMs = hourOffsetToDate(offset, now).getTime();
  for (const shift of [0, -1, 1]) {
    const date = new Date(centerMs + shift * 86_400_000).toISOString().slice(0, 10);
    const sun = sunTimesForDay(lat, lng, date);
    const riseMs = Date.parse(`${sun.sunrise}Z`);
    const setMs = Date.parse(`${sun.sunset}Z`);
    if (!Number.isFinite(riseMs) || !Number.isFinite(setMs)) continue;
    if (italianDayKey((riseMs - currentHourMs(now)) / 3_600_000, now) === target) {
      return { sunrise: formatClock(riseMs), sunset: formatClock(setMs) };
    }
  }
  return null;
}

function currentHourMs(now: Date): number {
  return hourOffsetToDate(0, now).getTime();
}
