"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { hourOffsetToTimestamp } from "./hourOffset";
import { windIntensityColor, type WindIntensityColor } from "@/lib/engine/windIntensity";
import { isThunderstorm } from "@/lib/engine/thunderstorm";
import type { SpotVisibility } from "@/lib/supabase/enums";

export type HomeSpot = {
  id: number;
  slug: string;
  name: string;
  lat: number;
  lng: number;
  visibility: SpotVisibility;
};

type ZoneBase = {
  id: number;
  slug: string;
  name: string;
  centerLat: number;
  centerLng: number;
  gridCellId: number;
  /** Rotta bussola verso il mare aperto da questa zona (0=N, 90=E...): usata
   *  per spostare visivamente il marker al largo, lontano dalla costa. */
  bearingDeg: number;
};

export type HomeZone = ZoneBase & {
  /** null finché non è ancora arrivato il dato vento per l'ora selezionata. */
  windColor: WindIntensityColor | null;
  /** Temporale (codice meteo 95-99) all'ora scelta: fulmine sul cerchio zona. */
  thunder: boolean;
  /** Velocità grezza: il marker mostra il numero, così il colore non è l'unico canale. */
  windSpeedKt: number | null;
  /** Direzione meteo (da dove arriva il vento), gradi 0-360: disegna la freccia sul marker. */
  windDirectionDeg: number | null;
  /** Altezza onda combinata (swell + wind wave, somma quadratica): stessa
   *  grandezza mostrata nella scheda spot, qui a livello di zona. */
  waveHeightM: number | null;
  /** Direzione di provenienza dello swell (o, in assenza, del wind wave), gradi 0-360. */
  waveDirectionDeg: number | null;
};

export type HomeDataState = {
  spots: HomeSpot[] | null;
  zones: HomeZone[] | null;
  loading: boolean;
  error: string | null;
};

/**
 * Spot + zone (statici, una volta sola) e colore intensità vento per zona
 * (rifetch a ogni cambio di `hourOffset`). Solo le 4 zone cardinali
 * (parent_zone_id null) compaiono sulla mappa HOME — la sotto-zona Porto
 * Torres è un dettaglio di campionamento dati, non una 5a zona da mostrare.
 */
export function useHomeData(hourOffset: number): HomeDataState {
  const [spots, setSpots] = useState<HomeSpot[] | null>(null);
  const [zonesBase, setZonesBase] = useState<ZoneBase[] | null>(null);
  const [windByZoneId, setWindByZoneId] = useState<
    Map<number, { color: WindIntensityColor | null; speedKt: number | null; directionDeg: number | null; thunder: boolean }>
  >(new Map());
  const [waveByZoneId, setWaveByZoneId] = useState<
    Map<number, { heightM: number | null; directionDeg: number | null }>
  >(new Map());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    (async () => {
      const [spotsRes, zonesRes] = await Promise.all([
        supabase.from("spots").select("id, slug, name, lat, lng, visibility"),
        supabase
          .from("kayak_zones")
          .select("id, slug, name, center_lat, center_lng, grid_cell_id, bearing_deg")
          .is("parent_zone_id", null),
      ]);
      if (cancelled) return;

      if (spotsRes.error) {
        setError(spotsRes.error.message);
        return;
      }
      if (zonesRes.error) {
        setError(zonesRes.error.message);
        return;
      }

      setSpots(
        spotsRes.data.map((s) => ({
          id: s.id,
          slug: s.slug,
          name: s.name,
          lat: s.lat,
          lng: s.lng,
          visibility: s.visibility as SpotVisibility,
        })),
      );
      setZonesBase(
        zonesRes.data
          .filter(
            (z): z is typeof z & { center_lat: number; center_lng: number; grid_cell_id: number } =>
              z.center_lat !== null && z.center_lng !== null && z.grid_cell_id !== null,
          )
          .map((z) => ({
            id: z.id,
            slug: z.slug,
            name: z.name,
            centerLat: z.center_lat,
            centerLng: z.center_lng,
            gridCellId: z.grid_cell_id,
            bearingDeg: z.bearing_deg,
          })),
      );
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!zonesBase || zonesBase.length === 0) return;
    let cancelled = false;
    const supabase = createClient();
    const forecastTime = hourOffsetToTimestamp(hourOffset);
    const gridCellIds = [...new Set(zonesBase.map((z) => z.gridCellId))];

    (async () => {
      const [windRes, marineRes] = await Promise.all([
        supabase
          .from("forecast_cache_wind")
          .select("grid_cell_id, wind_speed_10m_kt, wind_direction_10m_deg, weather_code")
          .in("grid_cell_id", gridCellIds)
          .eq("forecast_time", forecastTime),
        supabase
          .from("forecast_cache_marine")
          .select(
            "grid_cell_id, swell_wave_height_m, swell_wave_direction_deg, wind_wave_height_m, wind_wave_direction_deg",
          )
          .in("grid_cell_id", gridCellIds)
          .eq("forecast_time", forecastTime),
      ]);
      if (cancelled) return;

      if (windRes.error) {
        setError(windRes.error.message);
        return;
      }
      if (marineRes.error) {
        setError(marineRes.error.message);
        return;
      }

      const windRowByCell = new Map(windRes.data.map((r) => [r.grid_cell_id, r]));
      const nextWind = new Map<
        number,
        { color: WindIntensityColor | null; speedKt: number | null; directionDeg: number | null; thunder: boolean }
      >();
      for (const zone of zonesBase) {
        const row = windRowByCell.get(zone.gridCellId);
        const speed = row?.wind_speed_10m_kt ?? null;
        nextWind.set(zone.id, {
          color: speed !== null ? windIntensityColor(speed) : null,
          speedKt: speed,
          directionDeg: row?.wind_direction_10m_deg ?? null,
          thunder: isThunderstorm(row?.weather_code),
        });
      }
      setWindByZoneId(nextWind);

      const marineRowByCell = new Map(marineRes.data.map((r) => [r.grid_cell_id, r]));
      const nextWave = new Map<number, { heightM: number | null; directionDeg: number | null }>();
      for (const zone of zonesBase) {
        const row = marineRowByCell.get(zone.gridCellId);
        const swell = row?.swell_wave_height_m ?? null;
        const windWave = row?.wind_wave_height_m ?? null;
        // Somma quadratica (significant wave height combinata), stessa
        // convenzione oceanografica di "wave_height" — qui ricostruita perché
        // la cache persiste solo le due componenti separate, non il totale
        // già combinato che Open-Meteo restituisce (usato solo a runtime nel
        // cron per il rischio kayak, mai salvato).
        const heightM =
          swell !== null && windWave !== null
            ? Math.sqrt(swell ** 2 + windWave ** 2)
            : (swell ?? windWave);
        nextWave.set(zone.id, {
          heightM,
          directionDeg: row?.swell_wave_direction_deg ?? row?.wind_wave_direction_deg ?? null,
        });
      }
      setWaveByZoneId(nextWave);
    })();

    return () => {
      cancelled = true;
    };
  }, [zonesBase, hourOffset]);

  const zones =
    zonesBase?.map((z) => {
      const wind = windByZoneId.get(z.id);
      const wave = waveByZoneId.get(z.id);
      return {
        ...z,
        windColor: wind?.color ?? null,
        windSpeedKt: wind?.speedKt ?? null,
        windDirectionDeg: wind?.directionDeg ?? null,
        thunder: wind?.thunder ?? false,
        waveHeightM: wave?.heightM ?? null,
        waveDirectionDeg: wave?.directionDeg ?? null,
      };
    }) ?? null;

  return { spots, zones, loading: spots === null || zones === null, error };
}
