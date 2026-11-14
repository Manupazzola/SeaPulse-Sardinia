-- 0027 — Copertura per spot: quanta parte dello swell del largo arriva allo spot,
-- per direzione (file dell'autore del 14/11/2026, COSE DA UMANO/SeaPulse_copertura/).
-- Colonna nuova, facoltativa: 72 fattori da 0 a 1, uno ogni 5° di provenienza dello
-- swell (indice 0 = da nord, 1 = da 5°, … 71 = da 355°), riga "mare_lungo" del CSV.
-- Null = nessuna copertura: lo spot resta com'è oggi (tabella dell'Asinara se
-- has_asinara_shielding, altrimenti swell pieno). Dove c'è, il motore la usa al posto
-- della tabella dell'Asinara (src/lib/engine/swellCoverage.ts).
-- I valori li scrive scripts/add-spot.mts dalle schede. Rieseguibile.

begin;

alter table spots add column if not exists swell_coverage jsonb;

alter table spots drop constraint if exists spots_swell_coverage_shape;
alter table spots add constraint spots_swell_coverage_shape
  check (
    swell_coverage is null
    or (jsonb_typeof(swell_coverage) = 'array' and jsonb_array_length(swell_coverage) = 72)
  );

comment on column spots.swell_coverage is
  'Copertura: 72 fattori 0-1, uno ogni 5 gradi di provenienza dello swell (0 = N). Null = non calcolata.';

commit;

-- Controllo atteso: quanti spot hanno la copertura
-- select count(*) filter (where swell_coverage is not null) as con, count(*) as tutti from spots;
