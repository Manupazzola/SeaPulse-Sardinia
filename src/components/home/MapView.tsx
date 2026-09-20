"use client";

import { useEffect, useRef } from "react";
import { Map as MapLibreMap, Marker, NavigationControl, Popup } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { HomeSpot, HomeZone } from "@/lib/home/useHomeData";
import type { RiskColor } from "@/lib/supabase/enums";

const SARDEGNA_CENTER: [number, number] = [9.0, 40.05];
const SARDEGNA_ZOOM = 6.6;
/** Sotto questo zoom gli spot "nascosti" restano invisibili (rivelati solo zoomando sulla loro costa). */
const SECRET_SPOT_MIN_ZOOM = 11;

const SATELLITE_ATTRIBUTION = "Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community";

/** Semaforo intensità vento — allineato ai token in globals.css. */
const RISK_COLOR: Record<RiskColor, string> = {
  verde: "#22c55e",
  giallo: "#fbbf24",
  rosso: "#f4586a",
};

const SURFACE = "#0a1e2e";
const NO_DATA = "#24536f";

/** Quanto spostare il marker zona al largo, in pixel schermo (~1-1,5cm):
 *  attaccato alla costa si confondeva con i puntini degli spot surf. */
const ZONE_OFFSHORE_OFFSET_PX = 60;

/** Sposta il marker verso il mare aperto lungo `bearingDeg` (0=N, 90=E...):
 *  offset in pixel schermo, non un vero spostamento geografico — la mappa è
 *  sempre orientata a nord, quindi la conversione bussola→schermo è diretta. */
function offshoreOffset(bearingDeg: number): [number, number] {
  const rad = (bearingDeg * Math.PI) / 180;
  return [
    Math.round(Math.sin(rad) * ZONE_OFFSHORE_OFFSET_PX),
    Math.round(-Math.cos(rad) * ZONE_OFFSHORE_OFFSET_PX),
  ];
}

export function MapView({
  spots,
  zones,
  userLocation,
  onSpotClick,
}: {
  spots: HomeSpot[];
  zones: HomeZone[];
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
      // Immagini satellitari (stile "Google Maps satellite") invece di uno
      // stile vettoriale: per un'app marina il tratto di costa reale, gli
      // scogli e i bagnasciuga dicono più cose utili di una mappa stradale.
      // L'overlay di etichette sopra ci mette i toponimi che la sola foto
      // non ha.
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
          labels: {
            type: "raster",
            tiles: [
              "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            maxzoom: 19,
          },
        },
        layers: [
          { id: "satellite", type: "raster", source: "satellite" },
          { id: "labels", type: "raster", source: "labels" },
        ],
      },
      center: SARDEGNA_CENTER,
      zoom: SARDEGNA_ZOOM,
      attributionControl: { compact: true },
    });
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    const applySecretSpotVisibility = () => {
      const zoom = map.getZoom();
      for (const { marker, visibility } of spotMarkersRef.current) {
        if (visibility === "nascosto") {
          marker.getElement().style.display = zoom >= SECRET_SPOT_MIN_ZOOM ? "" : "none";
        }
      }
    };
    map.on("zoom", applySecretSpotVisibility);
    map.on("load", applySecretSpotVisibility);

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

  // Marker zone (pastiglia vento): sempre visibili insieme agli spot — niente
  // più selettore sport, la mappa mostra subito tutto (brief: vento + spot
  // in un colpo d'occhio). Restano comunque due linguaggi visivi distinti
  // (cerchio grande con numero vs puntino piccolo) apposta per non essere
  // confusi dove sono vicini, es. Porto Torres.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    zoneMarkersRef.current.forEach((m) => m.remove());
    zoneMarkersRef.current = [];

    zoneMarkersRef.current = zones.map((zone) => {
      const color = zone.windColor ? RISK_COLOR[zone.windColor] : NO_DATA;

      const el = document.createElement("div");
      el.title = zone.name;
      el.style.cssText = `
        width: 52px; height: 52px; border-radius: 999px;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        gap: 0px; cursor: pointer; position: relative;
        background: color-mix(in srgb, ${SURFACE} 90%, transparent);
        border: 2px solid ${color};
        box-shadow: 0 2px 12px rgb(0 0 0 / 0.45), 0 0 0 4px color-mix(in srgb, ${color} 9%, transparent);
        backdrop-filter: blur(6px);
      `;

      // Freccia direzione vento: un ticchettio che gira sul bordo del cerchio,
      // così non copre mai il numero al centro. Punta VERSO dove soffia il
      // vento (stessa convenzione della bussola CompassArrow); il colore del
      // bordo del marker porta già l'intensità, la freccia aggiunge solo la
      // direzione.
      if (zone.windDirectionDeg !== null) {
        const arrowRotation = (zone.windDirectionDeg + 180) % 360;
        const arrow = document.createElement("div");
        arrow.style.cssText = `
          position: absolute; inset: 0; pointer-events: none;
          transform: rotate(${arrowRotation}deg);
        `;
        arrow.innerHTML =
          '<svg width="52" height="52" viewBox="0 0 52 52"><path d="M26 5 21.5 14h9z" fill="#f1f7fa"/></svg>';
        el.append(arrow);
      }

      const value = document.createElement("span");
      value.textContent = zone.windSpeedKt !== null ? String(Math.round(zone.windSpeedKt)) : "–";
      value.style.cssText =
        "font-size:15px; font-weight:600; line-height:1; color:#f1f7fa; font-variant-numeric:tabular-nums;";

      const unit = document.createElement("span");
      unit.textContent = "kt";
      unit.style.cssText = "font-size:9px; line-height:1; color:#83a2b8; letter-spacing:0.04em;";

      el.append(value, unit);

      return new Marker({ element: el, offset: offshoreOffset(zone.bearingDeg) })
        .setLngLat([zone.centerLng, zone.centerLat])
        .setPopup(new Popup({ offset: 28, closeButton: false }).setText(zone.name))
        .addTo(map);
    });
  }, [zones]);

  // Marker spot surf: sempre visibili, insieme alle zone kayak.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    spotMarkersRef.current.forEach(({ marker }) => marker.remove());
    spotMarkersRef.current = [];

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
  }, [spots]);

  // w-full h-full invece di absolute+inset-0: MapLibre forza position:relative
  // sul container all'init, il che disattiva "inset" (ha effetto solo su
  // absolute/fixed) e lascia l'altezza a 0 se non è impostata esplicitamente.
  return <div ref={containerRef} className="w-full h-full" />;
}
