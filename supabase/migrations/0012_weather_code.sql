-- Codice meteo WMO (Open-Meteo `weather_code`) per ora e cella: serve
-- all'avviso temporali (95 temporale, 96/99 con grandine) nella scheda spot,
-- nel dettaglio orario e sui cerchi delle zone. Arriva dalla stessa chiamata
-- Open-Meteo Weather già usata per vento/nuvole/pioggia: nessuna richiesta in più.
alter table forecast_cache_wind add column if not exists weather_code smallint;
