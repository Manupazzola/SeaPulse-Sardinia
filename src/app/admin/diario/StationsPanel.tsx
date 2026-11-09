"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  LEAD_BINS,
  MODEL_LABEL,
  QUANTITIES,
  stationsWithData,
  summaryFor,
  type ErrorSummaryRow,
} from "@/lib/verification/summary";
import { Block, Table, fmt } from "./ComparePanel";

/**
 * S5 calibrazione automatica: errori della previsione contro osservazioni vere, calcolati
 * ogni giro dalla pipeline (scripts/forecast/verify.mts, tabella forecast_errors, 0025).
 * Vento: METAR degli aeroporti; onde: boa Copernicus di Bonifacio. Solo informativo.
 */

const PERIODS = [
  { days: 7, label: "7 giorni" },
  { days: 30, label: "30 giorni" },
  { days: null, label: "Tutto" },
] as const;

/** Sotto questo vento osservato la direzione non conta (scelta di presentazione, modificabile). */
const MIN_DIR_KT = 5;

function useErrorSummary(days: number | null) {
  const [state, setState] = useState<{ days: number | null; rows: ErrorSummaryRow[] | null; error: string | null }>({
    days,
    rows: null,
    error: null,
  });
  useEffect(() => {
    let cancelled = false;
    createClient()
      .rpc("forecast_error_summary", { p_days: days, p_min_dir_kt: MIN_DIR_KT })
      .then(({ data, error }) => {
        if (cancelled) return;
        setState({ days, rows: error ? null : (data ?? []), error: error?.message ?? null });
      });
    return () => {
      cancelled = true;
    };
  }, [days]);
  return state.days === days ? state : { rows: null, error: null };
}

export function StationsPanel() {
  const [days, setDays] = useState<number | null>(30);
  const [leadBin, setLeadBin] = useState<number>(0);
  const { rows, error } = useErrorSummary(days);
  const stations = rows ? stationsWithData(rows) : [];

  return (
    <div className="space-y-4">
      <details className="rounded-xl border border-line bg-card p-3 text-xs text-ink-2">
        <summary className="cursor-pointer text-sm font-medium text-ink">Come si legge</summary>
        <ul className="mt-2 list-disc space-y-1 pl-4">
          <li>
            Ogni giro della pipeline confronta le previsioni dei giri precedenti con quello che è stato misurato:{" "}
            <b>vento</b> dai METAR degli aeroporti (media di 10 minuti), <b>onde</b> dalla boa di Bonifacio
            (Copernicus). Un aeroporto non è uno spot: dice come va il modello nella zona.
          </li>
          <li>
            <b>Medio</b>: + il modello dice di più del vero, − di meno. <b>Assoluto</b>: di quanto sbaglia in media,
            in qualunque verso. <b>Ore</b>: quante ore confrontate.
          </li>
          <li>
            <b>Anticipo</b>: quanto prima del momento è stata fatta la previsione. La direzione conta solo con vento
            misurato da {MIN_DIR_KT} nodi in su.
          </li>
          <li>Solo informativo: semafori e soglie non cambiano.</li>
        </ul>
      </details>

      <Chips label="Periodo">
        {PERIODS.map((p) => (
          <Pill key={p.label} active={days === p.days} onClick={() => setDays(p.days)}>
            {p.label}
          </Pill>
        ))}
      </Chips>
      <Chips label="Anticipo">
        {LEAD_BINS.map((b) => (
          <Pill key={b.bin} active={leadBin === b.bin} onClick={() => setLeadBin(b.bin)}>
            {b.label}
          </Pill>
        ))}
      </Chips>

      {error && <p className="text-sm text-risk-red-ink">Errori di previsione non disponibili: {error}</p>}
      {!error && rows === null && <p className="text-sm text-ink-3">Carico gli errori di previsione…</p>}
      {rows !== null && stations.length === 0 && (
        <p className="rounded-xl border border-line bg-card p-4 text-sm text-ink-2">
          Nessun confronto ancora in questo periodo. Le righe arrivano dal giro della pipeline dopo quello che ha fatto
          la previsione (due giri al giorno).
        </p>
      )}
      {rows !== null &&
        stations.map((s) => (
          <section key={s.code} className="rounded-xl border border-line bg-card p-3 text-sm">
            <h3 className="mb-3 flex items-baseline justify-between gap-2">
              <span className="font-semibold">{s.name}</span>
              <span className="text-xs text-ink-3">{s.kind === "wind" ? `METAR ${s.code}` : `boa ${s.code}`}</span>
            </h3>
            {QUANTITIES[s.kind].map((q) => (
              <Block key={q.quantity} title={`${q.title} (${q.unit})`}>
                <Table
                  head={["", "ore", "medio", "assoluto"]}
                  rows={summaryFor(rows, s.code, leadBin, q.quantity, q.models).map((c) => [
                    MODEL_LABEL[c.model] ?? c.model,
                    String(c.n),
                    fmt(c.bias, q.digits, true),
                    fmt(c.mae, q.digits),
                  ])}
                />
              </Block>
            ))}
          </section>
        ))}
    </div>
  );
}

function Chips({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-16 text-xs text-ink-3">{label}</span>
      {children}
    </div>
  );
}

function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-9 rounded-full border px-3 text-xs font-medium ${
        active ? "border-accent bg-accent text-on-accent" : "border-line bg-card text-ink"
      }`}
    >
      {children}
    </button>
  );
}
