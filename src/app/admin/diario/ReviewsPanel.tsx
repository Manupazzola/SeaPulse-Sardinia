"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { MIN_SAMPLES, WIND_MODELS } from "@/lib/calibration/compare";
import {
  COLOR_COLUMNS,
  FEELINGS,
  REVIEW_WAVE_SOURCES,
  compareReviewsBySpot,
  type BandStats,
  type FeelingTable,
  type ReviewRow,
  type ReviewSpotComparison,
  type ReviewWaveSource,
} from "@/lib/calibration/reviews";
import { feelingLabel } from "@/lib/home/reviewScales";
import { Block, Table, WIND_LABEL, fmt } from "./ComparePanel";

/**
 * Calibrazione S3: le recensioni "✓ sul posto" degli utenti come seconda fonte,
 * SEPARATA dal diario dell'istruttore. Solo sessioni verificate, chiuse, ≥ 15 minuti e
 * non nascoste (filtro in calibration_reviews(), migrazione 0024). Solo informativo.
 */

const WAVE_LABEL: Record<ReviewWaveSource, string> = {
  spot: "Allo spot (app)",
  cmems: "Copernicus, largo",
  wam: "ECMWF WAM, largo",
};

function useCalibrationReviews() {
  const [rows, setRows] = useState<ReviewRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    createClient()
      .rpc("calibration_reviews")
      .then(({ data, error: rpcError }) => {
        if (cancelled) return;
        if (rpcError) setError(rpcError.message);
        else setRows(data ?? []);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return { rows, error };
}

export function ReviewsPanel({ spotName }: { spotName: Map<number, string> }) {
  const { rows, error } = useCalibrationReviews();
  const summaries = useMemo(() => compareReviewsBySpot(rows ?? []), [rows]);

  if (error) return <p className="text-sm text-risk-red-ink">Recensioni non disponibili: {error}</p>;
  if (rows === null) return <p className="text-sm text-ink-3">Carico le recensioni…</p>;
  if (summaries.length === 0) {
    return (
      <p className="rounded-xl border border-line bg-card p-4 text-sm text-ink-2">
        Nessuna recensione utile ancora. Qui entrano solo le sessioni ✓ sul posto, di almeno 15 minuti, con almeno
        una scelta rapida (onda, vento, mare o &quot;per te com&apos;era&quot;) e non nascoste dalle segnalazioni.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <details className="rounded-xl border border-line bg-card p-3 text-xs text-ink-2">
        <summary className="cursor-pointer text-sm font-medium text-ink">Come si legge</summary>
        <ul className="mt-2 list-disc space-y-1 pl-4">
          <li>
            Sono le recensioni degli utenti, <b>non</b> il tuo diario: chi scrive non è istruttore e l&apos;onda è a
            fasce larghe (piatto = fino a 0,25 m). Valgono come conferma, non come misura.
          </li>
          <li>
            <b>Onda</b> e <b>vento</b>: quante volte il modello, all&apos;ora d&apos;ingresso in acqua, cade nella
            fascia detta dall&apos;utente; lo scarto è la distanza dalla fascia (+ il modello dice di più).
          </li>
          <li>
            <b>Per te com&apos;era?</b> incrociato col semaforo del modello: un &quot;troppo&quot; con semaforo verde
            è il caso da guardare. Non viene tradotto in un colore.
          </li>
          <li>Il &quot;migliore&quot; compare solo con almeno {MIN_SAMPLES} recensioni utili.</li>
        </ul>
      </details>
      {summaries.map((s) => (
        <ReviewSpotCard
          key={s.spotId ?? "tutti"}
          s={s}
          title={s.spotId === null ? "Tutti gli spot" : (spotName.get(s.spotId) ?? `Spot ${s.spotId}`)}
        />
      ))}
    </div>
  );
}

function bandRow(label: string, b: BandStats, digits: number): string[] {
  return [label, String(b.n), b.n === 0 ? "—" : String(b.inside), String(b.above), String(b.below), fmt(b.bias, digits, true)];
}

function ReviewSpotCard({ s, title }: { s: ReviewSpotComparison; title: string }) {
  return (
    <section className="rounded-xl border border-line bg-card p-3 text-sm">
      <h3 className="mb-3 flex items-baseline justify-between gap-2">
        <span className="font-semibold">{title}</span>
        <span className="text-xs text-ink-3">
          {s.n} {s.n === 1 ? "recensione" : "recensioni"}
          {s.n < MIN_SAMPLES && <span className="text-risk-amber-ink"> · pochi dati</span>}
        </span>
      </h3>

      <Block title="Per te com'era? × semaforo del modello">
        <FeelingGrid label="Beginner" t={s.feeling.beginner} />
        <FeelingGrid label="Surfer" t={s.feeling.surfer} />
      </Block>

      <Block title="Onda">
        <Table
          head={["", "n", "in fascia", "sopra", "sotto", "scarto m"]}
          rows={REVIEW_WAVE_SOURCES.map((src) => bandRow(WAVE_LABEL[src], s.wave[src], 2))}
        />
      </Block>

      <Block title="Vento" best={s.bestWind ? `ci prende di più: ${WIND_LABEL[s.bestWind]}` : undefined}>
        <Table
          head={["", "n", "in fascia", "sopra", "sotto", "scarto kt"]}
          rows={WIND_MODELS.map((m) => bandRow(WIND_LABEL[m], s.wind[m], 1))}
        />
      </Block>
    </section>
  );
}

const COLOR_HEAD: Record<(typeof COLOR_COLUMNS)[number], string> = {
  verde: "verde",
  giallo: "giallo",
  rosso: "rosso",
  manca: "senza dato",
};

function FeelingGrid({ label, t }: { label: string; t: FeelingTable }) {
  const total = FEELINGS.reduce((a, f) => a + COLOR_COLUMNS.reduce((b, c) => b + t[f][c], 0), 0);
  if (total === 0) return <p className="text-xs text-ink-3">{label}: nessuna risposta.</p>;
  return (
    <div className="mb-2">
      <p className="text-xs text-ink">{label}</p>
      <Table
        head={["", ...COLOR_COLUMNS.map((c) => COLOR_HEAD[c])]}
        rows={FEELINGS.map((f) => [
          feelingLabel(f) ?? f,
          ...COLOR_COLUMNS.map((c) => {
            const v = t[f][c];
            return f === "troppo" && c === "verde" && v > 0 ? `${v} !` : String(v);
          }),
        ])}
      />
    </div>
  );
}
