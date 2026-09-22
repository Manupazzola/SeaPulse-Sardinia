-- Punti "solo temperatura mare" sulla mappa principale (richiesta esplicita
-- dell'utente): badge minuscoli, sempre visibili, indipendenti dal toggle
-- vento/onde delle zone kayak. Riusano le celle griglia già scaricate dal
-- cron per vento/onde in quella zona — nessuna nuova chiamata Open-Meteo,
-- solo un puntatore in più a dati già in cache (forecast_cache_marine).
create table temperature_points (
  id bigint generated always as identity primary key,
  slug text not null unique,
  name text not null,
  lat double precision not null,
  lng double precision not null,
  grid_cell_id bigint not null references grid_cells(id) on delete cascade
);

alter table temperature_points enable row level security;
create policy "public read" on temperature_points for select using (true);

insert into temperature_points (slug, name, lat, lng, grid_cell_id) values
  ('golfo-asinara', 'Golfo dell''Asinara', 40.80, 8.50, (select id from grid_cells where lat = 40.8 and lng = 8.5)),
  ('castelsardo', 'Castelsardo', 40.90, 8.70, (select id from grid_cells where lat = 40.9 and lng = 8.7)),
  ('badesi', 'Badesi', 41.00, 8.90, (select id from grid_cells where lat = 41.0 and lng = 8.9));
