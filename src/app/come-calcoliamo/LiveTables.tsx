"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPublicClient } from "@/lib/supabase/publicClient";
import type { RiskColor } from "@/lib/supabase/enums";
import { BOTTOM_MULTIPLIERS } from "@/lib/engine/bottomMultiplier";
import { DEFAULT_WIND_SEA_EXPOSURE, WIND_SEA_EXPOSURE_BY_SLUG } from "@/lib/engine/windSea";
import { bandRange, boundariesGoUp, directionText, fmt, percent, sectorText, sortBands } from "@/lib/method/bandText";

/**
 * Soglie, pesi e spot letti dal DB, gli stessi che usa il motore (thresholds,
 * risk_weights, spots): la pagina non ricopia numeri. Se la lettura fallisce si
 * vede "non disponibile", mai valori di ripiego.
 */

type Band = {
  level_code: string | null;
  variable_code: string;
  color: RiskColor;
  min_value: number | null;
  min_inclusive: boolean;
  max_value: number | null;
  max_inclusive: boolean;
  is_veto: boolean;
};
type Weight = { variable_code: string; weight: number };
type Spot = {
  name: string;
  slug: string;
  bearing_deg: number;
  swell_window_min_deg: number;
  swell_window_max_deg: number;
  bottom_type: string;
  has_asinara_shielding: boolean;
  has_swell_coverage: boolean;
};

type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ok"; bands: Band[]; weights: Weight[]; spots: Spot[] };

const RISK_VAR: Record<RiskColor, string> = {
  verde: "var(--color-risk-green)",
  giallo: "var(--color-risk-amber)",
  rosso: "var(--color-risk-red)",
};
const RISK_LABEL: Record<RiskColor, string> = { verde: "Verde", giallo: "Giallo", rosso: "Rosso" };

const WEIGHT_LABEL: Record<string, string> = {
  vento: "Vento",
  onda: "Altezza dell'onda",
  qualita_onda: "Pulizia dell'onda",
  periodo: "Periodo",
};

/** Una sola lettura per pagina, condivisa dalle tre tabelle; un errore si riprova al prossimo montaggio. */
let pending: Promise<State> | null = null;

function loadLiveData(): Promise<State> {
  if (!pending) {
    pending = fetchLiveData().then((s) => {
      if (s.status === "error") pending = null;
      return s;
    });
  }
  return pending;
}

async function fetchLiveData(): Promise<State> {
  const supabase = createPublicClient();
  const [b, w, s, c] = await Promise.all([
        supabase
          .from("thresholds")
          .select("level_code, variable_code, color, min_value, min_inclusive, max_value, max_inclusive, is_veto")
          .eq("sport_id", "surf"),
        supabase.from("risk_weights").select("variable_code, weight").eq("sport_id", "surf"),
        supabase
          .from("spots")
          .select(
            "name, slug, bearing_deg, swell_window_min_deg, swell_window_max_deg, bottom_type, has_asinara_shielding",
          )
          .eq("visibility", "pubblico")
          .order("name"),
        // solo quali spot hanno la copertura: i 72 fattori per spot qui non servono
        supabase.from("spots").select("slug").not("swell_coverage", "is", null),
  ]);
  if (b.error || w.error || s.error || c.error || !b.data?.length || !w.data?.length) return { status: "error" };
  const covered = new Set((c.data ?? []).map((r) => r.slug));
  const spots = (s.data ?? []).map((r) => ({ ...r, has_swell_coverage: covered.has(r.slug) }));
  return { status: "ok", bands: b.data as Band[], weights: w.data, spots };
}

