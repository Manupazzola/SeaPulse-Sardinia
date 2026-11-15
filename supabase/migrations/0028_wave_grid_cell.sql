-- 0028 — Punto dati del mare separato dal vento (15/11/2026, decisione dell'autore).
-- Per alcuni spot la cella a 0,1° prende il mare dall'altra parte di una punta: l'autore
-- indica il nodo del modello d'onda da usare (COSE DA UMANO/Schede spot/
-- SeaPulse_schede_complete_15nov/_punti_dati_onda_nuovi.csv), che può stare lontano dallo
-- spot (Li Putzi: 17 km). Il vento invece va preso vicino allo spot.
-- Colonna nuova, facoltativa: spots.wave_grid_cell_id = cella da cui lo spot legge il MARE
-- (onda, periodo, direzione, temperatura dell'acqua). Null = la stessa del vento
-- (grid_cell_id), cioè come prima. Il vento e il meteo restano sempre su grid_cell_id.
-- La scrive scripts/add-spot.mts. Rieseguibile.
-- In più: le due fotografie del modello (diario di calibrazione e recensioni) leggono il
-- mare dalla stessa cella dell'app; il resto delle funzioni è identico a 0023 e 0024.

begin;

alter table spots add column if not exists wave_grid_cell_id bigint references grid_cells(id);

comment on column spots.wave_grid_cell_id is
  'Cella da cui lo spot legge il mare, se diversa da grid_cell_id (vento). Null = la stessa.';

create or replace function calibration_log_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  t timestamptz := date_trunc('hour', new.observed_at + interval '30 minutes');
  cell bigint;
  wave_cell bigint;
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
  new.model_wave_cmems_m := null;
  new.model_wave_wam_m := null;
  new.model_sea_condition := null;
  new.model_wind_kt := null;
  new.model_wind_dir_deg := null;
  new.model_wind_icon2i_kt := null;
  new.model_wind_iconeu_kt := null;
  new.model_wind_ecmwf_kt := null;
  new.model_fetched_at := null;

  select grid_cell_id, coalesce(wave_grid_cell_id, grid_cell_id) into cell, wave_cell
  from spots where id = new.spot_id;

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
    select swell_wave_period_s, swell_wave_direction_deg, wave_height_cmems_m, wave_height_wam_m
    into new.model_period_s, new.model_swell_dir_deg, new.model_wave_cmems_m, new.model_wave_wam_m
    from forecast_cache_marine
    where grid_cell_id = wave_cell and forecast_time = t and not is_missing;

    select wind_speed_10m_kt, wind_direction_10m_deg, wind_kt_icon2i, wind_kt_iconeu, wind_kt_ecmwf
    into new.model_wind_kt, new.model_wind_dir_deg,
         new.model_wind_icon2i_kt, new.model_wind_iconeu_kt, new.model_wind_ecmwf_kt
    from forecast_cache_wind
    where grid_cell_id = cell and forecast_time = t and not is_missing;
  end if;

  return new;
end;
$$;

create or replace function sessions_review_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  t timestamptz;
  cell bigint;
  wave_cell bigint;
  recompute boolean;
begin
  if tg_op = 'INSERT' then
    recompute := new.review_submitted;
  else
    -- Si rifà la foto solo se cambia qualcosa che la riguarda; altrimenti resta quella
    -- di prima (dopo 2 giorni le ore orarie non ci sono più: rifarla darebbe null).
    recompute := new.review_submitted and (
      not old.review_submitted
      or new.started_at is distinct from old.started_at
      or new.spot_id is distinct from old.spot_id
      or new.review_wave_band is distinct from old.review_wave_band
      or new.review_wind_band is distinct from old.review_wind_band
      or new.review_sea_quality is distinct from old.review_sea_quality
      or new.review_feeling is distinct from old.review_feeling
    );
  end if;

  if not recompute then
    if tg_op = 'INSERT' or not new.review_submitted then
      new.model_forecast_time := null;
      new.model_color_beginner := null;
      new.model_color_surfer := null;
      new.model_risk_missing := null;
      new.model_wave_m := null;
      new.model_wave_cmems_m := null;
      new.model_wave_wam_m := null;
      new.model_sea_condition := null;
      new.model_wind_kt := null;
      new.model_wind_icon2i_kt := null;
      new.model_wind_iconeu_kt := null;
      new.model_wind_ecmwf_kt := null;
      new.model_fetched_at := null;
    else
      new.model_forecast_time := old.model_forecast_time;
      new.model_color_beginner := old.model_color_beginner;
      new.model_color_surfer := old.model_color_surfer;
      new.model_risk_missing := old.model_risk_missing;
      new.model_wave_m := old.model_wave_m;
      new.model_wave_cmems_m := old.model_wave_cmems_m;
      new.model_wave_wam_m := old.model_wave_wam_m;
      new.model_sea_condition := old.model_sea_condition;
      new.model_wind_kt := old.model_wind_kt;
      new.model_wind_icon2i_kt := old.model_wind_icon2i_kt;
      new.model_wind_iconeu_kt := old.model_wind_iconeu_kt;
      new.model_wind_ecmwf_kt := old.model_wind_ecmwf_kt;
      new.model_fetched_at := old.model_fetched_at;
    end if;
    return new;
  end if;

  t := date_trunc('hour', new.started_at + interval '30 minutes');
  new.model_forecast_time := t;
  new.model_color_beginner := null;
  new.model_color_surfer := null;
  new.model_risk_missing := null;
  new.model_wave_m := null;
  new.model_wave_cmems_m := null;
  new.model_wave_wam_m := null;
  new.model_sea_condition := null;
  new.model_wind_kt := null;
  new.model_wind_icon2i_kt := null;
  new.model_wind_iconeu_kt := null;
  new.model_wind_ecmwf_kt := null;
  new.model_fetched_at := null;

  if new.spot_id is null then
    return new;
  end if;

  select grid_cell_id, coalesce(wave_grid_cell_id, grid_cell_id) into cell, wave_cell
  from spots where id = new.spot_id;

  -- Un colore marcato is_missing non conta come colore del modello
  select
    max(case when level_code = 'principiante' and not is_missing then color::text end)::risk_color,
    max(case when level_code = 'praticante' and not is_missing then color::text end)::risk_color,
    case when count(*) = 0 then null else bool_or(is_missing) end,
    max(fetched_at)
  into new.model_color_beginner, new.model_color_surfer, new.model_risk_missing, new.model_fetched_at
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
    select wave_height_cmems_m, wave_height_wam_m
    into new.model_wave_cmems_m, new.model_wave_wam_m
    from forecast_cache_marine
    where grid_cell_id = wave_cell and forecast_time = t and not is_missing;

    select wind_speed_10m_kt, wind_kt_icon2i, wind_kt_iconeu, wind_kt_ecmwf
    into new.model_wind_kt, new.model_wind_icon2i_kt, new.model_wind_iconeu_kt, new.model_wind_ecmwf_kt
    from forecast_cache_wind
    where grid_cell_id = cell and forecast_time = t and not is_missing;
  end if;

  return new;
end;
$$;

commit;

-- Controllo atteso: gli spot col mare preso altrove
-- select slug, grid_cell_id, wave_grid_cell_id from spots where wave_grid_cell_id is not null;
