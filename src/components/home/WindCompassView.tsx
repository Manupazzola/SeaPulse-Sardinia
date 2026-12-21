"use client";

import { useEffect, useRef } from "react";
import { Map as MapLibreMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { WindNowState } from "@/lib/home/useWindNow";
import { HourStepper } from "./HourStepper";
import { PHOTO_STYLE } from "@/lib/home/basemap";
import { CompassArrow } from "./CompassArrow";
import { SheetShell, SheetHeader } from "./SheetUi";
import { LoadError } from "@/components/ui/Notice";
import { t } from "@/lib/i18n/t";

const SATELLITE_ZOOM = 16;

type Props = {
  spotName: string;
  wind: WindNowState;
  onBack: () => void;
  variant?: "sheet" | "panel";
  /** Ora scelta: sul telefono ("sheet") si cambia qui, nel riquadro, perché
   *  la pillola fluttuante coprirebbe i dati (page.tsx la nasconde). */
  hourOffset: number;
  onHourStep: (delta: number) => void;
  onHourChange: (hourOffset: number) => void;
};

export function WindCompassView({ spotName, wind, onBack, variant = "sheet", hourOffset, onHourStep, onHourChange }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);

  // La foto dipende solo dal punto: si ricrea se cambia lo spot o se il
  // riquadro ricompare, NON a ogni cambio d'ora (lampeggerebbe a ogni tocco).
  const lat = wind.data?.lat;
  const lng = wind.data?.lng;
  const showPhoto = !!wind.data && !wind.data.isMissing;

  useEffect(() => {
    if (!containerRef.current || lat === undefined || lng === undefined || !showPhoto || mapRef.current) return;

    try {
      mapRef.current = new MapLibreMap({
        container: containerRef.current,
        style: PHOTO_STYLE,
        center: [lng, lat],
        zoom: SATELLITE_ZOOM,
        interactive: false,
        attributionControl: { compact: true },
      });
    } catch {
      // Browser senza WebGL: niente foto sotto la bussola (solo sfondo), la scheda resta
      // utilizzabile invece di finire nella pagina d'errore (v. MapView).
      return;
    }

    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [lat, lng, showPhoto]);

  return (
    <SheetShell scroll={false} variant={variant}>
      <SheetHeader title={spotName} subtitle={t("windView.subtitle")} onBack={onBack} />

      {/* con dati già a schermo (stesso spot, altra ora) niente "Carico…": restano finché arrivano i nuovi */}
      {wind.loading && !wind.data && <p className="px-4 pb-6 text-body text-ink-3">{t("common.loadingData")}</p>}
      {wind.error && (
        <LoadError className="px-4 pb-6" title={t("common.dataUnavailable")} detail={wind.error} />
      )}

      {!wind.error && wind.data?.isMissing && (
        <p className="mx-4 mb-4 rounded-xl border border-risk-amber/35 bg-risk-amber/10 px-4 py-3 text-body text-ink-2">
          {t("windView.missing")}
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
                <span className="block type-overline font-medium text-ink-3">{t("windView.label")}</span>
                <span className="mt-1.5 flex items-baseline gap-1">
                  <span className="text-value font-semibold text-ink">
                    {wind.data.windSpeedKt !== null ? Math.round(wind.data.windSpeedKt) : "—"}
                  </span>
                  <span className="text-small leading-none text-ink-2">kt</span>
                </span>
              </div>
              <span className="tabular text-caption text-ink-3">
                {wind.data.windDirectionDeg !== null
                  ? t("windView.from", { degrees: Math.round(wind.data.windDirectionDeg) })
                  : "—"}
              </span>
            </div>

            {variant === "sheet" && (
              <HourStepper
                hourOffset={hourOffset}
                onStep={onHourStep}
                onChange={onHourChange}
                className="border-t border-line px-2 py-2"
              />
            )}
          </div>
        </div>
      )}
    </SheetShell>
  );
}
