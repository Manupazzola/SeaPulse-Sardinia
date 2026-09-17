"use client";

import { useEffect, useRef } from "react";
import { Map as MapLibreMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { WindNowState } from "@/lib/home/useWindNow";
import { CompassArrow } from "./CompassArrow";

const SATELLITE_ZOOM = 16;
const SATELLITE_ATTRIBUTION = "Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community";

type Props = {
  spotName: string;
  wind: WindNowState;
  onBack: () => void;
};

export function WindCompassView({ spotName, wind, onBack }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);

  useEffect(() => {
    if (!containerRef.current || !wind.data || mapRef.current) return;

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
      center: [wind.data.lng, wind.data.lat],
      zoom: SATELLITE_ZOOM,
      interactive: false,
      attributionControl: { compact: true },
    });

    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [wind.data]);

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
        <h2 className="text-base font-semibold">{spotName} — vento in tempo reale</h2>
      </div>

      {wind.loading && <p className="px-4 pb-4 text-sm text-neutral-400">Carico i dati…</p>}
      {wind.error && <p className="px-4 pb-4 text-sm text-red-600">Dati non disponibili: {wind.error}</p>}

      {!wind.loading && !wind.error && wind.data?.isMissing && (
        <p className="px-4 pb-4 text-sm text-amber-700 bg-amber-50 mx-4 rounded-lg py-2">
          Dato vento non disponibile al momento.
        </p>
      )}

      {!wind.loading && !wind.error && wind.data && !wind.data.isMissing && (
        <div className="px-4 pb-5 flex flex-col gap-3">
          <div className="relative w-full aspect-square rounded-xl overflow-hidden bg-neutral-200">
            {/* w-full h-full, non absolute+inset-0: MapLibre forza position:relative sul
                container all'init, il che disattiva "inset" (vedi MapView.tsx). */}
            <div ref={containerRef} className="w-full h-full" />
            {wind.data.windDirectionDeg !== null && (
              <div className="absolute inset-0 pointer-events-none">
                <CompassArrow directionDeg={wind.data.windDirectionDeg} transparentBackground />
              </div>
            )}
          </div>
          <p className="text-sm text-center text-neutral-600">
            Vento {wind.data.windSpeedKt !== null ? `${Math.round(wind.data.windSpeedKt)}kt` : "—"} da{" "}
            {wind.data.windDirectionDeg !== null ? `${Math.round(wind.data.windDirectionDeg)}°` : "—"}
          </p>
        </div>
      )}
    </div>
  );
}
