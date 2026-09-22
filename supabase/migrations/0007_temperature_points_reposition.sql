-- Riposizionamento punti temperatura (richiesta utente) su nomi di luogo
-- precisi: nuove celle griglia dedicate invece di forzare il riuso di quelle
-- già legate agli spot — il cron le prende in automatico al giro successivo,
-- nessuna chiamata Open-Meteo da aggiungere a mano.
insert into grid_cells (lat, lng) values
  (40.81, 8.42),
  (40.98, 8.87),
  (41.10, 9.20);

update temperature_points set
  slug = 'sotto-porto-torres',
  name = 'Sotto Porto Torres',
  lat = 40.81,
  lng = 8.42,
  grid_cell_id = (select id from grid_cells where lat = 40.81 and lng = 8.42)
  where slug = 'golfo-asinara';

update temperature_points set
  slug = 'sotto-badesi',
  name = 'Sotto Badesi',
  lat = 40.98,
  lng = 8.87,
  grid_cell_id = (select id from grid_cells where lat = 40.98 and lng = 8.87)
  where slug = 'castelsardo';

update temperature_points set
  slug = 'est-aglientu',
  name = 'Est di Aglientu',
  lat = 41.10,
  lng = 9.20,
  grid_cell_id = (select id from grid_cells where lat = 41.10 and lng = 9.20)
  where slug = 'badesi';
