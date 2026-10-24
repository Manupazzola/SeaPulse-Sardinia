-- Indice di accordo tra modelli (fase 1, S1, 24/10/2026, soglie confermate dall'autore).
--
-- Per ogni cella e ora si salvano i valori GREZZI di ciascun modello, non un giudizio:
-- il grado di accordo (buono/medio/scarso) lo calcola src/lib/engine/modelAgreement.ts,
-- così le soglie si possono cambiare senza riscrivere i dati.
--   vento: ICON-2I (0–72 h), ICON-EU (0–120 h), ECMWF IFS (0–192 h), velocità in nodi
--          e direzione di provenienza in gradi, già alla stessa ora (passi di 3–6 h
--          interpolati come nella serie fusa);
--   onde:  altezza significativa totale di Copernicus Marine (Mediterraneo) ed ECMWF WAM.
-- Null = quel modello non copre quell'ora o è caduto: mai un valore inventato.
-- Non contano per is_missing (sono informativi) e non cambiano semafori né finestre.

alter table forecast_cache_wind
  add column wind_kt_icon2i double precision,
  add column wind_kt_iconeu double precision,
  add column wind_kt_ecmwf double precision,
  add column wind_dir_icon2i_deg double precision,
  add column wind_dir_iconeu_deg double precision,
  add column wind_dir_ecmwf_deg double precision;

alter table forecast_cache_marine
  add column wave_height_cmems_m double precision,
  add column wave_height_wam_m double precision;
