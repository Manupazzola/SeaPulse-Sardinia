-- Nuovo spot: Poetto (Cagliari). Dati confermati dall'autore il 2026-10-01.
-- Orientamento e finestra swell (E-S) sono stime da fonti pubbliche, validate dall'autore.
-- Cella griglia 0,1° più vicina (39.2, 9.2): nuova, la pipeline la legge da grid_cells.

insert into grid_cells (lat, lng) values (39.2, 9.2)
on conflict (lat, lng) do nothing;

insert into spots (
  slug, name, lat, lng, bearing_deg,
  swell_window_label, swell_window_min_deg, swell_window_max_deg, swell_window_wraps,
  bottom_type, visibility, notes, has_asinara_shielding, macro_zone, grid_cell_id
) values (
  'poetto', 'Poetto', 39.2051, 9.1668, 160,
  'E-S', 90, 180, false,
  'sabbia', 'pubblico',
  'Beach break facile con molti picchi. Onde fino a circa 2-2,5 m. Affollato in estate e nei weekend. Dopo i ripascimenti segnalata corrente laterale. Vento favorevole da NW (offshore); Scirocco e Libeccio al traverso',
  false, 'sud', (select id from grid_cells where lat = 39.2 and lng = 9.2)
)
on conflict (slug) do update set
  name = excluded.name,
  lat = excluded.lat,
  lng = excluded.lng,
  bearing_deg = excluded.bearing_deg,
  swell_window_label = excluded.swell_window_label,
  swell_window_min_deg = excluded.swell_window_min_deg,
  swell_window_max_deg = excluded.swell_window_max_deg,
  swell_window_wraps = excluded.swell_window_wraps,
  bottom_type = excluded.bottom_type,
  visibility = excluded.visibility,
  notes = excluded.notes,
  has_asinara_shielding = excluded.has_asinara_shielding,
  macro_zone = excluded.macro_zone,
  grid_cell_id = excluded.grid_cell_id;
