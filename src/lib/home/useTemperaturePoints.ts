"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { hourOffsetToTimestamp } from "./hourOffset";

export type TemperaturePoint = {
  id: number;
  slug: string;
  name: string;
  lat: number;
  lng: number;
  waterTempC: number | null;
};

type PointBase = {
  id: number;
  slug: string;
  name: string;
  lat: number;
  lng: number;
  gridCellId: number;
};

/**
 * Badge "solo temperatura mare" sempre visibili sulla mappa (richiesta
 * esplicita dell'utente, per confrontare al volo la temperatura tra punti
 * vicini) — indipendenti dalle zone kayak/spot, riusano celle griglia già
 * scaricate per vento/onde in quella zona: nessun fetch Open-Meteo in più,
 * solo una join su forecast_cache_marine per l'ora selezionata.
 */
export function useTemperaturePoints(hourOffset: number): TemperaturePoint[] | null {
  const [pointsBase, setPointsBase] = useState<PointBase[] | null>(null);
  const [tempByPointId, setTempByPointId] = useState<Map<number, number | null>>(new Map());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from("temperature_points")
        .select("id, slug, name, lat, lng, grid_cell_id");
      if (cancelled || !data) return;
      setPointsBase(
        data.map((p) => ({
          id: p.id,
          slug: p.slug,
          name: p.name,
          lat: p.lat,
          lng: p.lng,
          gridCellId: p.grid_cell_id,
        })),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!pointsBase || pointsBase.length === 0) return;
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const forecastTime = hourOffsetToTimestamp(hourOffset);
      const gridCellIds = [...new Set(pointsBase.map((p) => p.gridCellId))];
      const { data } = await supabase
        .from("forecast_cache_marine")
        .select("grid_cell_id, sea_water_temperature_c")
        .in("grid_cell_id", gridCellIds)
        .eq("forecast_time", forecastTime);
      if (cancelled) return;
      const tempByCell = new Map((data ?? []).map((r) => [r.grid_cell_id, r.sea_water_temperature_c]));
      setTempByPointId(new Map(pointsBase.map((p) => [p.id, tempByCell.get(p.gridCellId) ?? null])));
    })();
    return () => {
      cancelled = true;
    };
  }, [pointsBase, hourOffset]);

  if (!pointsBase) return null;
  return pointsBase.map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    lat: p.lat,
    lng: p.lng,
    waterTempC: tempByPointId.get(p.id) ?? null,
  }));
}
