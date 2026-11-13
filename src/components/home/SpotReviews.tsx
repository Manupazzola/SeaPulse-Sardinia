"use client";

import { useState } from "react";
import { APP_TIME_ZONE } from "@/lib/home/hourOffset";
import { crowdLevelLabel } from "@/lib/home/crowdLevel";
import type { ReportReason, SpotReview, SpotReviewsState } from "@/lib/home/useSpotReviews";
import { LoadError } from "@/components/ui/Notice";
import { intlLocale, t, type MessageKey } from "@/lib/i18n/t";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { SheetShell, SheetHeader } from "./SheetUi";

const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIME_ZONE });
const dayMonth = new Intl.DateTimeFormat(intlLocale(), { day: "numeric", month: "short", timeZone: APP_TIME_ZONE });
const time = new Intl.DateTimeFormat(intlLocale(), { hour: "2-digit", minute: "2-digit", timeZone: APP_TIME_ZONE });

/** "oggi, 10:22" / "ieri, 10:22" / "21 set, 10:22" — in ora italiana. */
export function formatReviewDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const day = dayKey.format(date);
  const yesterday = dayKey.format(new Date(now.getTime() - 86_400_000));
  const label =
    day === dayKey.format(now)
      ? t("common.todayLower")
      : day === yesterday
        ? t("common.yesterdayLower")
        : dayMonth.format(date);
  return t("reviews.date", { day: label, time: time.format(date) });
}

function AuthorAvatar({ url, name, size = 32 }: { url: string | null; name: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  if (url && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- miniatura remota di pochi KB, next/image non serve
      <img
        src={url}
        alt=""
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="shrink-0 rounded-full bg-card-2 object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-full bg-card-2 font-semibold uppercase text-ink-2"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
    >
      {name.trim()[0] ?? "?"}
    </span>
  );
}

const REPORT_REASONS: { value: ReportReason; label: MessageKey }[] = [
  { value: "falsa", label: "reviews.reason.falsa" },
  { value: "offensiva", label: "reviews.reason.offensiva" },
  { value: "spam", label: "reviews.reason.spam" },
  { value: "altro", label: "reviews.reason.altro" },
];

/** "Segnala" → scelta del motivo → "Segnalata". Solo per chi ha fatto l'accesso, mai sulle proprie. */
function ReportControl({ review, onReport }: { review: SpotReview; onReport: SpotReviewsState["report"] }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (review.alreadyReported) return <span className="text-label text-ink-3">{t("reviews.report.done")}</span>;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-label text-ink-3 hover:text-ink">
        {t("reviews.report")}
      </button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <span className="text-label text-ink-3">{t(failed ? "reviews.report.failed" : "reviews.report.why")}</span>
      {REPORT_REASONS.map((r) => (
        <Chip
          key={r.value}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const ok = await onReport(review.id, r.value);
            setBusy(false);
            setFailed(!ok);
            if (ok) setOpen(false);
          }}
        >
          {t(r.label)}
        </Chip>
      ))}
      <button type="button" onClick={() => setOpen(false)} className="text-label text-ink-3 hover:text-ink">
        {t("common.cancel")}
      </button>
    </span>
  );
}

/** "3 sessioni · 1 recensione": contatori dell'autore, singolare e plurale dal catalogo. */
export function authorCounts(sessions: number, reviews: number): string {
  return t("reviews.counts", {
    first: sessions === 1 ? t("reviews.sessions.one") : t("reviews.sessions.many", { count: sessions }),
    second: reviews === 1 ? t("reviews.reviews.one") : t("reviews.reviews.many", { count: reviews }),
  });
}

/** Le scelte rapide della recensione (0024), come piccole etichette; niente se non date. */
function ReviewFacts({ review }: { review: SpotReview }) {
  const facts = [
    review.waveLabel && t("reviews.fact.wave", { value: review.waveLabel }),
    review.windLabel && t("reviews.fact.wind", { value: review.windLabel }),
    review.seaLabel && t("reviews.fact.sea", { value: review.seaLabel.toLowerCase() }),
    review.feelingLabel && t("reviews.fact.feeling", { value: review.feelingLabel.toLowerCase() }),
  ].filter((f): f is string => Boolean(f));
  if (facts.length === 0) return null;
  return (
    <ul className="mt-1 flex flex-wrap gap-1" aria-label={t("reviews.facts.aria")}>
      {facts.map((f) => (
        <li key={f} className="rounded-full bg-card-2 px-2 py-0.5 text-label text-ink-2">
          {f}
        </li>
      ))}
    </ul>
  );
}

