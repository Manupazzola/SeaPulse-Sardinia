import type { RiskColor } from "@/lib/supabase/enums";
import { RISK_SYMBOL } from "@/components/ui/RiskDot";
import { APP_TIME_ZONE } from "@/lib/home/hourOffset";
import { SURF_LEVELS, surfLevelLabel } from "@/lib/home/surfLevel";
import { spotLinkPath } from "@/lib/home/spotLink";
import { intlLocale, t } from "@/lib/i18n/t";
import type { AlertEvent } from "./diff";
import type { LevelColors } from "./windows";

/** Contenuto cifrato e mandato al telefono; lo legge public/sw.js. */
export type PushPayload = {
  title: string;
  body: string;
  /** Apre la scheda dello spot (link diretto, spotLink.ts). */
  url: string;
  /** Stesso tag = la notifica nuova dello spot sostituisce la vecchia. */
  tag: string;
};

/** Righe al massimo nel corpo di una notifica con più novità: oltre, "e altre N". */
export const MAX_LINES = 3;

const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const clock = new Intl.DateTimeFormat(intlLocale(), { timeZone: APP_TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dayName = new Intl.DateTimeFormat(intlLocale(), { timeZone: APP_TIME_ZONE, weekday: "short", day: "numeric", month: "short" });

/** "oggi, 09:00–13:00" / "domani, …" / "sab 6 dic, …" (ora italiana; fine esclusiva). */
export function formatWindow(startMs: number, endMs: number, nowMs: number): string {
  const day = dayKey.format(new Date(startMs));
  const today = dayKey.format(new Date(nowMs));
  const tomorrow = dayKey.format(new Date(nowMs + 86_400_000));
  const when =
    day === today ? t("alerts.push.today") : day === tomorrow ? t("alerts.push.tomorrow") : dayName.format(new Date(startMs));
  return t("alerts.push.window", { when, from: clock.format(new Date(startMs)), to: clock.format(new Date(endMs)) });
}

/** "Beginner ✓ verde · Surfer ! giallo": simbolo e parola, mai il solo colore. */
export function formatLevels(best: LevelColors): string {
  return SURF_LEVELS.map((level) => {
    const color: RiskColor | null = best[level];
    const value = color ? `${RISK_SYMBOL[color]} ${t(`alerts.push.color.${color}`)}` : t("alerts.push.noData");
    return t("alerts.push.level", { level: surfLevelLabel(level), value });
  }).join(" · ");
}

/**
 * Una notifica per spot e per giro (mai una raffica): con una sola novità
 * titolo e testo la descrivono; con più novità un titolo generico e una riga
 * per ciascuna. Sempre "previsione", mai "sicuro".
 */
export function buildAlertMessage(
  spot: { id: number; name: string; slug: string },
  events: readonly AlertEvent[],
  nowMs: number,
): PushPayload | null {
  if (events.length === 0) return null;
  const base = { url: spotLinkPath(spot.slug), tag: `spot-${spot.id}` };

  if (events.length === 1) {
    const [event] = events;
    const when = formatWindow(event.window.startMs, event.window.endMs, nowMs);
    if (event.kind === "cancel") {
      return { ...base, title: t("alerts.push.cancel.title", { spot: spot.name }), body: t("alerts.push.cancel.body", { when }) };
    }
    const title =
      event.kind === "upgrade"
        ? t("alerts.push.upgrade.title", { spot: spot.name })
        : t(`alerts.push.new.${event.window.color}.title`, { spot: spot.name });
    return { ...base, title, body: t("alerts.push.body", { when, levels: formatLevels(event.window.best) }) };
  }

  const lines = events.slice(0, MAX_LINES).map((event) => {
    const when = formatWindow(event.window.startMs, event.window.endMs, nowMs);
    if (event.kind === "cancel") return t("alerts.push.line.cancel", { when });
    if (event.kind === "upgrade") return t("alerts.push.line.upgrade", { when });
    return t(`alerts.push.line.new.${event.window.color}`, { when });
  });
  if (events.length > MAX_LINES) lines.push(t("alerts.push.more", { count: events.length - MAX_LINES }));
  lines.push(t("alerts.push.footer"));
  return { ...base, title: t("alerts.push.many.title", { spot: spot.name }), body: lines.join("\n") };
}
