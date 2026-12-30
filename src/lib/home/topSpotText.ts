import type { SpotOutlook } from "@/lib/engine/topSpots";
import { t } from "@/lib/i18n/t";
import { formatClock, formatWeekdayLabel, italianDayKey } from "./hourOffset";
import type { SurfLevel } from "./surfLevel";

const DAY = 86_400_000;

/** "35 min", "2 h", "1 h 20 min". */
export function formatDuration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return t("topSpots.minutes", { minutes: total });
  return rest === 0 ? t("topSpots.hoursOnly", { hours }) : t("topSpots.hoursMinutes", { hours, minutes: rest });
}

const dayKey = (ms: number) => italianDayKey(0, new Date(ms));

/** "oggi", "domani", poi il giorno breve ("ven"), in ora italiana. */
export function formatDayWord(ms: number, nowMs: number): string {
  if (dayKey(ms) === dayKey(nowMs)) return t("topSpots.today");
  if (dayKey(ms) === dayKey(nowMs + DAY)) return t("topSpots.tomorrow");
  return formatWeekdayLabel(Math.round((ms - nowMs) / 3_600_000), new Date(nowMs));
}

/** Ora tonda senza zeri: "8", "17". */
const shortHour = (ms: number) => String(Number(formatClock(ms).slice(0, 2)));

/**
 * Le righe di testo sotto il nome di uno spot, ognuna una lista di pezzi. Ogni numero ha
 * accanto il suo significato: niente "4h" né spiegazioni al passaggio del mouse.
 */
export function outlookLines(
  o: SpotOutlook,
  { level, located, dawn, nowMs }: { level: SurfLevel; located: boolean; dawn: boolean; nowMs: number },
): string[][] {
  const estimate = o.drive?.kind === "stima";
  const time = formatClock;

  const trip: string[] = [];
  if (located) {
    if (!o.drive) trip.push(t("topSpots.driveNoRoad"));
    else {
      if (dawn) {
        trip.push(
          o.departMs <= nowMs
            ? t("topSpots.leaveNow")
            : t(estimate ? "topSpots.leaveAtEstimate" : "topSpots.leaveAt", { time: time(o.departMs) }),
        );
      }
      trip.push(
        o.drive.kind === "stima"
          ? t("topSpots.driveEstimate", { km: Math.round(o.drive.km) })
          : t("topSpots.driveMinutes", { duration: formatDuration(o.drive.minutes) }),
      );
      if (!dawn) trip.push(t(estimate ? "topSpots.arriveEstimate" : "topSpots.arrive", { time: time(o.arrivalMs) }));
    }
  }
  if (dawn) trip.push(t("topSpots.inWater", { time: time(o.arrivalMs) }));

  const color = o.hour?.colors[level] ?? null;
  const conditions: string[] = [];
  if (o.lightMinutes === 0) conditions.push(t("topSpots.dark"));
  else if (color === null) conditions.push(t("topSpots.noData"));
  else if (o.goodUntilMs === null) conditions.push(t("topSpots.notNow"));
  else {
    const toSunset = o.goodUntilMs >= o.sunsetMs;
    const params = { time: time(o.goodUntilMs) };
    if (color === "giallo") conditions.push(toSunset ? t("topSpots.limitUntilSunset") : t("topSpots.limitUntil", params));
    else if (o.thenYellow) conditions.push(t("topSpots.goodThenLimit", params));
    else conditions.push(toSunset ? t("topSpots.goodUntilSunset") : t("topSpots.goodUntil", params));
  }
  const light = [dawn ? t("topSpots.sunrise", { time: time(o.sunriseMs) }) : t("topSpots.sunset", { time: time(o.sunsetMs) })];
  if (!dawn && o.lightMinutes > 0) {
    light.push(t(o.drive ? "topSpots.lightLeft" : "topSpots.lightLeftIsland", { duration: formatDuration(o.lightMinutes) }));
  }
  if (!o.best) conditions.push(t("topSpots.bestNone"));
  else if (o.best.atArrival) conditions.push(t("topSpots.bestNow"));
  else {
    const when = `${formatDayWord(o.best.startMs, nowMs)} ${shortHour(o.best.startMs)}–${shortHour(o.best.endMs)}`;
    conditions.push(t("topSpots.best", { when }));
  }
  return [trip, conditions, light].filter((line) => line.length > 0);
}
