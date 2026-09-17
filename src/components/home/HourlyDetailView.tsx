"use client";

import type { HourlySpotDetailState, Trend } from "@/lib/home/useHourlySpotDetail";
import { formatHourLabel } from "@/lib/home/hourOffset";
import type { RiskColor } from "@/lib/supabase/enums";

const SEMAFORO_BG: Record<RiskColor, string> = {
  verde: "#22c55e",
  giallo: "#eab308",
  rosso: "#ef4444",
};

const TREND_ARROW: Record<NonNullable<Trend>, string> = {
  crescita: "↑",
  calo: "↓",
  stabile: "→",
};

type Props = {
  spotName: string;
  detail: HourlySpotDetailState;
  onBack: () => void;
};

export function HourlyDetailView({ spotName, detail, onBack }: Props) {
  return (
    <div className="absolute inset-x-0 bottom-0 z-20 rounded-t-2xl bg-white shadow-[0_-4px_20px_rgba(0,0,0,0.15)] max-h-[70vh] flex flex-col">
      <div className="flex items-center gap-2 px-4 pt-4 pb-2 shrink-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Torna alla scheda spot"
          className="text-neutral-500 text-lg leading-none px-1"
        >
          ←
        </button>
        <h2 className="text-base font-semibold">{spotName} — dettaglio orario</h2>
      </div>

      {detail.loading && <p className="px-4 pb-4 text-sm text-neutral-400">Carico i dati…</p>}
      {detail.error && (
        <p className="px-4 pb-4 text-sm text-red-600">Dati non disponibili: {detail.error}</p>
      )}

      {!detail.loading && !detail.error && (
        <div className="overflow-y-auto px-2 pb-4">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-neutral-400 text-left">
                <th className="font-normal px-2 py-1">Ora</th>
                <th className="font-normal px-2 py-1"> </th>
                <th className="font-normal px-2 py-1">Onda</th>
                <th className="font-normal px-2 py-1">Periodo</th>
                <th className="font-normal px-2 py-1">Vento</th>
              </tr>
            </thead>
            <tbody>
              {detail.points.map((p) => (
                <tr key={p.hourOffset} className="border-t border-neutral-100">
                  <td className="px-2 py-2 whitespace-nowrap">{formatHourLabel(p.hourOffset)}</td>
                  <td className="px-2 py-2">
                    {p.color && (
                      <span
                        aria-hidden
                        className="inline-block w-3 h-3 rounded-full"
                        style={{ backgroundColor: SEMAFORO_BG[p.color] }}
                      />
                    )}
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap">
                    {p.waveHeightM !== null ? (
                      <>
                        {p.waveHeightM.toFixed(1)}m{" "}
                        {p.trend && p.trend !== "stabile" && (
                          <span
                            aria-label={p.trend === "crescita" ? "in crescita" : "in calo"}
                            className={p.trend === "crescita" ? "text-emerald-600" : "text-red-500"}
                          >
                            {TREND_ARROW[p.trend]}
                          </span>
                        )}
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap">
                    {p.periodS !== null ? `${p.periodS.toFixed(0)}s` : "—"}
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap">
                    {p.windSpeedKt !== null
                      ? `${Math.round(p.windSpeedKt)}kt ${p.windClassification ?? ""}`
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
