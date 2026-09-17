"use client";

import { useEffect, useState } from "react";
import type { SpotDetailState } from "@/lib/home/useSpotDetail";
import { useHourlySpotDetail } from "@/lib/home/useHourlySpotDetail";
import { useWindNow } from "@/lib/home/useWindNow";
import { useBestWindow } from "@/lib/home/useBestWindow";
import type { SurfLevel } from "@/lib/home/surfLevel";
import { nextUpdateAt, formatCountdown } from "@/lib/home/nextUpdate";
import { isHeavyEnergy } from "@/lib/engine/energy";
import type { RiskColor, SeaCondition } from "@/lib/supabase/enums";
import type { ForecastReliability } from "@/lib/engine/reliability";
import { HourlyDetailView } from "./HourlyDetailView";
import { WindCompassView } from "./WindCompassView";
import { CompassArrow } from "./CompassArrow";
import { BestWindowCard } from "./BestWindowCard";

type SheetView = "main" | "hourly" | "satellite";

const SEMAFORO: Record<RiskColor, { bg: string; symbol: string; label: string }> = {
  verde: { bg: "#22c55e", symbol: "✓", label: "Verde" },
  giallo: { bg: "#eab308", symbol: "!", label: "Giallo" },
  rosso: { bg: "#ef4444", symbol: "✕", label: "Rosso" },
};

const SEA_CONDITION_LABEL: Record<SeaCondition, string> = {
  vetroso: "Vetroso",
  organizzato: "Organizzato",
  parzialmente_organizzato: "Parzialmente organizzato",
  mosso: "Mosso",
  disordinato: "Disordinato",
};

const RELIABILITY_DOTS: Record<ForecastReliability, number> = { alta: 3, media: 2, bassa: 1 };
const RELIABILITY_LABEL: Record<ForecastReliability, string> = {
  alta: "Affidabilità alta",
  media: "Affidabilità media",
  bassa: "Affidabilità bassa",
};

type Props = {
  spotId: number;
  spotName: string;
  detail: SpotDetailState;
  level: SurfLevel;
  onLevelChange: (level: SurfLevel) => void;
  onClose: () => void;
};

