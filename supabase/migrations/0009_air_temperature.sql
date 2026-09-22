-- Correzione: i 3 punti "al largo" dovevano mostrare la temperatura
-- dell'ARIA, non del mare (errore nella prima implementazione — mostravano
-- tutti e 6 la stessa grandezza, sea_water_temperature_c, da qui i valori
-- sospettosamente identici segnalati dall'utente).
--
-- temperature_2m arriva dalla stessa chiamata Open-Meteo Weather già usata
-- per vento/nuvole/pioggia, un campo in più sulla stessa tabella.
alter table forecast_cache_wind add column air_temperature_2m_c double precision;

-- Ogni punto temperatura ora dichiara esplicitamente cosa misura, invece di
-- essere sempre "temperatura mare" per costruzione.
alter table temperature_points add column measure text not null default 'acqua'
  check (measure in ('acqua', 'aria'));
alter table temperature_points alter column measure drop default;

update temperature_points set measure = 'aria'
  where slug in ('largo-porto-torres', 'largo-isola-rossa', 'largo-santa-teresa');
