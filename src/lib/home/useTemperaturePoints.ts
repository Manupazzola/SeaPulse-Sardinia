"use client";

import { useEffect, useState } from "react";
import { createPublicClient } from "@/lib/supabase/publicClient";
import { hourOffsetToTimestamp } from "./hourOffset";
import { INPUT_LIMITS } from "@/lib/engine/inputValidity";
import type { TemperatureMeasure } from "@/lib/supabase/enums";

export type TemperaturePoint = {
  id: number;
  slug: string;
  name: string;
  lat: number;
  lng: number;
  /** Cosa rappresenta il valore: "acqua" = mare (forecast_cache_marine),
   *  "aria" = temperatura a 2m (forecast_cache_wind) — due tabelle/fonti
   *  diverse, non la stessa grandezza travestita. */
  measure: TemperatureMeasure;
  temperatureC: number | null;
};

type PointBase = {
  id: number;
  slug: string;
  name: string;
  lat: number;
  lng: number;
  gridCellId: number;
  measure: TemperatureMeasure;
};

/**
 * Badge "solo temperatura" sempre visibili sulla mappa (richiesta esplicita
 * dell'utente) — alcuni misurano l'acqua (mare), altri l'aria: due fonti
 * dati diverse selezionate per punto in base a `measure`, non un unico
 * fetch generico. Prima li mostravamo tutti come acqua per errore, da qui i
 * valori identici segnalati dall'utente.
 */
export function useTemperaturePoints(hourOffset: number): TemperaturePoint[] | null {
  const [pointsBase, setPointsBase] = useState<PointBase[] | null>(null);
  const [tempByPointId, setTempByPointId] = useState<Map<number, number | null>>(new Map());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = createPublicClient();
      const { data } = await supabase
        .from("temperature_points")
        .select("id, slug, name, lat, lng, grid_cell_id, measure");
      if (cancelled || !data) return;
      setPointsBase(
        data.map((p) => ({
          id: p.id,
          slug: p.slug,
          name: p.name,
          lat: p.lat,
          lng: p.lng,
          gridCellId: p.grid_cell_id,
          measure: p.measure as TemperatureMeasure,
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
      const supabase = createPublicClient();
      const forecastTime = hourOffsetToTimestamp(hourOffset);
      const waterCellIds = [
        ...new Set(pointsBase.filter((p) => p.measure === "acqua").map((p) => p.gridCellId)),
      ];
      const airCellIds = [
        ...new Set(pointsBase.filter((p) => p.measure === "aria").map((p) => p.gridCellId)),
      ];

      const [marineRes, windRes] = await Promise.all([
        waterCellIds.length > 0
          ? supabase
              .from("forecast_cache_marine")
              .select("grid_cell_id, sea_water_temperature_c")
              .in("grid_cell_id", waterCellIds)
              .eq("forecast_time", forecastTime)
          : Promise.resolve({ data: [] }),
        airCellIds.length > 0
          ? supabase
              .from("forecast_cache_wind")
              .select("grid_cell_id, air_temperature_2m_c")
              .in("grid_cell_id", airCellIds)
              .eq("forecast_time", forecastTime)
          : Promise.resolve({ data: [] }),
      ]);
      if (cancelled) return;

      const waterByCell = new Map(
        (marineRes.data ?? []).map((r) => [r.grid_cell_id, r.sea_water_temperature_c]),
      );
      const airByCell = new Map(
        (windRes.data ?? []).map((r) => [r.grid_cell_id, r.air_temperature_2m_c]),
      );

      const next = new Map<number, number | null>();
      for (const p of pointsBase) {
        const value = p.measure === "acqua" ? waterByCell.get(p.gridCellId) : airByCell.get(p.gridCellId);
        // Acqua fuori 5–35 °C = dato sbagliato del modello ⇒ "—", mai un numero falso.
        const [min, max] = INPUT_LIMITS.seaTemperatureC;
        const implausibleWater =
          p.measure === "acqua" && value != null && (!Number.isFinite(value) || value < min || value > max);
        next.set(p.id, implausibleWater ? null : (value ?? null));
      }
      setTempByPointId(next);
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
    measure: p.measure,
    temperatureC: tempByPointId.get(p.id) ?? null,
  }));
}