export function SpotSheet({ spotId, spotName, detail, level, onLevelChange, onClose }: Props) {
  const [countdown, setCountdown] = useState("");
  const [view, setView] = useState<SheetView>("main");
  const hourlyDetail = useHourlySpotDetail(view === "hourly" ? spotId : null, level);
  // sempre attivo (non solo per la vista satellitare): alimenta anche il badge
  // bussola compatto sempre visibile nella scheda principale.
  const windNow = useWindNow(spotId);
  const bestWindow = useBestWindow(spotId, level);

  useEffect(() => {
    const update = () => setCountdown(formatCountdown(nextUpdateAt()));
    update();
    const id = setInterval(update, 30_000);
    return () => clearInterval(id);
  }, []);

  const { data, loading, error } = detail;

  if (view === "hourly") {
    return <HourlyDetailView spotName={spotName} detail={hourlyDetail} onBack={() => setView("main")} />;
  }
  if (view === "satellite") {
    return <WindCompassView spotName={spotName} wind={windNow} onBack={() => setView("main")} />;
  }

  return (
    <div className="absolute inset-x-0 bottom-0 z-20 rounded-t-2xl bg-white shadow-[0_-4px_20px_rgba(0,0,0,0.15)] max-h-[70vh] overflow-y-auto">
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <h2 className="text-lg font-semibold">{spotName}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi scheda spot"
          className="text-neutral-400 text-xl leading-none px-2"
        >
          ×
        </button>
      </div>

      <div className="flex gap-2 px-4 pb-3">
        {(["principiante", "praticante"] as const).map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => onLevelChange(l)}
            aria-pressed={level === l}
            className={`text-xs px-3 py-1 rounded-full ${
              level === l ? "bg-neutral-900 text-white" : "bg-neutral-100 text-neutral-600"
            }`}
          >
            {l === "principiante" ? "Principiante" : "Praticante"}
          </button>
        ))}
      </div>

      {loading && <p className="px-4 pb-4 text-sm text-neutral-400">Carico i dati…</p>}
      {error && <p className="px-4 pb-4 text-sm text-red-600">Dati non disponibili: {error}</p>}

      {!loading && !error && data && data.isMissing && (
        <p className="px-4 pb-4 text-sm text-amber-700 bg-amber-50 mx-4 rounded-lg py-2">
          Dato non disponibile per quest&apos;ora.
        </p>
      )}

      {!loading && !error && data && !data.isMissing && (
        <div className="px-4 pb-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            {data.riskColor && (
              <div className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0"
                  style={{ backgroundColor: SEMAFORO[data.riskColor].bg }}
                >
                  {SEMAFORO[data.riskColor].symbol}
                </span>
                <span className="text-sm font-medium">{SEMAFORO[data.riskColor].label}</span>
                {data.vetoTriggered && (
                  <span className="text-xs text-red-600">— onda pericolosa</span>
                )}
              </div>
            )}

            {windNow.data && !windNow.data.isMissing && windNow.data.windDirectionDeg !== null && (
              <div className="shrink-0 w-14 h-14" title="Vento in tempo reale">
                <CompassArrow directionDeg={windNow.data.windDirectionDeg} />
              </div>
            )}
          </div>

          {data.summaryPhrase && <p className="text-sm text-neutral-700">{data.summaryPhrase}</p>}

          <dl className="grid grid-cols-2 gap-3 text-sm">
            <Metric
              label="Vento"
              value={
                data.windSpeedKt !== null
                  ? `${Math.round(data.windSpeedKt)}kt ${data.windClassification ?? ""}`
                  : "—"
              }
            />
            <Metric
              label="Onda / Periodo"
              value={
                data.waveHeightM !== null
                  ? `${data.waveHeightM.toFixed(1)}m / ${data.periodS !== null ? data.periodS.toFixed(0) : "—"}s`
                  : "—"
              }
            />
            <Metric
              label="Energia"
              value={
                data.energyKj !== null
                  ? `${Math.round(data.energyKj)}kJ${isHeavyEnergy(data.energyKj) ? " ⚠️" : ""}`
                  : "—"
              }
            />
            <Metric
              label="Temperatura acqua"
              value={data.waterTempC !== null ? `${data.waterTempC.toFixed(0)}°C` : "—"}
            />
          </dl>

          {data.seaCondition && (
            <div className="rounded-lg bg-neutral-50 px-3 py-2 text-sm">
              <span className="text-neutral-500">Condizione mare: </span>
              <span className="font-medium">{SEA_CONDITION_LABEL[data.seaCondition]}</span>
            </div>
          )}

          {data.wetsuit && (
            <div className="text-sm text-neutral-600">
              Muta consigliata: <span className="font-medium">{wetsuitLabel(data.wetsuit)}</span>
            </div>
          )}

          <BestWindowCard state={bestWindow} />

          <button
            type="button"
            onClick={() => setView("hourly")}
            className="text-sm text-left text-neutral-700 bg-neutral-50 rounded-lg px-3 py-2 flex items-center justify-between"
          >
            <span>Dettaglio orario (ogni 3h)</span>
            <span aria-hidden>→</span>
          </button>

          <button
            type="button"
            onClick={() => setView("satellite")}
            className="text-sm text-left text-neutral-700 bg-neutral-50 rounded-lg px-3 py-2 flex items-center justify-between"
          >
            <span>Vista satellitare</span>
            <span aria-hidden>→</span>
          </button>

          <div className="flex items-center justify-between text-xs text-neutral-500 pt-1 border-t border-neutral-100">
            <span aria-label={RELIABILITY_LABEL[data.reliability]}>
              Affidabilità {"●".repeat(RELIABILITY_DOTS[data.reliability])}
              {"○".repeat(3 - RELIABILITY_DOTS[data.reliability])}
            </span>
            <span>Prossimo aggiornamento tra {countdown}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-neutral-400">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

function wetsuitLabel(w: string): string {
  switch (w) {
    case "lycra":
      return "Lycra";
    case "shorty_1_5mm":
      return "Shorty 1,5mm";
    case "wetsuit_3_2mm":
      return "3/2mm";
    case "wetsuit_4_3mm":
      return "4/3mm";
    default:
      return w;
  }
}
