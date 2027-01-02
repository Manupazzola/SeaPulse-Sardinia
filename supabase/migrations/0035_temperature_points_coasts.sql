-- Temperature sulla mappa anche a ovest, sud ed est (richiesta dell'autore, 02/01/2027):
-- prima i badge erano solo sul versante nord. Solo dati, lo schema non cambia.
--
-- Dieci coppie distribuite lungo la costa: a terra la temperatura dell'ARIA, al largo quella
-- dell'ACQUA (come 0010). Ogni punto ha la sua cella: la pipeline la legge da grid_cells al
-- giro successivo; fino ad allora il badge mostra "–", mai un valore inventato.
-- Posizioni controllate sulla costa da src/lib/home/temperaturePoints.test.ts.
-- Si può rilanciare senza creare doppioni.
create temporary table new_points (slug text, name text, lat double precision, lng double precision, measure text);

insert into new_points (slug, name, lat, lng, measure) values
  ('alghero', 'Alghero', 40.58, 8.37, 'aria'),
  ('largo-alghero', 'Al largo di Alghero', 40.50, 8.20, 'acqua'),
  ('oristano', 'Oristano', 39.92, 8.62, 'aria'),
  ('largo-oristano', 'Al largo di Oristano', 39.92, 8.28, 'acqua'),
  ('gonnesa', 'Gonnesa', 39.27, 8.47, 'aria'),
  ('largo-gonnesa', 'Al largo di Gonnesa', 39.33, 8.26, 'acqua'),
  ('sant-anna-arresi', 'Sant''Anna Arresi', 39.02, 8.65, 'aria'),
  ('largo-sant-anna-arresi', 'Al largo di Sant''Anna Arresi', 38.84, 8.62, 'acqua'),
  ('cagliari', 'Cagliari', 39.26, 9.08, 'aria'),
  ('largo-cagliari', 'Al largo di Cagliari', 39.05, 9.13, 'acqua'),
  ('villasimius', 'Villasimius', 39.16, 9.50, 'aria'),
  ('largo-villasimius', 'Al largo di Villasimius', 39.02, 9.50, 'acqua'),
  ('muravera', 'Muravera', 39.42, 9.56, 'aria'),
  ('largo-muravera', 'Al largo di Muravera', 39.42, 9.77, 'acqua'),
  ('tortoli', 'Tortolì', 39.92, 9.64, 'aria'),
  ('largo-tortoli', 'Al largo di Tortolì', 39.92, 9.84, 'acqua'),
  ('orosei', 'Orosei', 40.37, 9.68, 'aria'),
  ('largo-orosei', 'Al largo di Orosei', 40.37, 9.88, 'acqua'),
  ('san-teodoro', 'San Teodoro', 40.77, 9.64, 'aria'),
  ('largo-san-teodoro', 'Al largo di San Teodoro', 40.80, 9.85, 'acqua');

insert into grid_cells (lat, lng)
select p.lat, p.lng from new_points p
where not exists (select 1 from grid_cells g where g.lat = p.lat and g.lng = p.lng);

insert into temperature_points (slug, name, lat, lng, grid_cell_id, measure)
select p.slug, p.name, p.lat, p.lng, g.id, p.measure
from new_points p join grid_cells g on g.lat = p.lat and g.lng = p.lng
on conflict (slug) do nothing;

drop table new_points;
