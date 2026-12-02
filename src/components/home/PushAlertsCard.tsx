"use client";

import type { PushAlertsState } from "@/lib/push/usePushAlerts";
import { ALERT_DAYS_AHEAD, ALERT_MIN_HOURS } from "@/lib/alerts/rules";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { t } from "@/lib/i18n/t";

/**
 * "Avvisi sui tuoi spot" nella finestra dell'account (solo registrati).
 * Spiega prima cosa arriva (regole in alerts/rules.ts) e che è una
 * previsione; poi, secondo il browser, il bottone per attivarli o il motivo
 * per cui qui non si può (iPhone fuori dalla schermata Home, permesso
 * negato, browser senza push). Neutro: mai i colori del semaforo.
 */
export function PushAlertsCard({ state, favoritesCount }: { state: PushAlertsState; favoritesCount: number }) {
  const { availability, subscribed, busy, error } = state;
  if (availability === null) return null;

  const blocked: Record<Exclude<typeof availability, "ready">, string> = {
    "not-configured": t("alerts.notConfigured"),
    "ios-install": t("alerts.iosInstall"),
    denied: t("alerts.denied"),
    unsupported: t("alerts.unsupported"),
  };

  return (
    <Card>
      <div className="flex items-baseline justify-between gap-2">
        <span className="type-overline font-medium text-ink-3">{t("alerts.title")}</span>
        {subscribed && <span className="text-label font-medium text-accent">{t("alerts.on")}</span>}
      </div>
      <p className="mt-1.5 text-caption leading-snug text-ink-2">
        {t("alerts.body", { hours: ALERT_MIN_HOURS, days: ALERT_DAYS_AHEAD })}
      </p>

      {availability !== "ready" ? (
        <p className="mt-2 text-caption leading-snug text-ink-3">{blocked[availability]}</p>
      ) : subscribed ? (
        <>
          <p className="mt-2 text-caption text-ink-3">
            {favoritesCount === 0
              ? t("alerts.noFavorites")
              : favoritesCount === 1
                ? t("alerts.following.one")
                : t("alerts.following.many", { count: favoritesCount })}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={state.test} disabled={busy}>
              {t("alerts.test")}
            </Button>
            <Button variant="quiet" size="sm" onClick={state.disable} disabled={busy}>
              {t("alerts.disable")}
            </Button>
          </div>
        </>
      ) : (
        <>
          {favoritesCount === 0 && <p className="mt-2 text-caption leading-snug text-ink-3">{t("alerts.noFavorites")}</p>}
          <Button size="sm" block onClick={state.enable} disabled={busy} className="mt-2.5">
            {busy ? t("common.wait") : t("alerts.enable")}
          </Button>
        </>
      )}

      {/* neutro, non rosso: è un'impostazione non riuscita, non un rischio */}
      {error && (
        <p role="status" className="mt-2 text-caption text-ink-2">
          {error}
        </p>
      )}
    </Card>
  );
}
