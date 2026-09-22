-- Probabilità di pioggia (Open-Meteo "precipitation_probability"), stessa
-- chiamata già usata per vento/nuvole/mm pioggia — solo un campo in più.
-- Usata per la funzione nuvole/pioggia nella scheda spot (feature freemium
-- non ancora gated, vedi src/lib/home/featureGates.ts).
alter table forecast_cache_wind add column precipitation_probability_pct double precision;