/**
 * Una recensione: foto, nome visibile · contatori, data, affollamento, testo.
 * ✓ se la sessione è verificata (GPS vicino allo spot), avviso se l'autore ha
 * già avuto recensioni nascoste dopo 3 segnalazioni (vedi migrazione 0014).
 */
export function ReviewItem({ review, onReport }: { review: SpotReview; onReport?: SpotReviewsState["report"] }) {
  return (
    <li className="flex gap-2.5">
      <AuthorAvatar url={review.authorAvatarUrl} name={review.authorName} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-1.5 text-caption">
          <span className="font-semibold text-ink">{review.authorName}</span>
          {review.isMine && <span className="text-label text-accent-soft">{t("reviews.you")}</span>}
          <span className="tabular text-label text-ink-3">
            {authorCounts(review.authorSessions, review.authorReviews)}
          </span>
        </p>
        {review.authorFlagged && (
          <p className="mt-0.5 text-label font-medium text-risk-amber-ink">{t("reviews.flagged")}</p>
        )}
        <p className="mt-0.5 text-label text-ink-3">
          {formatReviewDate(review.startedAt)}
          {review.crowdLevel && ` · ${crowdLevelLabel(review.crowdLevel)}`}
          {review.verified && (
            <span className="text-accent-soft" title={t("reviews.verifiedTitle")}>
              {" "}
              · {t("reviews.verified")}
            </span>
          )}
        </p>
        <ReviewFacts review={review} />
        {review.text && <p className="mt-1 text-small leading-snug text-ink-2">{review.text}</p>}
        {onReport && !review.isMine && (
          <div className="mt-1">
            <ReportControl review={review} onReport={onReport} />
          </div>
        )}
      </div>
    </li>
  );
}

/** Anteprima nella scheda spot: le 2 recensioni più recenti, qualunque sia la data. */
export function SpotReviewsPreview({ state, loggedIn }: { state: SpotReviewsState; loggedIn: boolean }) {
  if (state.error) return null; // accessorio: non blocca la scheda
  return (
    <Card as="section">
      <SectionTitle>{t("reviews.preview.title")}</SectionTitle>
      {state.loading && state.reviews.length === 0 ? (
        <p className="mt-1.5 text-caption text-ink-3">{t("reviews.loading")}</p>
      ) : state.reviews.length === 0 ? (
        <p className="mt-1.5 text-caption leading-snug text-ink-3">{t("reviews.empty")}</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-3">
          {state.reviews.map((r) => (
            <ReviewItem key={r.id} review={r} onReport={loggedIn ? state.report : undefined} />
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Vista completa, aperta da "Tutte le recensioni": a pagine, più recenti prima. */
export function ReviewsView({
  spotName,
  state,
  onBack,
  variant = "sheet",
  loggedIn,
}: {
  spotName: string;
  state: SpotReviewsState;
  onBack: () => void;
  variant?: "sheet" | "panel";
  loggedIn: boolean;
}) {
  return (
    <SheetShell scroll={false} variant={variant}>
      <SheetHeader
        title={spotName}
        subtitle={t("reviews.subtitle", { count: state.total })}
        onBack={onBack}
      />
      <div className="sp-scroll min-h-0 overflow-y-auto px-4 pb-4">
        {state.error && <LoadError className="py-4" title={t("reviews.error")} detail={state.error} />}
        <ul className="flex flex-col gap-4 pt-1">
          {state.reviews.map((r) => (
            <ReviewItem key={r.id} review={r} onReport={loggedIn ? state.report : undefined} />
          ))}
        </ul>
        {state.loading && <p className="py-3 text-caption text-ink-3">{t("common.loading")}</p>}
        {state.hasMore && !state.loading && (
          <Button variant="secondary" block onClick={state.loadMore} className="mt-4">
            {t("reviews.loadMore")}
          </Button>
        )}
      </div>
    </SheetShell>
  );
}
