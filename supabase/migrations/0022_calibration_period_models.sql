-- Diario di calibrazione, seguito (02/11/2026, ok dell'autore): porta nel diario le due
-- funzioni della vecchia pagina "Prove onde" (artifact su claude.ai, cancellata):
--   1. periodo misurato col cronometro delle creste, in secondi (period_s). La fascia
--      (period_band) resta: il cronometro la sceglie da solo, a mano vale come prima.
--      Limiti 2–25 s: solo contro tocchi sbagliati, come nella vecchia pagina.
--   2. fotografia anche delle due altezze d'onda al largo per modello (Copernicus Marine
--      ed ECMWF WAM, colonne di 0020 in forecast_cache_marine) per vedere quale ci prende.
-- Il trigger è lo stesso di 0021 con in più le due altezze (sempre azzerate, poi lette
-- all'ora intera più vicina, solo se la riga non è is_missing).

alter table calibration_log
  add column period_s numeric(3, 1) check (period_s >= 2 and period_s <= 25),
  add column model_wave_cmems_m double precision,  -- forecast_cache_marine.wave_height_cmems_m
  add column model_wave_wam_m double precision;    -- forecast_cache_marine.wave_height_wam_m

create or replace function calibration_log_snapshot()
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
  new.model_wave_cmems_m := null;
  new.model_wave_wam_m := null;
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
    select swell_wave_period_s, swell_wave_direction_deg, wave_height_cmems_m, wave_height_wam_m
    into new.model_period_s, new.model_swell_dir_deg, new.model_wave_cmems_m, new.model_wave_wam_m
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
