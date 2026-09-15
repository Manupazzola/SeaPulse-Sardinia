-- SeaPulse — schema iniziale
-- Riferimento: SeaPulse_project_brief_v3_final.md
--
-- Principi di design seguiti:
-- 1. Soglie (thresholds) e pesi (risk_weights) sono dati, non logica hardcoded nel motore:
--    il motore di rischio legge queste tabelle invece di avere le soglie scritte nel codice.
-- 2. Ogni riga di `thresholds` è una "banda" colore per una variabile (sport+livello+variabile),
--    con un range [min,max). Questo modella naturalmente le soglie "doppia coda" del surf
--    (es. onda: rosso piatto ... verde ... giallo ... rosso pericoloso) come più righe rosse.
-- 3. `is_veto` vive sulla singola banda di soglia, non sulla variabile intera, perché nel brief
--    il veto scatta solo su bande specifiche (es. l'onda "pericolosa", non l'onda "piatta").
-- 4. Cache meteo grezza (forecast_cache_marine/wind) è per CELLA DI GRIGLIA, condivisa tra spot
--    vicini. I derivati spot-specifici (schermatura Golfo Asinara, energia, condizione mare) sono
--    in spot_forecast_derived, separati dalla cache di cella perché dipendono dal singolo spot.
-- 5. Il colore di rischio (forecast_risk) dipende da sport+livello, quindi resta una tabella a
--    parte anche se calcolato dagli stessi dati derivati.

-- ============================================================================
-- ENUM
-- ============================================================================

create type risk_color as enum ('verde', 'giallo', 'rosso');

-- ============================================================================
-- SPORTS & LIVELLI
-- ============================================================================

create table sports (
  id text primary key,                 -- 'surf' | 'kayak' | 'sup'
  name text not null
);

create table sport_levels (
  sport_id text not null references sports(id) on delete cascade,
  code text not null,                  -- 'principiante' | 'praticante' | 'esperto'
  level_order smallint not null,
  label text not null,
  primary key (sport_id, code)
);

-- ============================================================================
-- GRIGLIA METEO (Open-Meteo)
-- ============================================================================

-- Celle di griglia effettivamente interrogate su Open-Meteo. Popolata dal
-- codice applicativo (non dal seed) quando si assegna una cella a spot/zone,
-- perché la risoluzione esatta della griglia è un dettaglio di implementazione
-- del cron, non un dato noto a priori.
create table grid_cells (
  id bigint generated always as identity primary key,
  lat double precision not null,
  lng double precision not null,
  unique (lat, lng)
);

-- ============================================================================
-- ZONE KAYAK/SUP (4, cardinali) — riusate anche per la colorazione vento della HOME
-- ============================================================================

create table kayak_zones (
  id bigint generated always as identity primary key,
  slug text not null unique,           -- 'nord' | 'sud' | 'est' | 'ovest'
  name text not null,                  -- area geografica coperta
  bearing_deg smallint not null,
  favorable_label text,                -- direzioni favorevoli (testo compass, es. "E-SE")
  unfavorable_onshore_label text,      -- direzioni sfavorevoli/onshore
  offshore_label text,                 -- direzioni offshore (pericolose)
  -- Punto rappresentativo per il campionamento meteo della zona: le zone sono
  -- aree macro (più città), non un punto — da decidere in fase di implementazione
  -- del cron, per questo nullable.
  center_lat double precision,
  center_lng double precision,
  grid_cell_id bigint references grid_cells(id)
);

-- ============================================================================
-- SPOT SURF (9, tutti Nord Sardegna)
-- ============================================================================

create table spots (
  id bigint generated always as identity primary key,
  slug text not null unique,
  name text not null,
  lat double precision not null,
  lng double precision not null,
  bearing_deg smallint not null,       -- coast bearing (gradi)

  -- Finestra di esposizione swell: swell_wave_direction deve rientrare in
  -- [swell_window_min_deg, swell_window_max_deg] (o nel range che attraversa
  -- lo 0°/360° se swell_window_wraps = true) perché lo swell "conti".
  swell_window_label text not null,        -- label leggibile, es. "N-NE"
  swell_window_min_deg double precision not null,
  swell_window_max_deg double precision not null,
  swell_window_wraps boolean not null default false,

  bottom_type text not null,           -- 'sabbia' | 'roccia' | 'sabbia/roccia' | 'misto (sabbia prevalente)'
  visibility text not null check (visibility in ('pubblico', 'nascosto')),
  notes text,

  webcam_url text,
  webcam_fonte text,

  -- Schermatura Golfo Asinara: solo Platamona Beachbreak + Torretta.
  has_asinara_shielding boolean not null default false,

  -- Macro-zona per raggruppamento "Top 3 per zona" (Nord/Sud/Est/Ovest),
  -- riusa lo stesso concetto delle kayak_zones.
  macro_zone text not null check (macro_zone in ('nord', 'sud', 'est', 'ovest')),

  grid_cell_id bigint references grid_cells(id)
);

