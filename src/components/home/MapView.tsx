"use client";

import { useEffect, useRef } from "react";
import { Map as MapLibreMap, Marker, NavigationControl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { HomeSpot, HomeZone } from "@/lib/home/useHomeData";
import type { TemperaturePoint } from "@/lib/home/useTemperaturePoints";
import type { RiskColor } from "@/lib/supabase/enums";
import { waveIntensityColor, type WaveIntensityColor } from "@/lib/engine/waveIntensity";

const SARDEGNA_CENTER: [number, number] = [9.0, 40.05];
const SARDEGNA_ZOOM = 6.6;
/** Sotto questo zoom gli spot "nascosti" restano invisibili (rivelati solo zoomando sulla loro costa). */
const SECRET_SPOT_MIN_ZOOM = 11;
/**
 * Sotto questo zoom i marker zona spariscono del tutto, invece di continuare
 * a spostarsi/riavvicinarsi tra loro: chi zooma out così tanto non è più
 * interessato al vento attuale su un tratto di costa specifico (scelta
 * dell'utente, alternativa più semplice del tentare di "posizionarle bene" a
 * ogni zoom). Alzata da 5.5: a quella soglia si vedeva ancora troppo
 * movimento dei marker prima che sparissero (segnalato dall'utente) — ora
 * spariscono prima, più vicino allo zoom di apertura dell'app (6.6).
 */
const ZONE_MIN_ZOOM = 6.1;
/** Sotto questo zoom i badge temperatura spariscono del tutto — visibili solo
 *  avvicinandosi a un tratto di costa specifico, non già alla vista "isola
 *  intera" come le zone kayak (ZONE_MIN_ZOOM, molto più basso). Abbassata da
 *  10: restavano visibili per troppo poco zoom-out prima di sparire
 *  (richiesta esplicita dell'utente, "falle sparire da un po' più lontano"). */
const TEMPERATURE_MIN_ZOOM = 8.5;

const SATELLITE_ATTRIBUTION = "Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community";

/** Semaforo intensità vento — allineato ai token in globals.css. */
const RISK_COLOR: Record<RiskColor, string> = {
  verde: "#22c55e",
  giallo: "#fbbf24",
  rosso: "#f4586a",
};

const SURFACE = "#0a1e2e";
const NO_DATA = "#24536f";
/** Scala onda in stile Windy (vedi waveIntensity.ts) — colori DEDICATI, mai
 *  il semaforo verde/giallo/rosso: quella scala non è il giudizio di rischio
 *  completo per sport, solo un colpo d'occhio d'intensità, e i colori devono
 *  restare visivamente distinti apposta per non essere scambiati per l'uno o
 *  l'altro. Verde e rosso riusano comunque gli hex del semaforo alle due
 *  estremità (coerenza visiva, stessa richiesta fatta per i badge temperatura). */
const WAVE_INTENSITY_COLOR: Record<WaveIntensityColor, string> = {
  verde: "#22c55e",
  blu: "#3b82f6",
  "viola-chiaro": "#a78bfa",
  "viola-scuro": "#7c3aed",
  rosso: "#f4586a",
};
/** Blu ghiaccio, solo per i badge temperatura — sotto i 10°C, fascia che il
 *  semaforo rischio (verde/giallo/rosso) non copre. */
const ICE_BLUE = "#7dd3fc";
/** Giallo dedicato alla fascia 20-30° dei badge temperatura — volutamente
 *  diverso dal giallo del semaforo rischio (RISK_COLOR.giallo): quello è un
 *  avviso, questo è solo un dato descrittivo, non devono sembrare la stessa
 *  cosa (richiesta esplicita dell'utente). Più dorato/caldo, non ambra. */
const TEMPERATURE_YELLOW = "#eab308";

/**
 * Scala colore per i badge temperatura (acqua o aria, stesse fasce per
 * entrambi) — fasce scelte dall'utente (≤10° / 10-20° / 20-30° / >30°), non
 * un giudizio di sicurezza: verde e rosso riusano gli hex del semaforo
 * rischio, ma il giallo ha una tonalità propria (vedi TEMPERATURE_YELLOW)
 * per non confondersi con un avviso.
 */
function temperatureColor(tempC: number | null): string {
  if (tempC === null) return NO_DATA;
  if (tempC <= 10) return ICE_BLUE;
  if (tempC <= 20) return RISK_COLOR.verde;
  if (tempC <= 30) return TEMPERATURE_YELLOW;
  return RISK_COLOR.rosso;
}

export type ZoneMode = "wind" | "wave";

/** Quanto spostare il marker zona al largo, in pixel schermo: a zoom
 *  normale/ravvicinato dà la distanza "giusta" (verificata in Chrome). */
const ZONE_OFFSHORE_OFFSET_PX = 110;
/**
 * Tetto in km in linea d'aria: un offset in pixel puro esplode a zoom molto
 * basso (a zoom isola intera 110px sono già ~135km, oltre la Corsica) — qui
 * si passa al punto geografico "bearing_deg × questa distanza" non appena il
 * pixel-offset lo supererebbe, così il marker non è mai più lontano di così,
 * qualunque sia lo zoom. 35km (non 20): a zoom molto basso le 4 zone — che
 * nella realtà distano solo 100-150km l'una dall'altra — si ammassavano
 * comunque tra loro (segnalato dall'utente); un raggio più ampio le separa
 * meglio restando comunque ben lontano da altre coste (Corsica ~55-60km da
 * "nord", il vincolo più stretto).
 */
const MAX_ZONE_OFFSHORE_KM = 35;
const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}
function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/** Distanza in km in linea d'aria tra due punti (haversine). */
function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const φ1 = toRad(lat1);
  const φ2 = toRad(lat2);
  const dφ = toRad(lat2 - lat1);
  const dλ = toRad(lng2 - lng1);
  const a = Math.sin(dφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(dλ / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Punto a `distanceKm` da (lat,lng) lungo la rotta bussola `bearingDeg` (formula del punto di destinazione, great-circle). */
function destinationPoint(
  lat: number,
  lng: number,
  bearingDeg: number,
  distanceKm: number,
): [number, number] {
  const δ = distanceKm / EARTH_RADIUS_KM;
  const θ = toRad(bearingDeg);
  const φ1 = toRad(lat);
  const λ1 = toRad(lng);

  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 =
    λ1 +
    Math.atan2(
      Math.sin(θ) * Math.sin(δ) * Math.cos(φ1),
      Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2),
    );

  return [toDeg(λ2), toDeg(φ2)]; // [lng, lat]
}

/**
 * Posizione "al largo" del marker zona per lo zoom corrente: la DISTANZA
 * segue il pixel-offset a schermo (stesso aspetto a ogni zoom "normale"),
 * ma passa sempre — capped o no — per `destinationPoint` con il vero
 * `bearingDeg` della zona, mai per il punto grezzo de-proiettato dai pixel.
 *
 * Prima usavano due strade diverse (punto de-proiettato sotto il tetto,
 * `destinationPoint` sopra): la distorsione di Mercator fa sì che un
 * offset in pixel non corrisponda esattamente al bearing geografico vero,
 * quindi le due strade non concordavano — proprio al cambio di modalità
 * (intorno allo zoom di apertura dell'app) il marker "saltava" (segnalato
 * dall'utente). Passando sempre per la stessa formula, con solo la
 * distanza che varia in modo continuo (min tra pixel-offset e tetto), non
 * c'è più alcun salto: la direzione è sempre quella esatta di bearingDeg.
 */
function offshoreLngLat(
  map: MapLibreMap,
  zone: { centerLat: number; centerLng: number; bearingDeg: number },
): [number, number] {
  const rad = toRad(zone.bearingDeg);
  const centerPx = map.project([zone.centerLng, zone.centerLat]);
  const targetPx: [number, number] = [
    centerPx.x + Math.sin(rad) * ZONE_OFFSHORE_OFFSET_PX,
    centerPx.y - Math.cos(rad) * ZONE_OFFSHORE_OFFSET_PX,
  ];
  const target = map.unproject(targetPx);

  const pixelDistanceKm = haversineKm(zone.centerLat, zone.centerLng, target.lat, target.lng);
  const distanceKm = Math.min(pixelDistanceKm, MAX_ZONE_OFFSHORE_KM);
  return destinationPoint(zone.centerLat, zone.centerLng, zone.bearingDeg, distanceKm);
}

export function MapView({
  spots,
  zones,
  zoneMode,
  temperaturePoints,
  userLocation,
  onSpotClick,
}: {
  spots: HomeSpot[];
  zones: HomeZone[];
  /** "wind" (default logico) mostra kt+direzione vento, "wave" altezza onda in metri. */
  zoneMode: ZoneMode;
  /** Badge "solo temperatura mare", sempre visibili (indipendenti da zoneMode). */
  temperaturePoints: TemperaturePoint[];
  userLocation: { lat: number; lng: number } | null;
  onSpotClick: (spot: HomeSpot) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const zoneMarkersRef = useRef<{ marker: Marker; zone: HomeZone }[]>([]);
  const spotMarkersRef = useRef<{ marker: Marker; visibility: HomeSpot["visibility"] }[]>([]);
  const temperatureMarkersRef = useRef<Marker[]>([]);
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

    // MapLibre apre da solo il testo dell'attribuzione la prima volta che ha
    // qualcosa da mostrare (compliance verso il fornitore dati, non un
    // bug) — su schermi stretti quel testo esteso va a sbattere contro la
    // pillola dell'ora, ancorata al centro proprio sopra (segnalato
    // dall'utente). Si richiude solo quella primissima apertura automatica,
    // una volta sola: un tap successivo dell'utente sul bottone "i" resta
    // libero di aprirla (l'observer si disconnette subito dopo).
    const attribEl = containerRef.current?.querySelector<HTMLElement>(".maplibregl-ctrl-attrib");
    if (attribEl) {
      const closeFirstAutoOpen = new MutationObserver(() => {
        attribEl.removeAttribute("open");
        closeFirstAutoOpen.disconnect();
      });
      closeFirstAutoOpen.observe(attribEl, { attributes: true, attributeFilter: ["open"] });
    }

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

    // I marker zona si aggiornano a ogni pan/zoom: la loro posizione "al
    // largo" dipende dalla proiezione corrente (vedi offshoreLngLat), quindi
    // non è un punto fisso calcolato una volta sola. Sotto ZONE_MIN_ZOOM
    // spariscono invece di continuare a inseguire una posizione sensata.
    const updateZoneMarkers = () => {
      const visible = map.getZoom() >= ZONE_MIN_ZOOM;
      for (const { marker, zone } of zoneMarkersRef.current) {
        // "flex" esplicito, non "" — "" cancella la sola proprietà display
        // dall'inline style impostato via cssText e ricade sul default del
        // browser (block), rompendo il centraggio di numero+unità dentro
        // il cerchio (il testo "si decentrava" a ogni pan/zoom, segnalato
        // dall'utente).
        marker.getElement().style.display = visible ? "flex" : "none";
        if (visible) marker.setLngLat(offshoreLngLat(map, zone));
      }
    };
    map.on("move", updateZoneMarkers);

    // Badge temperatura: posizione fissa (lat/lng del punto, presa così com'è
    // — niente ricalcolo a ogni pan/zoom), solo visibilità legata allo zoom —
    // "flex" esplicito per lo stesso motivo dei marker zona (mai "", rompe
    // il centraggio).
    const updateTemperatureMarkers = () => {
      const visible = map.getZoom() >= TEMPERATURE_MIN_ZOOM;
      for (const marker of temperatureMarkersRef.current) {
        marker.getElement().style.display = visible ? "flex" : "none";
      }
    };
    map.on("move", updateTemperatureMarkers);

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

  // Marker zone ("cresta a strati"): visibili insieme agli spot (niente più
  // selettore sport, la mappa mostra subito tutto) fino a ZONE_MIN_ZOOM —
  // sotto spariscono (vedi updateZoneMarkers). Due linguaggi visivi distinti
  // (cerchio grande con icona vs puntino piccolo) apposta per non essere
  // confusi dove sono vicini, es. Porto Torres. `zoneMode` sceglie cosa il
  // cerchio mostra (vento o onda): in vento l'icona è SOLO una doppia
  // freccia (nessun riferimento all'onda) che ruota con la direzione; in
  // onde è SOLO una doppia linea di swell (nessuna direzione mostrata),
  // la cui ampiezza segue l'altezza reale — icona e numero vivono in due
  // fasce separate del cerchio (non concentriche) apposta: la vecchia lancetta
  // concentrica al numero doveva restare in una corona ≥16px di raggio per
  // non finire mai sopra al testo a certi angoli di rotazione (bug reale,
  // segnalato dall'utente); separando le due fasce quel vincolo sparisce.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    zoneMarkersRef.current.forEach(({ marker }) => marker.remove());
    zoneMarkersRef.current = [];

    zoneMarkersRef.current = zones.map((zone) => {
      const isWind = zoneMode === "wind";
      const hasData = isWind ? zone.windSpeedKt !== null : zone.waveHeightM !== null;
      // Vento: semaforo di rischio (scala confermata, vedi windIntensity.ts).
      // Onda: scala Windy a 5 colori dedicata (vedi waveIntensity.ts), MAI il
      // semaforo — sono colori diversi apposta per non implicare un giudizio
      // di sicurezza che il brief non fornisce ancora per l'onda da sola.
      const color = !hasData
        ? NO_DATA
        : isWind
          ? RISK_COLOR[zone.windColor!]
          : WAVE_INTENSITY_COLOR[waveIntensityColor(zone.waveHeightM!)];

      const el = document.createElement("div");
      el.title = zone.name;
      el.style.cssText = `
        width: 58px; height: 58px; border-radius: 999px;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        gap: 2px; cursor: pointer; position: relative;
        background: color-mix(in srgb, ${SURFACE} 90%, transparent);
        border: 2px solid ${color};
        box-shadow: 0 2px 12px rgb(0 0 0 / 0.45), 0 0 0 4px color-mix(in srgb, ${color} 9%, transparent);
        backdrop-filter: blur(6px);
      `;

      // Pulsazione più veloce quanto più il dato è intenso — colpo d'occhio
      // in più oltre al colore, mai l'unico canale (numero esatto sempre
      // presente sotto). Range scelto a occhio (non c'è una soglia di
      // sicurezza qui, solo un'animazione): 3.2s da fermo, 0.9s al massimo.
      const intensityRatio = !hasData
        ? 0
        : isWind
          ? Math.min(1, zone.windSpeedKt! / 30)
          : Math.min(1, zone.waveHeightM! / 4);
      const pulseDurationSec = 3.2 - intensityRatio * 2.3;

      const iconBox = document.createElement("div");
      iconBox.className = "sp-zone-icon";
      iconBox.style.cssText = `width: 30px; height: 30px; --pulse-dur: ${pulseDurationSec}s;`;

      if (isWind) {
        const rotation = zone.windDirectionDeg !== null ? (zone.windDirectionDeg + 180) % 360 : 0;
        iconBox.innerHTML = `<svg viewBox="0 0 48 48" width="30" height="30">
          <g transform="rotate(${rotation} 24 24)" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M15 24 L24 14 L33 24" />
            <path d="M15 33 L24 23 L33 33" opacity="0.55" />
          </g>
        </svg>`;
      } else {
        const waveScale = !hasData ? 1 : Math.min(2, Math.max(0.45, zone.waveHeightM! / 1.4));
        iconBox.innerHTML = `<svg viewBox="0 0 48 48" width="30" height="30">
          <g transform="translate(24 24) scale(1 ${waveScale}) translate(-24 -24)" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 28 Q12 20 20 28 Q28 36 36 28 Q40 24 44 28" />
            <path d="M6 35 Q14 30 22 35 Q30 40 38 35" opacity="0.4" />
          </g>
        </svg>`;
      }
      el.append(iconBox);

      const readout = document.createElement("div");
      readout.style.cssText = "display: flex; flex-direction: column; align-items: center;";

      const value = document.createElement("span");
      value.textContent = !hasData
        ? "–"
        : isWind
          ? String(Math.round(zone.windSpeedKt!))
          : zone.waveHeightM!.toFixed(1);
      value.style.cssText =
        "font-size:13px; font-weight:600; line-height:1; color:#f1f7fa; font-variant-numeric:tabular-nums;";

      const unit = document.createElement("span");
      unit.textContent = isWind ? "kt" : "m";
      unit.style.cssText = "font-size:8px; line-height:1; color:#83a2b8; letter-spacing:0.04em;";

      readout.append(value, unit);
      el.append(readout);

      if (map.getZoom() < ZONE_MIN_ZOOM) el.style.display = "none";

      const marker = new Marker({ element: el })
        .setLngLat(offshoreLngLat(map, zone))
        .addTo(map);

      return { marker, zone };
    });
  }, [zones, zoneMode]);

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

  // Badge "solo temperatura mare": pillola con icona termometro (design
  // diverso dai cerchi vento/onde, apposta — sono punti puramente
  // informativi, non "istrumenti di zona"). Posizione presa così com'è da
  // temperature_points.lat/lng — alcuni punti stanno un po' in entroterra,
  // altri al largo, a seconda di cosa rappresentano; è il dato stesso a
  // deciderlo, non un offset calcolato qui (era così prima, ma un offset
  // fisso "sempre verso terra" non funzionava più coi punti "al largo"
  // aggiunti dopo). Visibili solo sopra TEMPERATURE_MIN_ZOOM — richiesta
  // esplicita dell'utente, compaiono solo avvicinandosi parecchio e
  // spariscono quasi subito allo zoom out, mai alla vista isola intera.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    temperatureMarkersRef.current.forEach((marker) => marker.remove());
    temperatureMarkersRef.current = temperaturePoints.map((point) => {
      const color = temperatureColor(point.temperatureC);
      const el = document.createElement("div");
      el.title = point.name;
      el.style.cssText = `
        display: flex; align-items: center; gap: 4px;
        padding: 3px 9px 3px 6px; border-radius: 999px;
        cursor: default;
        background: color-mix(in srgb, ${SURFACE} 90%, transparent);
        border: 1.5px solid ${color};
        box-shadow: 0 2px 10px rgb(0 0 0 / 0.4);
        backdrop-filter: blur(6px);
      `;

      // Icona diversa per grandezza: goccia per l'acqua (mare), termometro
      // per l'aria — non sono la stessa cosa, l'icona lo deve dire a colpo
      // d'occhio (prima li mostravamo tutti come acqua per errore, vedi
      // useTemperaturePoints.ts).
      const icon = document.createElement("div");
      icon.innerHTML =
        point.measure === "acqua"
          ? `<svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M8 1.8s5 6.2 5 9.4a5 5 0 1 1-10 0c0-3.2 5-9.4 5-9.4Z"
                stroke="${color}" stroke-width="1.3" stroke-linejoin="round" />
            </svg>`
          : `<svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M9 9.35V3.5a1.5 1.5 0 0 0-3 0v5.85a2.5 2.5 0 1 0 3 0Z"
                stroke="${color}" stroke-width="1.3" stroke-linejoin="round" />
              <circle cx="7.5" cy="11" r="1.1" fill="${color}" />
            </svg>`;

      // Un decimale, non arrotondato al grado intero: sia acqua che aria
      // cambiano lentissimo ora per ora (~0,4-0,6°C su tutte le 72h dello
      // slider per l'acqua), Math.round() li faceva sembrare "fermi"
      // scorrendo l'ora — segnalato dall'utente, ma il dato sotto stava già
      // cambiando.
      const value = document.createElement("span");
      value.textContent = point.temperatureC !== null ? `${point.temperatureC.toFixed(1)}°` : "–";
      value.style.cssText =
        "font-size:11px; font-weight:600; line-height:1; color:#f1f7fa; font-variant-numeric:tabular-nums;";

      el.append(icon, value);
      if (map.getZoom() < TEMPERATURE_MIN_ZOOM) el.style.display = "none";

      return new Marker({ element: el })
        .setLngLat([point.lng, point.lat])
        .addTo(map);
    });
  }, [temperaturePoints]);

  // w-full h-full invece di absolute+inset-0: MapLibre forza position:relative
  // sul container all'init, il che disattiva "inset" (ha effetto solo su
  // absolute/fixed) e lascia l'altezza a 0 se non è impostata esplicitamente.
  return <div ref={containerRef} className="w-full h-full" />;
}
