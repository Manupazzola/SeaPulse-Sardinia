-- Riepilogo giornaliero per spot (surf), base di uno storico (in prospettiva Premium).
--
-- Le tabelle orarie (forecast_cache_*, spot_forecast_derived, forecast_risk) tengono
-- solo l'ultima previsione per ora e crescono a ogni giro: la pipeline
-- (scripts/forecast/prune.mts) riassume qui i giorni chiusi da più di 2 giorni
-- (ora italiana) e poi cancella le loro righe orarie. Decisione dell'autore, 23/10/2026.
--
-- Una riga = uno spot in un giorno di calendario italiano. Conta solo le ore di luce
-- (centro dell'ora tra alba e tramonto allo spot). Per ciascun livello: ore verdi,
-- gialle, rosse e mancanti (is_missing o assenti), mai un colore inventato.
-- Medie solo sulle ore con il dato; nessun dato ⇒ null.
-- Quello che descrive è l'ULTIMA previsione per ogni ora (i giri sovrascrivono), non
-- un'osservazione. Gli errori di previsione per la calibrazione verranno in una tabella
-- a parte, quando ci sarà una fonte di osservazioni.
-- Scrittura solo con la chiave di servizio (RLS attiva, nessuna policy).

create table spot_daily_summary (
  spot_id bigint not null references spots(id) on delete cascade,
  day date not null,                       -- giorno di calendario in ora italiana

  daylight_hours smallint not null check (daylight_hours between 0 and 24),

  beginner_green smallint not null default 0,
  beginner_yellow smallint not null default 0,
  beginner_red smallint not null default 0,
  beginner_missing smallint not null default 0,

  surfer_green smallint not null default 0,
  surfer_yellow smallint not null default 0,
  surfer_red smallint not null default 0,
  surfer_missing smallint not null default 0,

  wave_mean_m double precision,            -- media di spot_forecast_derived.swell_effective_height_m
  wind_mean_kt double precision,           -- media di forecast_cache_wind.wind_speed_10m_kt (cella dello spot)

  created_at timestamptz not null default now(),

  primary key (spot_id, day)
);

alter table spot_daily_summary enable row level security;

comment on table spot_daily_summary is
  'Riepilogo giornaliero per spot (ore di luce, ora italiana): ore per colore Beginner/Surfer, onda e vento medi. Scritto da scripts/forecast/prune.mts prima di cancellare le righe orarie.';
