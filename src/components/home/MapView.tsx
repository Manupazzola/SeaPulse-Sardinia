"use client";

import { useEffect, useRef } from "react";
import { Map as MapLibreMap, Marker, NavigationControl, Popup } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { HomeSpot, HomeZone } from "@/lib/home/useHomeData";
import type { SportFilter } from "@/lib/home/sportFilter";
import type { RiskColor } from "@/lib/supabase/enums";

const SARDEGNA_CENTER: [number, number] = [9.0, 40.05];
const SARDEGNA_ZOOM = 6.6;
/** Sotto questo zoom gli spot "nascosti" restano invisibili (rivelati solo zoomando sulla loro costa). */
const SECRET_SPOT_MIN_ZOOM = 11;

/** Semaforo intensità vento — allineato ai token in globals.css. */
const RISK_COLOR: Record<RiskColor, string> = {
  verde: "#22c55e",
  giallo: "#fbbf24",
  rosso: "#f4586a",
};

const SURFACE = "#0a1e2e";
const NO_DATA = "#24536f";

/** Il mare deve leggersi come mare: lo stile scuro di base rende acqua e terra quasi identiche. */
const SEA = "#0d2c44";
const LAND = "#081119";

export function MapView({
  spots,
  zones,
  sport,
  userLocation,
  onSpotClick,
}: {
  spots: HomeSpot[];
  zones: HomeZone[];
  sport: SportFilter;
  userLocation: { lat: number; lng: number } | null;
  onSpotClick: (spot: HomeSpot) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const zoneMarkersRef = useRef<Marker[]>([]);
  const spotMarkersRef = useRef<{ marker: Marker; visibility: HomeSpot["visibility"] }[]>([]);
  const onSpotClickRef = useRef(onSpotClick);
  useEffect(() => {
    onSpotClickRef.current = onSpotClick;
  }, [onSpotClick]);

  // Init mappa una sola volta.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new MapLibreMap({
      container: containerRef.current,
      style: "https://tiles.openfreemap.org/styles/dark",
      center: SARDEGNA_CENTER,
      zoom: SARDEGNA_ZOOM,
      attributionControl: { compact: true },
    });
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    // Ridipinge acqua e terra nei toni SeaPulse: lo stile "dark" di base le
    // rende quasi indistinguibili, e per un'app marina la costa è l'elemento
    // che deve leggersi per primo.
    const paintCoastline = () => {
      for (const layer of map.getStyle().layers ?? []) {
        const sourceLayer = "source-layer" in layer ? layer["source-layer"] : undefined;
        if (layer.type === "background") {
          map.setPaintProperty(layer.id, "background-color", LAND);
        } else if (sourceLayer === "water" && layer.type === "fill") {
          map.setPaintProperty(layer.id, "fill-color", SEA);
        } else if (sourceLayer === "boundary" && layer.type === "line") {
          // I confini marittimi disegnano un anello intorno all'isola che non
          // dice nulla a chi cerca onde: spento, non è informazione utile qui.
          map.setPaintProperty(layer.id, "line-opacity", 0);
        }
      }
    };

    const applySecretSpotVisibility = () => {
      const zoom = map.getZoom();
      for (const { marker, visibility } of spotMarkersRef.current) {
        if (visibility === "nascosto") {
          marker.getElement().style.display = zoom >= SECRET_SPOT_MIN_ZOOM ? "" : "none";
        }
      }
    };
    map.on("zoom", applySecretSpotVisibility);
    map.on("load", () => {
      paintCoastline();
      applySecretSpotVisibility();
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Centra sulla posizione utente quando disponibile.
  useEffect(() => {
    if (!userLocation || !mapRef.current) return;
    mapRef.current.flyTo({ center: [userLocation.lng, userLocation.lat], zoom: 10 });
  }, [userLocation]);

  // Marker zone (pastiglia vento) — solo per kayak: su surf si vedono solo gli
  // spot puntuali, mai sovrapposti alle zone.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    zoneMarkersRef.current.forEach((m) => m.remove());
    zoneMarkersRef.current = [];

    if (sport === "surf") return;

    zoneMarkersRef.current = zones.map((zone) => {
      const color = zone.windColor ? RISK_COLOR[zone.windColor] : NO_DATA;

      const el = document.createElement("div");
      el.title = zone.name;
      el.style.cssText = `
        width: 48px; height: 48px; border-radius: 999px;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        gap: 1px; cursor: pointer;
        background: color-mix(in srgb, ${SURFACE} 90%, transparent);
        border: 2px solid ${color};
        box-shadow: 0 2px 12px rgb(0 0 0 / 0.45), 0 0 0 4px color-mix(in srgb, ${color} 9%, transparent);
        backdrop-filter: blur(6px);
      `;

      const value = document.createElement("span");
      value.textContent = zone.windSpeedKt !== null ? String(Math.round(zone.windSpeedKt)) : "–";
      value.style.cssText =
        "font-size:15px; font-weight:600; line-height:1; color:#f1f7fa; font-variant-numeric:tabular-nums;";

      const unit = document.createElement("span");
      unit.textContent = "kt";
      unit.style.cssText = "font-size:9px; line-height:1; color:#83a2b8; letter-spacing:0.04em;";

      el.append(value, unit);

      return new Marker({ element: el })
        .setLngLat([zone.centerLng, zone.centerLat])
        .setPopup(new Popup({ offset: 26, closeButton: false }).setText(zone.name))
        .addTo(map);
    });
  }, [zones, sport]);

  // Marker spot (solo per surf: kayak non ha spot puntuali, solo zone).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    spotMarkersRef.current.forEach(({ marker }) => marker.remove());
    spotMarkersRef.current = [];

    if (sport !== "surf") return;

    spotMarkersRef.current = spots.map((spot) => {
      const el = document.createElement("div");
      el.title = spot.name;
      // Anello nel colore della superficie (mark spec dataviz): il punto resta
      // leggibile anche quando due spot vicini si sovrappongono.
      el.style.cssText = `
        width: 14px; height: 14px; border-radius: 999px; cursor: pointer;
        background: #2fbedc;
        border: 2px solid ${SURFACE};
        box-shadow: 0 0 0 1px color-mix(in srgb, #7de4f5 55%, transparent),
                    0 0 10px color-mix(in srgb, #2fbedc 55%, transparent);
      `;
      el.style.display = spot.visibility === "nascosto" ? "none" : "";
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onSpotClickRef.current(spot);
      });

      const marker = new Marker({ element: el }).setLngLat([spot.lng, spot.lat]).addTo(map);

      return { marker, visibility: spot.visibility };
    });

    if (map.loaded()) {
      const zoom = map.getZoom();
      for (const { marker, visibility } of spotMarkersRef.current) {
        if (visibility === "nascosto") {
          marker.getElement().style.display = zoom >= SECRET_SPOT_MIN_ZOOM ? "" : "none";
        }
      }
    }
  }, [spots, sport]);

  // w-full h-full invece di absolute+inset-0: MapLibre forza position:relative
  // sul container all'init, il che disattiva "inset" (ha effetto solo su
  // absolute/fixed) e lascia l'altezza a 0 se non è impostata esplicitamente.
  return <div ref={containerRef} className="w-full h-full" />;
}
