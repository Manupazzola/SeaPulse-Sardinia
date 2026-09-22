-- Prima l'offset "verso terra" era calcolato a runtime in MapView.tsx per
-- OGNI punto — non funziona più ora che alcuni punti vogliono stare al
-- largo invece che in entroterra (richiesta utente). Si semplifica: da qui
-- in poi lat/lng è già la posizione finale del badge, decisa punto per
-- punto; grid_cell_id resta libero di puntare altrove per il dato vero
-- (di solito una cella sul mare vicina, comunque).
--
-- I 3 punti esistenti: lat spostata di ~0,036° (i 4km verso terra prima
-- calcolati via destinationPoint) per restare visivamente dove erano.
update temperature_points set lat = 40.774 where slug = 'sotto-porto-torres';
update temperature_points set lat = 40.944 where slug = 'sotto-badesi';
update temperature_points set lat = 41.064 where slug = 'est-aglientu';

-- 3 nuovi punti "al largo" (richiesta esplicita utente): qui lat/lng del
-- punto E della cella griglia coincidono, è già in mare aperto.
insert into grid_cells (lat, lng) values
  (40.93, 8.40),
  (41.14, 8.90),
  (41.28, 9.19);

insert into temperature_points (slug, name, lat, lng, grid_cell_id) values
  ('largo-porto-torres', 'Al largo di Porto Torres', 40.93, 8.40,
    (select id from grid_cells where lat = 40.93 and lng = 8.40)),
  ('largo-isola-rossa', 'Al largo dell''Isola Rossa', 41.14, 8.90,
    (select id from grid_cells where lat = 41.14 and lng = 8.90)),
  ('largo-santa-teresa', 'Al largo di Santa Teresa di Gallura', 41.28, 9.19,
    (select id from grid_cells where lat = 41.28 and lng = 9.19));
