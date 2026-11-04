"use client";

import { useEffect, useState } from "react";
import { MIN_SESSION_MINUTES, type ActiveSession, type SessionReview } from "@/lib/home/useSession";
import type { CrowdLevel } from "@/lib/supabase/enums";
import { CROWD_LEVEL_LABEL } from "@/lib/home/crowdLevel";
import type { SeaQuality, WindBand } from "@/lib/calibration/calibration";
import {
  REVIEW_FEELINGS,
  REVIEW_SEA_QUALITY,
  REVIEW_WAVE_BANDS,
  REVIEW_WIND_BANDS,
  type ReviewFeeling,
  type ReviewWaveBand,
} from "@/lib/home/reviewScales";

function elapsedMinutes(startedAt: string): number {
  return Math.max(0, (Date.now() - new Date(startedAt).getTime()) / 60_000);
}

function formatElapsed(minutes: number): string {
  const total = Math.floor(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h}h ${m}min` : `${m}min`;
}

type Props = {
  session: ActiveSession;
  onEnd: (review?: SessionReview) => Promise<void>;
};

/**
 * Pillola "sessione in corso", stesso linguaggio delle altre pillole
 * fluttuanti (slider orario, toggle vento/onde): compatta di default, un tap
 * la apre per chiudere la sessione con una recensione facoltativa. Un solo
 * bottone "Chiudi sessione" — se i campi sono vuoti si chiude senza
 * recensione, altrimenti la recensione è salvata insieme alla chiusura.
 *
 * Sotto MIN_SESSION_MINUTES niente form: chiudere una sessione aperta da
 * pochi minuti (tap per sbaglio, ripensamento) non deve chiedere nulla —
 * richiesta esplicita dell'utente. useSession.ts la cancella del tutto in
 * quel caso, quindi qui basta non mostrare campi che tanto non verrebbero
 * salvati.
 */
export function SessionPill({ session, onEnd }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [minutes, setMinutes] = useState(() => elapsedMinutes(session.startedAt));
  const [conditions, setConditions] = useState("");
  const [crowd, setCrowd] = useState<CrowdLevel | null>(null);
  const [waveBand, setWaveBand] = useState<ReviewWaveBand | null>(null);
  const [windBand, setWindBand] = useState<WindBand | null>(null);
  const [seaQuality, setSeaQuality] = useState<SeaQuality | null>(null);
  const [feeling, setFeeling] = useState<ReviewFeeling | null>(null);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setMinutes(elapsedMinutes(session.startedAt)), 30_000);
    return () => clearInterval(id);
  }, [session.startedAt]);

  const canReview = minutes >= MIN_SESSION_MINUTES;
  const elapsed = formatElapsed(minutes);

  const handleClose = async () => {
    setClosing(true);
    await onEnd(
      canReview
        ? {
            perceivedConditions: conditions || undefined,
            crowdLevel: crowd ?? undefined,
            waveBand: waveBand ?? undefined,
            windBand: windBand ?? undefined,
            seaQuality: seaQuality ?? undefined,
            feeling: feeling ?? undefined,
          }
        : undefined,
    );
    setClosing(false);
  };

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="flex items-center gap-2 rounded-full border border-line bg-panel/92 px-3.5 py-2.5 text-[12px] font-medium text-ink shadow-[var(--sp-shadow-float)] backdrop-blur"
      >
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-risk-green opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-risk-green" />
        </span>
        In acqua da {elapsed}
      </button>
    );
  }

  return (
    <div className="w-[min(88vw,300px)] rounded-2xl border border-line bg-panel/95 p-3.5 shadow-[var(--sp-shadow-float)] backdrop-blur">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-ink">{session.spotName}</p>
          <p className="text-[11px] text-ink-3">In acqua da {elapsed}</p>
        </div>
        <button
          type="button"
          onClick={() => setExpanded(false)}
          aria-label="Richiudi"
          className="shrink-0 text-ink-3 transition-colors hover:text-ink"
        >
          <CloseIcon />
        </button>
      </div>

      {canReview ? (
        <div className="mt-3 flex max-h-[min(60vh,460px)] flex-col gap-2.5 overflow-y-auto pr-0.5">
          <p className="text-[11px] leading-snug text-ink-3">
            Tutto facoltativo: un tocco per riga. Le tue risposte aiutano a capire se la previsione ci prende.
          </p>
          <ChipGroup label="Onda" options={REVIEW_WAVE_BANDS} value={waveBand} onChange={setWaveBand} />
          <ChipGroup label="Vento" options={REVIEW_WIND_BANDS} value={windBand} onChange={setWindBand} />
          <ChipGroup label="Mare" options={REVIEW_SEA_QUALITY} value={seaQuality} onChange={setSeaQuality} />
          <ChipGroup label="Per te com'era?" options={REVIEW_FEELINGS} value={feeling} onChange={setFeeling} />

          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-ink-3">
              Condizioni percepite (facoltativo)
            </span>
            <input
              type="text"
              value={conditions}
              onChange={(e) => setConditions(e.target.value)}
              placeholder="es. onda pulita, poco vento"
              className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[12px] text-ink outline-none transition-shadow focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
          </label>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-ink-3">
              Affollamento (facoltativo)
            </span>
            <div className="flex gap-1 rounded-lg bg-card p-1">
              {(Object.keys(CROWD_LEVEL_LABEL) as CrowdLevel[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCrowd((current) => (current === c ? null : c))}
                  aria-pressed={crowd === c}
                  className={`flex-1 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors ${
                    crowd === c ? "bg-line text-ink" : "text-ink-2 hover:text-ink"
                  }`}
                >
                  {CROWD_LEVEL_LABEL[c]}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-[12px] leading-snug text-ink-3">
          Tra {Math.ceil(MIN_SESSION_MINUTES - minutes)} min puoi lasciare una recensione veloce.
          Chiudendo ora la sessione non viene salvata.
        </p>
      )}

      <button
        type="button"
        onClick={handleClose}
        disabled={closing}
        className="mt-3.5 w-full rounded-lg bg-data py-2.5 text-[13px] font-semibold text-on-accent transition-colors hover:bg-accent-soft disabled:opacity-50"
      >
        {closing ? "Un attimo…" : canReview ? "Chiudi sessione" : "Annulla sessione"}
      </button>
    </div>
  );
}

/** Una riga di scelte rapide: un tocco sceglie, un secondo tocco sulla stessa toglie. */
function ChipGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { code: T; label: string }[];
  value: T | null;
  onChange: (v: T | null) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-ink-3">{label}</span>
      <div className="flex flex-wrap gap-1">
        {options.map((o) => (
          <button
            key={o.code}
            type="button"
            onClick={() => onChange(value === o.code ? null : o.code)}
            aria-pressed={value === o.code}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              value === o.code
                ? "border-accent bg-line text-ink"
                : "border-line text-ink-2 hover:text-ink"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}
