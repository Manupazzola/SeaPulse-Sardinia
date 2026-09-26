"use client";

import { useEffect, useRef } from "react";
import { Map as MapLibreMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { WindNowState } from "@/lib/home/useWindNow";
import { HourStepper } from "./HourStepper";
import { CompassArrow } from "./CompassArrow";
import { SheetShell, SheetHeader } from "./SheetUi";

const SATELLITE_ZOOM = 16;
const SATELLITE_ATTRIBUTION = "Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community";

type Props = {
  spotName: string;
  wind: WindNowState;
  onBack: () => void;
  variant?: "sheet" | "panel";
  /** Ora scelta: sul telefono ("sheet") si cambia qui, nel riquadro, perché
   *  la pillola fluttuante coprirebbe i dati (page.tsx la nasconde). */
  hourOffset: number;
  onHourStep: (delta: number) => void;
};

export function WindCompassView({ spotName, wind, onBack, variant = "sheet", hourOffset, onHourStep }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);

  // La foto dipende solo dal punto: si ricrea se cambia lo spot o se il
  // riquadro ricompare, NON a ogni cambio d'ora (lampeggerebbe a ogni tocco).
  const lat = wind.data?.lat;
  const lng = wind.data?.lng;
  const showPhoto = !!wind.data && !wind.data.isMissing;

  useEffect(() => {
    if (!containerRef.current || lat === undefined || lng === undefined || !showPhoto || mapRef.current) return;

    mapRef.current = new MapLibreMap({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          satellite: {
            type: "raster",
            tiles: [
              "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            maxzoom: 19,
            attribution: SATELLITE_ATTRIBUTION,
          },
        },
        layers: [{ id: "satellite", type: "raster", source: "satellite" }],
      },
      center: [lng, lat],
      zoom: SATELLITE_ZOOM,
      interactive: false,
      attributionControl: { compact: true },
    });

    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [lat, lng, showPhoto]);

  return (
    <SheetShell scroll={false} variant={variant}>
      <SheetHeader title={spotName} subtitle="Vento" onBack={onBack} />

      {/* con dati già a schermo (stesso spot, altra ora) niente "Carico…": restano finché arrivano i nuovi */}
      {wind.loading && !wind.data && <p className="px-4 pb-6 text-sm text-ink-3">Carico i dati…</p>}
      {wind.error && <p className="px-4 pb-6 text-sm text-risk-red">Dati non disponibili: {wind.error}</p>}

      {!wind.error && wind.data?.isMissing && (
        <p className="mx-4 mb-4 rounded-xl border border-risk-amber/35 bg-risk-amber/10 px-4 py-3 text-sm text-ink-2">
          Dato vento non disponibile al momento.
        </p>
      )}

      {!wind.error && wind.data && !wind.data.isMissing && (
        <div className="sp-scroll min-h-0 overflow-y-auto px-4 pb-5">
          {/* vt-wind-photo: stesso view-transition-name del badge compatto
              in SpotSheet.tsx — il browser anima la miniatura che "cresce"
              fino a diventare questa foto, invece di uno switch istantaneo
              (dove supportato; altrimenti nessuna animazione, nessun errore). */}
          {/* Telefono: foto al massimo il 42% dell'altezza schermo, così la
              riga dell'ora del riquadro sotto resta visibile senza scorrere
              (su iPhone 13 a piena larghezza sforava di ~57px). */}
          <div
            className={`relative mx-auto aspect-square w-full overflow-hidden rounded-xl border border-line bg-card-2 vt-wind-photo ${
              variant === "sheet" ? "max-w-[min(100%,42dvh)]" : ""
            }`}
          >
            {/* w-full h-full, non absolute+inset-0: MapLibre forza position:relative sul
                container all'init, il che disattiva "inset" (vedi MapView.tsx). */}
            <div ref={containerRef} className="h-full w-full" />
            {wind.data.windDirectionDeg !== null && (
              <div className="pointer-events-none absolute inset-0 p-5">
                <CompassArrow directionDeg={wind.data.windDirectionDeg} overPhoto />
              </div>
            )}
          </div>

          <div className="mt-3 rounded-xl border border-line bg-card">
            <div className="flex items-end justify-between px-3 py-2.5">
              <div>
                <span className="block text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3">
                  Vento
                </span>
                <span className="mt-1.5 flex items-baseline gap-1">
                  <span className="text-[26px] font-semibold leading-none tracking-[-0.02em] text-ink">
                    {wind.data.windSpeedKt !== null ? Math.round(wind.data.windSpeedKt) : "—"}
                  </span>
                  <span className="text-[13px] leading-none text-ink-2">kt</span>
                </span>
              </div>
              <span className="tabular text-[12px] text-ink-3">
                da{" "}
                {wind.data.windDirectionDeg !== null
                  ? `${Math.round(wind.data.windDirectionDeg)}°`
                  : "—"}
              </span>
            </div>

            {variant === "sheet" && (
              <HourStepper hourOffset={hourOffset} onStep={onHourStep} className="border-t border-line px-2 py-2" />
            )}
          </div>
        </div>
      )}
    </SheetShell>
  );
}
