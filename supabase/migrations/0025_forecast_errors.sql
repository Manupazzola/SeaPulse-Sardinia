-- Errori di previsione contro osservazioni vere (S5 calibrazione automatica, 2026-11-05).
-- Ok dell'autore il 05/11. Solo informativo: semafori, soglie e pipeline del rischio invariati.
--
-- Ogni giro della pipeline (scripts/forecast/verify.mts):
--   1. tiene nello storage privato "verification" la previsione di questo giro sui punti
--      di osservazione (fino a 72 h avanti, 5 giorni poi si cancella);
--   2. scarica le osservazioni delle ultime 72 h (pipeline/observations.py):
--        vento  METAR di Alghero (LIEA), Olbia (LIEO), Cagliari (LIEE), aviationweather.gov
--        onde   boa Copernicus Marine In Situ di Bonifacio (6100023, Cerema), H1/3
--   3. per ogni ora osservata e ogni giro che l'aveva prevista salva SOLO l'errore
--      (previsto − osservato) per modello, più il valore osservato.
-- Stazioni e soglie di lettura in src/lib/verification/. Nessun dato inventato: modello o
-- osservazione assenti ⇒ null; una riga senza nessun errore non si scrive.

create table forecast_errors (
  id bigint generated always as identity primary key,
  station_code text not null,                 -- LIEA | LIEO | LIEE | 6100023 (src/lib/verification/stations.ts)
  valid_time timestamptz not null,            -- ora intera osservata (UTC)
  issued_at timestamptz not null,             -- ora del giro della pipeline che l'aveva prevista
  lead_h smallint not null check (lead_h between 1 and 72),

  -- vento (METAR, nodi; direzione da cui soffia, null se variabile o calma)
  obs_wind_kt real,
  obs_wind_dir_deg smallint check (obs_wind_dir_deg between 0 and 360),
  err_wind_kt real,                           -- serie combinata (quella che usa il motore)
  err_wind_icon2i_kt real,
  err_wind_iconeu_kt real,
  err_wind_ecmwf_kt real,
  err_dir_deg smallint check (err_dir_deg between -180 and 180),  -- differenza più corta, + = in senso orario
  err_dir_icon2i_deg smallint check (err_dir_icon2i_deg between -180 and 180),
  err_dir_iconeu_deg smallint check (err_dir_iconeu_deg between -180 and 180),
  err_dir_ecmwf_deg smallint check (err_dir_ecmwf_deg between -180 and 180),

  -- onde (boa, metri: H1/3 contro altezza significativa del modello)
  obs_wave_m real,
  err_wave_cmems_m real,
  err_wave_wam_m real,

  created_at timestamptz not null default now(),
  unique (station_code, valid_time, issued_at)
);

create index idx_forecast_errors_valid on forecast_errors (valid_time);

-- Nessuna lettura dal client: scrive solo la pipeline (service role), l'admin legge il
-- riepilogo con la funzione sotto.
alter table forecast_errors enable row level security;

-- Riepilogo per stazione, anticipo (0 = 1–24 h, 1 = 25–48 h, 2 = 49–72 h), grandezza e
-- modello: quante ore, errore medio (+ = il modello sovrastima) ed errore assoluto medio.
-- La direzione conta solo con vento osservato ≥ p_min_dir_kt (sotto è poco significativa).
-- p_days null = tutto lo storico.
create function forecast_error_summary(p_days integer default 30, p_min_dir_kt double precision default 5)
returns table (
  station_code text,
  lead_bin smallint,
  quantity text,
  model text,
  n bigint,
  bias double precision,
  mae double precision
)
language sql
stable
security definer
set search_path = public
as $$
  select e.station_code,
         ((e.lead_h - 1) / 24)::smallint as lead_bin,
         v.quantity,
         v.model,
         count(*) as n,
         avg(v.err) as bias,
         avg(abs(v.err)) as mae
  from forecast_errors e
  cross join lateral (values
    ('wind_kt', 'combined', e.err_wind_kt::double precision),
    ('wind_kt', 'icon2i', e.err_wind_icon2i_kt::double precision),
    ('wind_kt', 'iconeu', e.err_wind_iconeu_kt::double precision),
    ('wind_kt', 'ecmwf', e.err_wind_ecmwf_kt::double precision),
    ('wind_dir_deg', 'combined', case when e.obs_wind_kt >= p_min_dir_kt then e.err_dir_deg::double precision end),
    ('wind_dir_deg', 'icon2i', case when e.obs_wind_kt >= p_min_dir_kt then e.err_dir_icon2i_deg::double precision end),
    ('wind_dir_deg', 'iconeu', case when e.obs_wind_kt >= p_min_dir_kt then e.err_dir_iconeu_deg::double precision end),
    ('wind_dir_deg', 'ecmwf', case when e.obs_wind_kt >= p_min_dir_kt then e.err_dir_ecmwf_deg::double precision end),
    ('wave_m', 'cmems', e.err_wave_cmems_m::double precision),
    ('wave_m', 'wam', e.err_wave_wam_m::double precision)
  ) as v(quantity, model, err)
  where is_calibration_admin()
    and v.err is not null
    and (p_days is null or e.valid_time >= now() - make_interval(days => p_days))
  group by e.station_code, 2, v.quantity, v.model
  order by e.station_code, 2, v.quantity, v.model;
$$;

revoke execute on function forecast_error_summary(integer, double precision) from public, anon;
grant execute on function forecast_error_summary(integer, double precision) to authenticated;
