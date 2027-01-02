"use client";

import type { BestWindowState } from "@/lib/home/useBestWindow";
import { formatClock, formatHourLabel } from "@/lib/home/hourOffset";
import type { BestWindowSummary } from "@/lib/home/bestWindowSummary";
import { countWindows } from "@/lib/home/windowCount";
import { surfLevelLabel, SURF_LEVELS } from "@/lib/home/surfLevel";
import { Card, cardClass, SectionTitle } from "@/components/ui/Card";
import { t } from "@/lib/i18n/t";
import { SoftLock } from "@/components/ui/SoftLock";
import { useInfoTip } from "./InfoTip";

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return t("common.durationMin", { minutes: m });
  return m === 0 ? t("common.durationH", { hours: h }) : t("common.durationHMin", { hours: h, minutes: m });
}

/** Messaggio per l'ospite: numero vero, e se vale per un solo livello lo si dice (un Beginner non deve crederle sue). */
function lockedBody(windows: BestWindowState["windows"]): string {
  const { total, onlyLevel } = countWindows(windows);
  if (onlyLevel) {
    const level = surfLevelLabel(onlyLevel);
    return total === 1
      ? t("lock.bestWindows.oneOnly", { level })
      : t("lock.bestWindows.manyOnly", { count: total, level });
  }
  return total === 1 ? t("lock.bestWindows.one") : t("lock.bestWindows.many", { count: total });
}

/**
 * Giorni e orari solo per i registrati (featureGates.ts); l'ospite vede quante
 * finestre ci sono. Senza finestre il messaggio è aperto a tutti:
 * nessuno deve registrarsi per scoprire che non c'è niente.
 */
export function BestWindowCard({
  state,
  loggedIn,
  onLoginRequest,
}: {
  state: BestWindowState;
  loggedIn: boolean;
  onLoginRequest: () => void;
}) {
  const finestreInfo = useInfoTip("finestre");
  if (state.loading) {
    return (
      <Card className="text-caption text-ink-3">{t("windows.loading")}</Card>
    );
  }
  if (state.error) {
    return null; // non blocca il resto della scheda per un dato accessorio
  }
  if (SURF_LEVELS.every((level) => state.windows[level].length === 0)) {
    return (
      <Card className="text-caption text-ink-3">{t("windows.none")}</Card>
    );
  }

  return (
    <SoftLock
      feature="bestWindows"
      loggedIn={loggedIn}
      onUnlock={onLoginRequest}
      body={lockedBody(state.windows)}
      className="rounded-xl border border-line"
    >
      <section className={cardClass("accent", "overflow-hidden")}>
        <SectionTitle
          tone="accent"
          className="px-3 pt-2.5"
          icon={
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
              <circle cx="6" cy="6" r="4.75" stroke="currentColor" strokeWidth="1.3" />
              <path d="M6 3.4V6l1.8 1.1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
          }
        >
          {t("windows.title")}
          {finestreInfo.button}
        </SectionTitle>
        {finestreInfo.panel && <div className="px-3">{finestreInfo.panel}</div>}

        {/* Una sezione per livello: le soglie sono diverse, quindi anche le finestre. */}
        <div className="mt-1 pb-1">
          {SURF_LEVELS.map((level) => (
            <div key={level} className="px-3 pt-1.5">
              <span className="type-overline font-semibold text-ink-3">
                {surfLevelLabel(level)}
              </span>
              {state.windows[level].length === 0 ? (
                <p className="py-1 text-caption text-ink-3">{t("windows.none")}</p>
              ) : (
                <ul className="divide-y divide-accent/20">
                  {state.windows[level].map((w) => (
                    <WindowRow key={w.startHourOffset} window={w} />
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </section>
    </SoftLock>
  );
}

function WindowRow({ window: w }: { window: BestWindowSummary }) {
  const lightNote = [
    w.lightFromMs !== null ? t("windows.lightFrom", { time: formatClock(w.lightFromMs) }) : null,
    w.lightUntilMs !== null ? t("windows.lightUntil", { time: formatClock(w.lightUntilMs) }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className="py-1.5">
      <div className="flex items-baseline gap-2">
        <span className="tabular flex-1 text-small font-semibold text-ink">
          {formatHourLabel(w.startHourOffset)}
          <span className="px-1 text-ink-3">→</span>
          {formatHourLabel(w.endHourOffset)}
        </span>
        <span className="tabular text-label text-ink-2">{formatDuration(w.durationMinutes)}</span>
        {w.daylight === "partial" && (
          <span className="text-label text-ink-3" title={t("windows.partialDark")}>
            ☾
          </span>
        )}
        {w.trend && w.trend !== "stabile" && (
          <span
            className={`text-label ${w.trend === "crescita" ? "text-accent-soft" : "text-ink-3"}`}
            aria-label={t(w.trend === "crescita" ? "trend.up" : "trend.down")}
          >
            {w.trend === "crescita" ? "↑" : "↓"}
          </span>
        )}
      </div>
      {w.sunriseMs !== null && w.sunsetMs !== null && (
        <p className="tabular mt-0.5 text-label text-ink-3">
          {t("common.sunriseSunset", { sunrise: formatClock(w.sunriseMs), sunset: formatClock(w.sunsetMs) })}
          {lightNote && <span className="text-ink-2"> · {lightNote}</span>}
        </p>
      )}
    </li>
  );
}