create index idx_spots_macro_zone on spots (macro_zone);

-- ============================================================================
-- SOGLIE (thresholds) — dati, non logica
-- ============================================================================

-- Variable code noti (documentazione, non vincolati da CHECK per restare
-- estendibili via seed senza migration):
--   surf:       vento_onshore, vento_crossshore, vento_offshore, onda, qualita_onda, periodo
--   kayak/sup:  vento, onda, corrente
create table thresholds (
  id bigint generated always as identity primary key,
  sport_id text not null references sports(id) on delete cascade,
  -- NULL = soglia valida per tutti i livelli di quello sport (es. vento nel surf,
  -- che nel brief non varia per livello, a differenza dell'onda).
  level_code text,
  variable_code text not null,
  color risk_color not null,
  min_value double precision,          -- NULL = -infinito
  min_inclusive boolean not null default true,
  max_value double precision,          -- NULL = +infinito
  max_inclusive boolean not null default false,
  -- Se true, questa banda forza il risultato finale a rosso indipendentemente
  -- dal punteggio pesato (soglia di veto).
  is_veto boolean not null default false,
  -- Nota libera per bande derivate da un'interpretazione del brief non
  -- esplicitamente numerica (da validare con l'utente).
  assumption_note text,

  constraint thresholds_sport_level_fk
    foreign key (sport_id, level_code) references sport_levels(sport_id, code),
  constraint thresholds_range_valid
    check (min_value is not null or max_value is not null),
  constraint thresholds_range_ordered
    check (min_value is null or max_value is null or min_value < max_value)
);

create index idx_thresholds_lookup on thresholds (sport_id, variable_code, level_code);

-- ============================================================================
-- PESI DI AGGREGAZIONE (risk_weights)
-- ============================================================================

create table risk_weights (
  id bigint generated always as identity primary key,
  sport_id text not null references sports(id) on delete cascade,
  variable_code text not null,         -- slot di aggregazione: 'vento' | 'onda' | 'qualita_onda' | 'periodo' | 'corrente'
  weight numeric(4, 3) not null check (weight >= 0 and weight <= 1),
  unique (sport_id, variable_code)
);

-- ============================================================================
-- UTENTI (Supabase Auth) — livelli per sport
-- ============================================================================

create table user_sport_levels (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  sport_id text not null references sports(id) on delete cascade,
  level_code text not null,
  updated_at timestamptz not null default now(),

  constraint user_sport_levels_level_fk
    foreign key (sport_id, level_code) references sport_levels(sport_id, code),
  unique (user_id, sport_id)
);

-- ============================================================================
-- SESSIONI (diario opzionale)
-- ============================================================================

create table sessions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  sport_id text not null references sports(id) on delete cascade,
  spot_id bigint references spots(id) on delete set null,
  kayak_zone_id bigint references kayak_zones(id) on delete set null,

  started_at timestamptz not null,     -- orario effettivo di ingresso in acqua
  review_submitted boolean not null default false,
  perceived_conditions text,
  crowd_level text check (crowd_level in ('poco', 'normale', 'affollato')),

  created_at timestamptz not null default now(),

  -- Esattamente uno tra spot_id (surf) e kayak_zone_id (kayak/sup) deve essere valorizzato.
  constraint sessions_single_location check (
    (case when spot_id is not null then 1 else 0 end) +
    (case when kayak_zone_id is not null then 1 else 0 end) = 1
  )
);

create index idx_sessions_user on sessions (user_id);

-- ============================================================================
-- CACHE METEO GREZZA — per cella di griglia (condivisa tra spot vicini)
-- ============================================================================

create table forecast_cache_marine (
  id bigint generated always as identity primary key,
  grid_cell_id bigint not null references grid_cells(id) on delete cascade,
  forecast_time timestamptz not null,
  fetched_at timestamptz not null default now(),

  swell_wave_height_m double precision,
  swell_wave_direction_deg double precision,
  swell_wave_period_s double precision,
  wind_wave_height_m double precision,
  wind_wave_direction_deg double precision,
  ocean_current_velocity_kmh double precision,
  ocean_current_direction_deg double precision,
  sea_water_temperature_c double precision,

  is_missing boolean not null default false,

  unique (grid_cell_id, forecast_time)
);

create index idx_forecast_cache_marine_lookup on forecast_cache_marine (grid_cell_id, forecast_time);

create table forecast_cache_wind (
  id bigint generated always as identity primary key,
  grid_cell_id bigint not null references grid_cells(id) on delete cascade,
  forecast_time timestamptz not null,
  fetched_at timestamptz not null default now(),

  wind_speed_10m_kt double precision,
  wind_direction_10m_deg double precision,
  cloud_cover_pct double precision,
  precipitation_mm double precision,

  is_missing boolean not null default false,

  unique (grid_cell_id, forecast_time)
);

create index idx_forecast_cache_wind_lookup on forecast_cache_wind (grid_cell_id, forecast_time);

-- ============================================================================
-- DERIVATI SPOT-SPECIFICI (surf) — indipendenti dal livello utente
-- ============================================================================

create table spot_forecast_derived (
  id bigint generated always as identity primary key,
  spot_id bigint not null references spots(id) on delete cascade,
  forecast_time timestamptz not null,
  fetched_at timestamptz not null default now(),

  -- swell_wave_height_m della cella, moltiplicato per il fattore di
  -- schermatura Golfo Asinara quando applicabile (altrimenti = dato grezzo).
  swell_effective_height_m double precision,
  energy_kj double precision,          -- 15 × altezza² × periodo, sull'onda effettiva
  sea_condition text,                  -- 'vetroso' | 'organizzato' | 'parzialmente_organizzato' | 'mosso' | 'disordinato'

  is_missing boolean not null default false,

  unique (spot_id, forecast_time)
);

create index idx_spot_forecast_derived_lookup on spot_forecast_derived (spot_id, forecast_time);

-- ============================================================================
-- RISCHIO PRECALCOLATO — per spot/zona + sport + livello (dipende dal livello utente)
-- ============================================================================

create table forecast_risk (
  id bigint generated always as identity primary key,
  spot_id bigint references spots(id) on delete cascade,
  kayak_zone_id bigint references kayak_zones(id) on delete cascade,
  sport_id text not null references sports(id) on delete cascade,
  level_code text not null,
  forecast_time timestamptz not null,
  fetched_at timestamptz not null default now(),

  color risk_color not null,
  score numeric(5, 3) not null,        -- punteggio pesato prima del veto
  veto_triggered boolean not null default false,
  veto_reason text,                    -- variable_code che ha scatenato il veto, se presente

  is_missing boolean not null default false,

  constraint forecast_risk_level_fk
    foreign key (sport_id, level_code) references sport_levels(sport_id, code),
  constraint forecast_risk_single_location check (
    (case when spot_id is not null then 1 else 0 end) +
    (case when kayak_zone_id is not null then 1 else 0 end) = 1
  )
);

-- Unicità separata per spot e per zona (necessaria perché una delle due colonne è sempre NULL).
create unique index uq_forecast_risk_spot
  on forecast_risk (spot_id, sport_id, level_code, forecast_time)
  where spot_id is not null;

create unique index uq_forecast_risk_zone
  on forecast_risk (kayak_zone_id, sport_id, level_code, forecast_time)
  where kayak_zone_id is not null;

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================

-- Tabelle di riferimento/pubbliche: lettura libera per chiunque (anon incluso),
-- nessuna policy di scrittura → solo la service_role (usata dal cron) può scrivere,
-- perché bypassa RLS di default.
alter table sports enable row level security;
alter table sport_levels enable row level security;
alter table grid_cells enable row level security;
alter table kayak_zones enable row level security;
alter table spots enable row level security;
alter table thresholds enable row level security;
alter table risk_weights enable row level security;
alter table forecast_cache_marine enable row level security;
alter table forecast_cache_wind enable row level security;
alter table spot_forecast_derived enable row level security;
alter table forecast_risk enable row level security;

create policy "public read" on sports for select using (true);
create policy "public read" on sport_levels for select using (true);
create policy "public read" on grid_cells for select using (true);
create policy "public read" on kayak_zones for select using (true);
create policy "public read" on spots for select using (true);
create policy "public read" on thresholds for select using (true);
create policy "public read" on risk_weights for select using (true);
create policy "public read" on forecast_cache_marine for select using (true);
create policy "public read" on forecast_cache_wind for select using (true);
create policy "public read" on spot_forecast_derived for select using (true);
create policy "public read" on forecast_risk for select using (true);

-- Tabelle utente: RLS piena, ognuno vede/modifica solo le proprie righe.
alter table user_sport_levels enable row level security;
alter table sessions enable row level security;

create policy "select own" on user_sport_levels for select using (auth.uid() = user_id);
create policy "insert own" on user_sport_levels for insert with check (auth.uid() = user_id);
create policy "update own" on user_sport_levels for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "delete own" on user_sport_levels for delete using (auth.uid() = user_id);

create policy "select own" on sessions for select using (auth.uid() = user_id);
create policy "insert own" on sessions for insert with check (auth.uid() = user_id);
create policy "update own" on sessions for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "delete own" on sessions for delete using (auth.uid() = user_id);
