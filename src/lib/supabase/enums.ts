// Literal types per colonne text+CHECK che database.types.ts (generato) non può
// stringere da solo — il CLI infierisce union solo dai veri enum Postgres come risk_color.
// Tenerli allineati a mano ai CHECK in supabase/migrations/0001_init_schema.sql.

import type { Database } from "./database.types";

export type RiskColor = Database["public"]["Enums"]["risk_color"];

export type SpotVisibility = "pubblico" | "nascosto";

export type MacroZone = "nord" | "sud" | "est" | "ovest";

export type CrowdLevel = "poco" | "normale" | "affollato";

export type SeaCondition =
  | "vetroso"
  | "organizzato"
  | "parzialmente_organizzato"
  | "mosso"
  | "disordinato";

/** Cosa misura un temperature_points: acqua (mare) o aria (2m). */
export type TemperatureMeasure = "acqua" | "aria";