function useLiveData(): State {
  const [state, setState] = useState<State>({ status: "loading" });
  useEffect(() => {
    let cancelled = false;
    loadLiveData().then((s) => {
      if (!cancelled) setState(s);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}

function Unavailable({ loading }: { loading: boolean }) {
  return (
    <p className="rounded-xl border border-line bg-card p-3 text-sm text-ink-3">
      {loading ? "Carico i valori in uso…" : "Valori non disponibili in questo momento: riprova più tardi."}
    </p>
  );
}

function Swatch({ color }: { color: RiskColor }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-medium">
      <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: RISK_VAR[color] }} />
      {RISK_LABEL[color]}
    </span>
  );
}

function BandList({ bands, unit }: { bands: Band[]; unit: string }) {
  if (bands.length === 0) return <p className="text-sm text-ink-3">—</p>;
  return (
    <ul className="space-y-1 text-sm">
      {sortBands(bands.map((b) => ({ ...b, minValue: b.min_value }))).map((b, i) => (
        <li key={i} className="flex flex-wrap items-baseline gap-x-2">
          <span className="w-16 shrink-0">
            <Swatch color={b.color} />
          </span>
          <span className="text-ink-2">
            {bandRange(
              { minValue: b.min_value, minInclusive: b.min_inclusive, maxValue: b.max_value, maxInclusive: b.max_inclusive },
              unit,
            )}
          </span>
          {b.is_veto && (
            <span className="rounded-md bg-risk-red/15 px-1.5 py-0.5 text-[11px] font-medium text-risk-red-ink">
              veto: rosso comunque
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-card p-3">
      <h4 className="mb-2 text-sm font-semibold text-ink">{title}</h4>
      {children}
    </div>
  );
}

const asBoundaries = (bands: Band[]) =>
  bands.map((b) => ({
    minValue: b.min_value,
    minInclusive: b.min_inclusive,
    maxValue: b.max_value,
    maxInclusive: b.max_inclusive,
  }));

/** Pesi delle quattro variabili nel punteggio. */
export function WeightsTable() {
  const state = useLiveData();
  if (state.status !== "ok") return <Unavailable loading={state.status === "loading"} />;
  const order = ["vento", "onda", "qualita_onda", "periodo"];
  const weights = [...state.weights].sort((a, b) => order.indexOf(a.variable_code) - order.indexOf(b.variable_code));
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {weights.map((w) => (
        <li key={w.variable_code} className="rounded-xl border border-line bg-card p-3">
          <p className="text-xs text-ink-3">{WEIGHT_LABEL[w.variable_code] ?? w.variable_code}</p>
          <p className="text-xl font-semibold tabular-nums text-ink">{percent(w.weight)}</p>
        </li>
      ))}
    </ul>
  );
}

/** Tutte le soglie del surf, così come sono nel DB. */
export function ThresholdTables() {
  const state = useLiveData();
  if (state.status !== "ok") return <Unavailable loading={state.status === "loading"} />;
  const of = (variable: string, level: string | null = null) =>
    state.bands.filter((b) => b.variable_code === variable && b.level_code === level);
  const all = asBoundaries(state.bands);

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Card title="Onda · Beginner">
          <BandList bands={of("onda", "principiante")} unit="m" />
        </Card>
        <Card title="Onda · Surfer">
          <BandList bands={of("onda", "praticante")} unit="m" />
        </Card>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Card title="Vento onshore (dal mare)">
          <BandList bands={of("vento_onshore")} unit="kt" />
        </Card>
        <Card title="Vento cross-shore (di lato)">
          <BandList bands={of("vento_crossshore")} unit="kt" />
        </Card>
        <Card title="Vento offshore (da terra)">
          <BandList bands={of("vento_offshore")} unit="kt" />
        </Card>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Card title="Periodo dello swell">
          <BandList bands={of("periodo")} unit="s" />
        </Card>
        <Card title="Pulizia: mare di vento ÷ swell">
          <BandList bands={of("qualita_onda")} unit="" />
        </Card>
      </div>
      <p className="text-xs text-ink-3">
        Vento e pulizia valgono uguale per Beginner e Surfer; cambia solo l&apos;onda.
        {boundariesGoUp(all) && " Un valore esattamente sul confine va nella fascia più alta."}
      </p>
    </div>
  );
}

/** Spot pubblici con orientamento, finestra dello swell e fondale. */
export function SpotTable() {
  const state = useLiveData();
  if (state.status !== "ok") return <Unavailable loading={state.status === "loading"} />;
  if (state.spots.length === 0) return <p className="text-sm text-ink-3">—</p>;
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead className="text-xs text-ink-3">
          <tr className="border-b border-line">
            <th className="py-2 pr-3 font-medium">Spot</th>
            <th className="py-2 pr-3 font-medium">Guarda verso</th>
            <th className="py-2 pr-3 font-medium">Swell che entra</th>
            <th className="py-2 pr-3 font-medium">Fondale</th>
            <th className="py-2 font-medium">Correzioni</th>
          </tr>
        </thead>
        <tbody>
          {state.spots.map((s) => {
            const mult = BOTTOM_MULTIPLIERS[s.bottom_type.trim().toLowerCase()];
            // Solo le quote tarate diverse da quella di partenza (che vale per tutti).
            const ws = WIND_SEA_EXPOSURE_BY_SLUG[s.slug];
            const windSea = ws !== undefined && ws !== DEFAULT_WIND_SEA_EXPOSURE ? ws : null;
            const notes = [
              s.has_swell_coverage ? "copertura per direzione" : s.has_asinara_shielding ? "schermatura Asinara" : null,
              windSea ? `mare di vento ${percent(windSea)}` : null,
            ].filter(Boolean);
            return (
              <tr key={s.slug} className="border-b border-line/60 align-top">
                <td className="py-2 pr-3 font-medium text-ink">{s.name}</td>
                <td className="whitespace-nowrap py-2 pr-3 tabular-nums text-ink-2">{directionText(s.bearing_deg)}</td>
                <td className="py-2 pr-3 tabular-nums text-ink-2">
                  {sectorText(s.swell_window_min_deg, s.swell_window_max_deg)}
                </td>
                <td className="py-2 pr-3 text-ink-2">
                  {s.bottom_type}
                  {mult !== undefined && <span className="text-ink-3"> · ×{fmt(mult)}</span>}
                </td>
                <td className="py-2 text-ink-2">{notes.length ? notes.join(", ") : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
