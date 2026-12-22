-- Storico orario per la calibrazione (decisione dell'autore, 22/12/2026).
--
-- Prima che la pulizia (scripts/forecast/prune.mts) cancelli le righe orarie più vecchie
-- di 2 giorni, copia qui le ORE DI LUCE di ogni spot: gli ingressi del modello e i colori
-- mostrati. È l'ultima previsione fatta per ciascuna ora (i giri sovrascrivono), non
-- un'osservazione: serve a confrontare previsione e mare vero (diario, recensioni ✓,
-- stazioni). Logica in src/lib/cron/hourlyHistory.ts.
--
-- Mai un dato inventato: un'ora mancante resta null. Mare dalla cella del mare dello spot
-- (wave_grid_cell_id se c'è), vento dalla cella dello spot, come nel calcolo.
-- Volume: ~80 spot (archiviati compresi) × ~11,5 ore di luce in media × 365 ≈ 335.000 righe
-- l'anno, ~50 MB.
-- Scrittura e lettura solo con la chiave di servizio (RLS attiva, nessuna policy).

create table spot_hourly_history (
  spot_id bigint not null references spots(id) on delete cascade,
  forecast_time timestamptz not null,

  -- ingressi del modello (forecast_cache_marine / forecast_cache_wind)
  swell_wave_height_m real,
  swell_wave_direction_deg real,
  swell_wave_period_s real,
  wind_wave_height_m real,
  wind_wave_direction_deg real,
  wave_height_cmems_m real,                -- onda totale Copernicus
  wave_height_wam_m real,                  -- onda totale ECMWF WAM
  wind_speed_kt real,
  wind_direction_deg real,

  -- risultato mostrato (spot_forecast_derived / forecast_risk)
  wave_at_spot_m real,                     -- swell_effective_height_m: swell allo spot + quota di mare di vento
  beginner_color text check (beginner_color in ('verde', 'giallo', 'rosso')),
  beginner_veto text,
  surfer_color text check (surfer_color in ('verde', 'giallo', 'rosso')),
  surfer_veto text,

  created_at timestamptz not null default now(),

  primary key (spot_id, forecast_time)
);

comment on table spot_hourly_history is
  'Ore di luce per spot: ingressi del modello e colori mostrati (ultima previsione per ora), copiati dalla pulizia prima di cancellare le righe orarie. Per la calibrazione. Migrazione 0033.';

alter table spot_hourly_history enable row level security;
