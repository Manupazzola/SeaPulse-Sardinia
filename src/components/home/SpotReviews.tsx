"use client";

import { useState } from "react";
import { APP_TIME_ZONE } from "@/lib/home/hourOffset";
import { CROWD_LEVEL_LABEL } from "@/lib/home/crowdLevel";
import type { ReportReason, SpotReview, SpotReviewsState } from "@/lib/home/useSpotReviews";
import { SheetShell, SheetHeader } from "./SheetUi";

const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIME_ZONE });
const dayMonth = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", timeZone: APP_TIME_ZONE });
const time = new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: APP_TIME_ZONE });

/** "oggi, 10:22" / "ieri, 10:22" / "21 set, 10:22" — in ora italiana. */
export function formatReviewDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const day = dayKey.format(date);
  const yesterday = dayKey.format(new Date(now.getTime() - 86_400_000));
  const label = day === dayKey.format(now) ? "oggi" : day === yesterday ? "ieri" : dayMonth.format(date);
  return `${label}, ${time.format(date)}`;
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

const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: "falsa", label: "Falsa o dati inventati" },
  { value: "offensiva", label: "Offensiva" },
  { value: "spam", label: "Spam" },
  { value: "altro", label: "Altro" },
];

/** "Segnala" → scelta del motivo → "Segnalata". Solo per chi ha fatto l'accesso, mai sulle proprie. */
function ReportControl({ review, onReport }: { review: SpotReview; onReport: SpotReviewsState["report"] }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (review.alreadyReported) return <span className="text-[11px] text-ink-3">Segnalata, grazie</span>;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-[11px] text-ink-3 hover:text-ink">
        Segnala
      </button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <span className="text-[11px] text-ink-3">{failed ? "Non riuscita, riprova:" : "Perché?"}</span>
      {REPORT_REASONS.map((r) => (
        <button
          key={r.value}
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const ok = await onReport(review.id, r.value);
            setBusy(false);
            setFailed(!ok);
            if (ok) setOpen(false);
          }}
          className="rounded-full border border-line px-2 py-0.5 text-[11px] text-ink-2 hover:bg-card-2 hover:text-ink disabled:opacity-50"
        >
          {r.label}
        </button>
      ))}
      <button type="button" onClick={() => setOpen(false)} className="text-[11px] text-ink-3 hover:text-ink">
        Annulla
      </button>
    </span>
  );
}

/** Le scelte rapide della recensione (0024), come piccole etichette; niente se non date. */
function ReviewFacts({ review }: { review: SpotReview }) {
  const facts = [
    review.waveLabel && `Onda ${review.waveLabel}`,
    review.windLabel && `Vento ${review.windLabel}`,
    review.seaLabel && `Mare ${review.seaLabel.toLowerCase()}`,
    review.feelingLabel && `Com'era: ${review.feelingLabel.toLowerCase()}`,
  ].filter((f): f is string => Boolean(f));
  if (facts.length === 0) return null;
  return (
    <ul className="mt-1 flex flex-wrap gap-1" aria-label="Condizioni viste">
      {facts.map((f) => (
        <li key={f} className="rounded-full bg-card-2 px-2 py-0.5 text-[11px] text-ink-2">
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
        <p className="flex flex-wrap items-baseline gap-x-1.5 text-[12px]">
          <span className="font-semibold text-ink">{review.authorName}</span>
          {review.isMine && <span className="text-[11px] text-accent-soft">(tu)</span>}
          <span className="tabular text-[11px] text-ink-3">
            {review.authorSessions} {review.authorSessions === 1 ? "sessione" : "sessioni"} ·{" "}
            {review.authorReviews} {review.authorReviews === 1 ? "recensione" : "recensioni"}
          </span>
        </p>
        {review.authorFlagged && (
          <p className="mt-0.5 text-[11px] font-medium text-risk-amber">⚠ Utente segnalato più volte</p>
        )}
        <p className="mt-0.5 text-[11px] text-ink-3">
          {formatReviewDate(review.startedAt)}
          {review.crowdLevel && ` · ${CROWD_LEVEL_LABEL[review.crowdLevel]}`}
          {review.verified && (
            <span className="text-accent-soft" title="Sessione iniziata sul posto (posizione verificata)">
              {" "}
              · ✓ sul posto
            </span>
          )}
        </p>
        <ReviewFacts review={review} />
        {review.text && <p className="mt-1 text-[13px] leading-snug text-ink-2">{review.text}</p>}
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
    <section className="rounded-xl border border-line bg-card/70 px-3 py-2.5">
      <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-3">Dal mare</h3>
      {state.loading && state.reviews.length === 0 ? (
        <p className="mt-1.5 text-[12px] text-ink-3">Carico le recensioni…</p>
      ) : state.reviews.length === 0 ? (
        <p className="mt-1.5 text-[12px] leading-snug text-ink-3">
          Ancora nessuna recensione: lasciane una quando chiudi la tua sessione qui.
        </p>
      ) : (
        <ul className="mt-2 flex flex-col gap-3">
          {state.reviews.map((r) => (
            <ReviewItem key={r.id} review={r} onReport={loggedIn ? state.report : undefined} />
          ))}
        </ul>
      )}
    </section>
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
        subtitle={`Recensioni · ${state.total} in totale`}
        onBack={onBack}
      />
      <div className="sp-scroll min-h-0 overflow-y-auto px-4 pb-4">
        {state.error && <p className="py-4 text-sm text-risk-red">Recensioni non disponibili: {state.error}</p>}
        <ul className="flex flex-col gap-4 pt-1">
          {state.reviews.map((r) => (
            <ReviewItem key={r.id} review={r} onReport={loggedIn ? state.report : undefined} />
          ))}
        </ul>
        {state.loading && <p className="py-3 text-[12px] text-ink-3">Carico…</p>}
        {state.hasMore && !state.loading && (
          <button
            type="button"
            onClick={state.loadMore}
            className="mt-4 w-full rounded-xl border border-line py-2.5 text-[13px] font-medium text-ink-2 transition-colors hover:bg-card-2 hover:text-ink"
          >
            Carica altre recensioni
          </button>
        )}
      </div>
    </SheetShell>
  );
}
