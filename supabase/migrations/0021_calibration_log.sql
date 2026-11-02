-- Diario di calibrazione (S1 calibrazione, 2026-11-02): l'autore (istruttore) registra
-- dal telefono, sul posto, cosa vede in acqua e il colore che darebbe lui, per
-- confrontarlo con il semaforo del modello. Solo per gli admin: niente di pubblico.
--
-- Scale decise dall'autore il 02/11:
--   onda       metri a passi di 0,25 da 0 a 3; "3+" = wave_m 3 e wave_over_max true
--   periodo    corto (<7 s) | medio (7–10 s) | lungo (>10 s) | non_so
--   vento      fasce in nodi: 0-5 | 5-10 | 10-15 | 15-20 | 20-25 | 25+
--   direzione  offshore | cross_off | cross | cross_on | onshore (rispetto alla costa)
--   mare       vetroso | organizzato | mosso | disordinato
--
-- Fotografia del modello: al momento dell'inserimento un trigger copia, per lo spot e
-- l'ora intera più vicina (UTC), i due semafori e i valori del modello. Serve perché la
-- pulizia (scripts/forecast/prune.mts) cancella le righe orarie dopo 2 giorni: senza
-- copia il confronto andrebbe perso. Dato assente ⇒ null (mai un valore inventato).

-- ----------------------------------------------------------------------------
-- Chi è admin: una riga per utente, inserita a mano dall'SQL Editor.
-- RLS attiva senza policy: nessuno la legge dal client, si usa la funzione sotto.
-- ----------------------------------------------------------------------------
create table calibration_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table calibration_admins enable row level security;

create function is_calibration_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from calibration_admins where user_id = auth.uid());
$$;

revoke execute on function is_calibration_admin() from public, anon;
grant execute on function is_calibration_admin() to authenticated;

-- ----------------------------------------------------------------------------
-- Le registrazioni
-- ----------------------------------------------------------------------------
create table calibration_log (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  spot_id bigint not null references spots(id) on delete cascade,
  observed_at timestamptz not null,
  created_at timestamptz not null default now(),

  -- Percepito (null = non compilato)
  wave_m numeric(3, 2) check (wave_m >= 0 and wave_m <= 3 and mod(wave_m * 100, 25) = 0),
  wave_over_max boolean not null default false,
  period_band text check (period_band in ('corto', 'medio', 'lungo', 'non_so')),
  wind_band text check (wind_band in ('0-5', '5-10', '10-15', '15-20', '20-25', '25+')),
  wind_relative text check (wind_relative in ('offshore', 'cross_off', 'cross', 'cross_on', 'onshore')),
  sea_quality text check (sea_quality in ('vetroso', 'organizzato', 'mosso', 'disordinato')),

  -- Il colore che darebbe l'istruttore
  my_color_beginner risk_color not null,
  my_color_surfer risk_color not null,
  note text check (char_length(note) <= 500),

  -- Fotografia del modello (scritta solo dal trigger)
  model_forecast_time timestamptz,
  model_color_beginner risk_color,
  model_color_surfer risk_color,
  model_veto_beginner text,
  model_veto_surfer text,
  model_risk_missing boolean,
  model_wave_m double precision,           -- spot_forecast_derived.swell_effective_height_m
  model_period_s double precision,         -- forecast_cache_marine.swell_wave_period_s
  model_swell_dir_deg double precision,
  model_sea_condition text,
  model_wind_kt double precision,          -- forecast_cache_wind.wind_speed_10m_kt
  model_wind_dir_deg double precision,
  model_fetched_at timestamptz,            -- giro che aveva prodotto il rischio fotografato

  constraint calibration_over_max_needs_3 check (not wave_over_max or wave_m = 3),
  -- Niente osservazioni nel futuro (5 minuti di margine per l'orologio del telefono)
  constraint calibration_not_future check (observed_at <= created_at + interval '5 minutes')
);

create index idx_calibration_log_spot_time on calibration_log (spot_id, observed_at);
create index idx_calibration_log_user on calibration_log (user_id, observed_at desc);

comment on table calibration_log is
  'Diario di calibrazione: osservazione dell''istruttore sul posto + colore che darebbe, con la fotografia del modello alla stessa ora (trigger calibration_log_snapshot). Solo admin (calibration_admins).';

alter table calibration_log enable row level security;

create policy "admin read own" on calibration_log
  for select to authenticated
  using (is_calibration_admin() and user_id = auth.uid());

create policy "admin insert own" on calibration_log
  for insert to authenticated
  with check (is_calibration_admin() and user_id = auth.uid());

create policy "admin delete own" on calibration_log
  for delete to authenticated
  using (is_calibration_admin() and user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- Trigger: fotografia del modello all'ora intera più vicina. Sovrascrive sempre i
-- campi model_* (il client non può scriverli).
-- ----------------------------------------------------------------------------
create function calibration_log_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  t timestamptz := date_trunc('hour', new.observed_at + interval '30 minutes');
  cell bigint;
begin
  new.model_forecast_time := t;
  new.model_color_beginner := null;
  new.model_color_surfer := null;
  new.model_veto_beginner := null;
  new.model_veto_surfer := null;
  new.model_risk_missing := null;
  new.model_wave_m := null;
  new.model_period_s := null;
  new.model_swell_dir_deg := null;
  new.model_sea_condition := null;
  new.model_wind_kt := null;
  new.model_wind_dir_deg := null;
  new.model_fetched_at := null;

  select grid_cell_id into cell from spots where id = new.spot_id;

  -- Rischio: un colore marcato is_missing non conta come colore del modello
  select
    max(case when level_code = 'principiante' and not is_missing then color::text end)::risk_color,
    max(case when level_code = 'praticante' and not is_missing then color::text end)::risk_color,
    max(case when level_code = 'principiante' and not is_missing then veto_reason end),
    max(case when level_code = 'praticante' and not is_missing then veto_reason end),
    case when count(*) = 0 then null else bool_or(is_missing) end,
    max(fetched_at)
  into
    new.model_color_beginner, new.model_color_surfer,
    new.model_veto_beginner, new.model_veto_surfer,
    new.model_risk_missing, new.model_fetched_at
  from forecast_risk
  where spot_id = new.spot_id
    and sport_id = 'surf'
    and level_code in ('principiante', 'praticante')
    and forecast_time = t;

  select swell_effective_height_m, sea_condition
  into new.model_wave_m, new.model_sea_condition
  from spot_forecast_derived
  where spot_id = new.spot_id and forecast_time = t and not is_missing;

  if cell is not null then
    select swell_wave_period_s, swell_wave_direction_deg
    into new.model_period_s, new.model_swell_dir_deg
    from forecast_cache_marine
    where grid_cell_id = cell and forecast_time = t and not is_missing;

    select wind_speed_10m_kt, wind_direction_10m_deg
    into new.model_wind_kt, new.model_wind_dir_deg
    from forecast_cache_wind
    where grid_cell_id = cell and forecast_time = t and not is_missing;
  end if;

  return new;
end;
$$;

revoke execute on function calibration_log_snapshot() from public, anon, authenticated;

create trigger calibration_log_snapshot
  before insert on calibration_log
  for each row execute function calibration_log_snapshot();
