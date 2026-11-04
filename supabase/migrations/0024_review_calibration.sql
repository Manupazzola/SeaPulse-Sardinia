-- Calibrazione S3 (04/11/2026, ok dell'autore): le recensioni "✓ sul posto" come dati
-- di calibrazione.
--
-- 1. Nella chiusura della sessione l'utente può dire, con scelte rapide e facoltative:
--      onda       piatto | 0-0.5 | 0.5-1 | 1-1.5 | 1.5-2 | 2+   (fasce larghe: decisione
--                 dell'autore 04/11, chi non è istruttore stima male l'altezza)
--      vento      0-5 | 5-10 | 10-15 | 15-20 | 20-25 | 25+       (nodi, come il diario)
--      mare       vetroso | organizzato | mosso | disordinato    (come il diario)
--      per te     facile | giusta | impegnativa | troppo
--    Sono pubblici nella recensione (decisione dell'autore 04/11) e segnalabili come
--    "falsa" come il testo.
-- 2. Fotografia del modello (come calibration_log, 0021–0023): quando la recensione
--    viene scritta o cambiata, un trigger copia per lo spot e l'ora intera più vicina
--    all'ingresso in acqua (UTC) i due semafori, l'onda allo spot e al largo, il vento
--    combinato e dei tre modelli. Serve perché la pulizia cancella le ore dopo 2 giorni.
--    I campi model_* li scrive solo il trigger: un valore mandato dal client si scarta.
-- 3. calibration_reviews(): l'admin della calibrazione legge le recensioni utili
--    (sessione verificata, chiusa, almeno 15 minuti, non nascosta) senza user_id.
--    La posizione resta mai salvata (0014).

alter table sessions
  add column review_wave_band text
    check (review_wave_band in ('piatto', '0-0.5', '0.5-1', '1-1.5', '1.5-2', '2+')),
  add column review_wind_band text
    check (review_wind_band in ('0-5', '5-10', '10-15', '15-20', '20-25', '25+')),
  add column review_sea_quality text
    check (review_sea_quality in ('vetroso', 'organizzato', 'mosso', 'disordinato')),
  add column review_feeling text
    check (review_feeling in ('facile', 'giusta', 'impegnativa', 'troppo')),

  -- Fotografia del modello (scritta solo dal trigger)
  add column model_forecast_time timestamptz,
  add column model_color_beginner risk_color,
  add column model_color_surfer risk_color,
  add column model_risk_missing boolean,
  add column model_wave_m double precision,          -- spot_forecast_derived.swell_effective_height_m
  add column model_wave_cmems_m double precision,    -- forecast_cache_marine.wave_height_cmems_m
  add column model_wave_wam_m double precision,      -- forecast_cache_marine.wave_height_wam_m
  add column model_sea_condition text,
  add column model_wind_kt double precision,         -- forecast_cache_wind.wind_speed_10m_kt
  add column model_wind_icon2i_kt double precision,
  add column model_wind_iconeu_kt double precision,
  add column model_wind_ecmwf_kt double precision,
  add column model_fetched_at timestamptz;

create or replace function sessions_review_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  t timestamptz;
  cell bigint;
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

  select grid_cell_id into cell from spots where id = new.spot_id;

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
    where grid_cell_id = cell and forecast_time = t and not is_missing;

    select wind_speed_10m_kt, wind_kt_icon2i, wind_kt_iconeu, wind_kt_ecmwf
    into new.model_wind_kt, new.model_wind_icon2i_kt, new.model_wind_iconeu_kt, new.model_wind_ecmwf_kt
    from forecast_cache_wind
    where grid_cell_id = cell and forecast_time = t and not is_missing;
  end if;

  return new;
end;
$$;

revoke execute on function sessions_review_snapshot() from public, anon, authenticated;

-- Indipendente da sessions_verify_location (non legge né scrive verified/coordinate)
create trigger sessions_review_snapshot
  before insert or update on sessions
  for each row execute function sessions_review_snapshot();

-- ----------------------------------------------------------------------------
-- Recensioni pubbliche: in più le quattro scelte rapide (mai i model_*)
-- ----------------------------------------------------------------------------
drop function if exists spot_reviews(bigint, int, int);

create function spot_reviews(p_spot_id bigint, p_limit int default 20, p_offset int default 0)
returns table (
  id bigint,
  started_at timestamptz,
  crowd_level text,
  perceived_conditions text,
  review_wave_band text,
  review_wind_band text,
  review_sea_quality text,
  review_feeling text,
  author_name text,
  author_avatar_url text,
  author_sessions int,
  author_reviews int,
  author_flagged boolean,
  verified boolean,
  is_mine boolean,
  already_reported boolean,
  total_count int
)
language sql
stable
security definer
set search_path = public
as $$
  with hidden as (
    select session_id
    from review_reports
    group by session_id
    having count(*) >= review_hidden_threshold()
  ),
  reviews as (
    select s.*
    from sessions s
    where s.spot_id = p_spot_id
      and s.review_submitted
      and s.ended_at is not null
      and s.id not in (select session_id from hidden)
  ),
  author_stats as (
    select s.user_id,
           count(*) filter (where s.ended_at is not null)::int as sessions,
           count(*) filter (where s.ended_at is not null and s.review_submitted)::int as reviews,
           bool_or(s.id in (select session_id from hidden)) as flagged
    from sessions s
    where s.user_id in (select user_id from reviews)
    group by s.user_id
  )
  select r.id,
         r.started_at,
         r.crowd_level,
         r.perceived_conditions,
         r.review_wave_band,
         r.review_wind_band,
         r.review_sea_quality,
         r.review_feeling,
         case when coalesce(p.anonymous_reviews, false) then 'Surfista'
              else coalesce(p.display_name, 'Surfista') end,
         case when coalesce(p.anonymous_reviews, false) then null else p.avatar_url end,
         a.sessions,
         a.reviews,
         a.flagged,
         r.verified,
         coalesce(r.user_id = auth.uid(), false),
         exists (select 1 from review_reports rr where rr.session_id = r.id and rr.reporter_id = auth.uid()),
         (count(*) over ())::int
  from reviews r
  left join profiles p on p.user_id = r.user_id
  join author_stats a on a.user_id = r.user_id
  order by r.started_at desc
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
$$;

revoke all on function spot_reviews(bigint, int, int) from public;
grant execute on function spot_reviews(bigint, int, int) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- Per il confronto dell'admin: solo recensioni verificate, chiuse, di almeno
-- 15 minuti (MIN_SESSION_MINUTES in useSession.ts), non nascoste dalle
-- segnalazioni, con almeno una scelta rapida. Niente user_id né testo.
-- ----------------------------------------------------------------------------
create function calibration_reviews()
returns table (
  id bigint,
  spot_id bigint,
  started_at timestamptz,
  review_wave_band text,
  review_wind_band text,
  review_sea_quality text,
  review_feeling text,
  model_forecast_time timestamptz,
  model_color_beginner risk_color,
  model_color_surfer risk_color,
  model_risk_missing boolean,
  model_wave_m double precision,
  model_wave_cmems_m double precision,
  model_wave_wam_m double precision,
  model_sea_condition text,
  model_wind_kt double precision,
  model_wind_icon2i_kt double precision,
  model_wind_iconeu_kt double precision,
  model_wind_ecmwf_kt double precision
)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.spot_id, s.started_at,
         s.review_wave_band, s.review_wind_band, s.review_sea_quality, s.review_feeling,
         s.model_forecast_time, s.model_color_beginner, s.model_color_surfer, s.model_risk_missing,
         s.model_wave_m, s.model_wave_cmems_m, s.model_wave_wam_m, s.model_sea_condition,
         s.model_wind_kt, s.model_wind_icon2i_kt, s.model_wind_iconeu_kt, s.model_wind_ecmwf_kt
  from sessions s
  where is_calibration_admin()
    and s.spot_id is not null
    and s.verified
    and s.review_submitted
    and s.ended_at is not null
    and s.ended_at - s.started_at >= interval '15 minutes'
    and (s.review_wave_band is not null or s.review_wind_band is not null
         or s.review_sea_quality is not null or s.review_feeling is not null)
    and s.id not in (
      select session_id from review_reports
      group by session_id
      having count(*) >= review_hidden_threshold()
    )
  order by s.started_at desc;
$$;

revoke execute on function calibration_reviews() from public, anon;
grant execute on function calibration_reviews() to authenticated;
