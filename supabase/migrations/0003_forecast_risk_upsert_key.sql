-- SeaPulse — chiave unica upsert-abile per forecast_risk
--
-- I due indici unique PARZIALI (uq_forecast_risk_spot/zone, uno per ciascuna
-- colonna nullable) non sono utilizzabili dall'upsert standard di PostgREST/
-- supabase-js: Postgres richiede che l'ON CONFLICT specifichi lo stesso
-- predicato WHERE dell'indice parziale, cosa che l'API upsert non espone.
--
-- Soluzione: una colonna generata che combina le due chiavi (spot positivo,
-- zona negativo — non collidono mai, sono sequenze identity separate) e un
-- solo indice unique NON parziale su di essa. Il vincolo di esclusività
-- spot/zona (forecast_risk_single_location) resta invariato.

alter table forecast_risk
  add column location_id bigint generated always as (coalesce(spot_id, -kayak_zone_id)) stored;

drop index uq_forecast_risk_spot;
drop index uq_forecast_risk_zone;

create unique index uq_forecast_risk_location
  on forecast_risk (location_id, sport_id, level_code, forecast_time);

comment on column forecast_risk.location_id is
  'spot_id se non null, altrimenti -kayak_zone_id. Solo per permettere upsert su ON CONFLICT: mai referenziare da codice applicativo, usare spot_id/kayak_zone_id.';
