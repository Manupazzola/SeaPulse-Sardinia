import { APP_TIME_ZONE } from "./hourOffset";
import type { ModelStatus } from "./modelFallback";
import { intlLocale, t } from "@/lib/i18n/t";

/**
 * Oltre quest'età dall'ultimo giro della pipeline i dati sono "non aggiornati".
 * 16 h = 12 h del dead man's switch (src/lib/pipeline/healthCheck.ts) + 4 h di
 * tolleranza: i giri programmati di GitHub Actions partono con ore di ritardo
 * (osservati distanze di 9,5–14,6 h tra due giri) e con 12 h l'avviso scatterebbe
 * a pipeline sana. Solo informativo: non cambia semafori né finestre migliori.
 */
export const STALE_AFTER_MS = 16 * 60 * 60 * 1000;

const SOURCE_ORDER = ["icon2i", "iconeu", "ecmwf"] as const;
const SOURCE_NAMES: Record<(typeof SOURCE_ORDER)[number], string> = {
  icon2i: "ICON-2I",
  iconeu: "ICON-EU",
  ecmwf: "ECMWF",
};

const dayInZone = new Intl.DateTimeFormat(intlLocale(), { day: "2-digit", month: "2-digit", timeZone: APP_TIME_ZONE });
const timeInZone = new Intl.DateTimeFormat(intlLocale(), { hour: "2-digit", minute: "2-digit", timeZone: APP_TIME_ZONE });

/** "21/10 alle 15:43", in ora italiana. */
function formatMoment(date: Date): string {
  return t("freshness.moment", { day: dayInZone.format(date), time: timeInZone.format(date) });
}

/** Corsa del modello "YYYYMMDDHH" (UTC) → Date, null se il formato non torna. */
function parseRun(run: string): Date | null {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})$/.exec(run);
  if (!m) return null;
  const date = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4]));
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Bollettino meteo usato: la corsa del modello principale che ha risposto
 * (ICON-2I, altrimenti ICON-EU, altrimenti ECMWF). `null` se lo stato non la
 * riporta (file vecchi): meglio nessuna riga che una data inventata.
 */
export function bulletinLabel(status: Pick<ModelStatus, "runs">): string | null {
  for (const source of SOURCE_ORDER) {
    const run = status.runs?.[source];
    const date = run ? parseRun(run) : null;
    if (date) return t("freshness.bulletin", { model: SOURCE_NAMES[source], moment: formatMoment(date) });
  }
  return null;
}

export type DataFreshness = {
  /** "Bollettino ICON-2I del 21/10 alle 14:00", null se non noto. */
  bulletin: string | null;
  /** "Dati elaborati il 21/10 alle 15:43", null se non noto. */
  processed: string | null;
  /** Avviso "Dati non aggiornati da X ore", null se i dati sono freschi o l'ora del giro non è nota. */
  staleNotice: string | null;
  /** "Ultimo aggiornamento 3 ore fa" (dall'ora reale del giro), null se non nota. */
  updatedAgo: string | null;
};

export function dataFreshness(status: ModelStatus, nowMs: number): DataFreshness {
  const generated = status.generatedAt ? new Date(status.generatedAt) : null;
  const generatedMs = generated && !Number.isNaN(generated.getTime()) ? generated.getTime() : null;
  const bulletin = bulletinLabel(status);
  const processed = generatedMs !== null ? t("freshness.processed", { moment: formatMoment(new Date(generatedMs)) }) : null;

  let staleNotice: string | null = null;
  let updatedAgo: string | null = null;
  if (generatedMs !== null) {
    const ageMs = nowMs - generatedMs;
    const ageHours = Math.floor(Math.max(0, ageMs) / 3_600_000);
    updatedAgo =
      ageHours === 0
        ? t("freshness.agoUnderHour")
        : ageHours === 1
          ? t("freshness.agoOne")
          : t("freshness.agoMany", { hours: ageHours });
    if (ageMs > STALE_AFTER_MS) {
      const hours = Math.floor(ageMs / 3_600_000);
      const moment = formatMoment(new Date(generatedMs));
      staleNotice = hours === 1 ? t("freshness.staleOne", { moment }) : t("freshness.staleMany", { hours, moment });
    }
  }
  return { bulletin, processed, staleNotice, updatedAgo };
}
