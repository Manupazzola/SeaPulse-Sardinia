"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { hourOffsetToTimestamp } from "./hourOffset";
import { windIntensityColor } from "@/lib/engine/windIntensity";
import type { RiskColor, SpotVisibility } from "@/lib/supabase/enums";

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
  windColor: RiskColor | null;
  /** Velocità grezza: il marker mostra il numero, così il colore non è l'unico canale. */
  windSpeedKt: number | null;
  /** Direzione meteo (da dove arriva il vento), gradi 0-360: disegna la freccia sul marker. */
  windDirectionDeg: number | null;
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
    Map<number, { color: RiskColor | null; speedKt: number | null; directionDeg: number | null }>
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
      const { data, error: fetchError } = await supabase
        .from("forecast_cache_wind")
        .select("grid_cell_id, wind_speed_10m_kt, wind_direction_10m_deg")
        .in("grid_cell_id", gridCellIds)
        .eq("forecast_time", forecastTime);
      if (cancelled) return;

      if (fetchError) {
        setError(fetchError.message);
        return;
      }

      const rowByCell = new Map(data.map((r) => [r.grid_cell_id, r]));
      const next = new Map<
        number,
        { color: RiskColor | null; speedKt: number | null; directionDeg: number | null }
      >();
      for (const zone of zonesBase) {
        const row = rowByCell.get(zone.gridCellId);
        const speed = row?.wind_speed_10m_kt ?? null;
        next.set(zone.id, {
          color: speed !== null ? windIntensityColor(speed) : null,
          speedKt: speed,
          directionDeg: row?.wind_direction_10m_deg ?? null,
        });
      }
      setWindByZoneId(next);
    })();

    return () => {
      cancelled = true;
    };
  }, [zonesBase, hourOffset]);

  const zones =
    zonesBase?.map((z) => {
      const wind = windByZoneId.get(z.id);
      return {
        ...z,
        windColor: wind?.color ?? null,
        windSpeedKt: wind?.speedKt ?? null,
        windDirectionDeg: wind?.directionDeg ?? null,
      };
    }) ?? null;

  return { spots, zones, loading: spots === null || zones === null, error };
}
