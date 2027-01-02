-- SeaPulse — seed data
-- Riferimento: SeaPulse_project_brief_v3_final.md
--
-- ATTENZIONE — assunzioni da validare con l'utente prima di fidarsi ciecamente
-- dei colori prodotti dal motore (vedi assumption_note sulle singole righe):
--   1. ~~Vento cross-shore sotto 7 nodi = giallo~~ confermato dall'istruttore il 05/11/2026.
--   2. ~~Vento onshore giallo esteso fino a 22 nodi~~ deciso dall'istruttore il 05/11/2026:
--      giallo 10-15, rosso da 15.
--   3. Veto vento offshore forte per kayak/SUP: il brief menziona il veto ma non dà
--      un numero esplicito diverso dalla soglia rossa generica già definita in
--      questa tabella. Nel motore, il veto andrà applicato quando il vento è
--      classificato offshore E la banda vento generica risulta già rossa (nessun
--      nuovo numero inventato, solo la combinazione dei due dati esistenti).
--   4. Finestre swell "a punto singolo" (es. "NW" per Lu Bagnu Right/Left, La Ciaccia):
--      salvate come min=max (nessuna ampiezza), il motore dovrà decidere una
--      tolleranza in fase di implementazione — non inventata qui.
--
-- Questo script è pensato per essere rieseguibile senza errori (usa ON CONFLICT
-- DO UPDATE sulle tabelle con una chiave naturale, così gli id restano stabili
-- tra un run e l'altro). L'unica eccezione è `thresholds`, che non ha una chiave
-- naturale comoda: lì si cancella e si reinserisce, sicuro perché nessuna altra
-- tabella referenzia thresholds.id.

-- ============================================================================
-- SPORTS & LIVELLI
-- ============================================================================

insert into sports (id, name) values
  ('surf', 'Surf'),
  ('kayak', 'Kayak'),
  ('sup', 'SUP')
on conflict (id) do update set name = excluded.name;

insert into sport_levels (sport_id, code, level_order, label) values
  ('surf', 'principiante', 1, 'Principiante'),
  ('surf', 'praticante', 2, 'Praticante'),
  ('kayak', 'principiante', 1, 'Principiante'),
  ('kayak', 'praticante', 2, 'Praticante'),
  ('kayak', 'esperto', 3, 'Esperto'),
  ('sup', 'principiante', 1, 'Principiante'),
  ('sup', 'praticante', 2, 'Praticante'),
  ('sup', 'esperto', 3, 'Esperto')
on conflict (sport_id, code) do update set
  level_order = excluded.level_order,
  label = excluded.label;

-- ============================================================================
-- GRID CELLS — griglia 0,1° (~8-11km a queste latitudini), spot/zone vicini
-- condividono cella per risparmiare chiamate Open-Meteo. Non è la griglia
-- interna dei modelli meteo, solo la nostra unità di cache.
-- ============================================================================

insert into grid_cells (lat, lng) values
  (40.8, 8.5),  -- Platamona (beachbreak+torretta) + sotto-zona Porto Torres
  (40.9, 8.6),  -- Marritza
  (40.9, 8.7),  -- Lu Bagnu (right+left) + zona Nord (Castelsardo)
  (40.9, 8.8),  -- La Ciaccia
  (41.0, 8.9),  -- La Marinedda + Badesi
  (40.7, 8.2),  -- Porto Ferro
  (39.2, 9.1),  -- zona Sud (Cagliari)
  (39.2, 9.2),  -- Poetto
  (40.3, 9.6),  -- zona Est (Cala Gonone)
  (40.3, 8.5)   -- zona Ovest (Bosa)
on conflict (lat, lng) do nothing;

-- ============================================================================
-- ZONE KAYAK/SUP (4 cardinali + 1 sotto-zona)
--
-- Punto rappresentativo per zona: le zone sono aree ampie (più città), non un
-- punto, quindi il centro è un compromesso deliberato, non una media esatta.
--
-- Nord è un caso speciale: Porto Torres è dentro il Golfo Asinara (stessa baia
-- che scherma Platamona) mentre Castelsardo/S.Teresa/La Maddalena sono in mare
-- aperto — un solo punto non basta. 'nord' campiona il tratto esposto
-- (Castelsardo), la sotto-zona 'nord-porto-torres' quello riparato, con
-- has_asinara_shielding=true (stessa logica/fattori di src/lib/engine/shielding.ts).
-- ============================================================================

insert into kayak_zones (
  slug, name, bearing_deg, favorable_label, unfavorable_onshore_label, offshore_label,
  center_lat, center_lng, grid_cell_id
) values
  (
    'nord', 'Porto Torres-Castelsardo-S.Teresa-La Maddalena', 0, 'E-SE', 'N-NE', 'S-SW',
    40.91, 8.71, (select id from grid_cells where lat = 40.9 and lng = 8.7)
  ),
  (
    'sud', 'Cagliari-Villasimius-Chia-Pula', 180, 'E-NE/W-NW', 'S-SE', 'N-NW',
    39.22, 9.12, (select id from grid_cells where lat = 39.2 and lng = 9.1)
  ),
  (
    'est', 'Orosei-Cala Gonone-Arbatax-Villasimius', 90, 'N-S', 'E-SE', 'W-NW',
    40.28, 9.63, (select id from grid_cells where lat = 40.3 and lng = 9.6)
  ),
  (
    'ovest', 'Alghero-Bosa-Oristano-Costa Verde-Sulcis occ.', 270, 'N-S', 'W-SW', 'E-NE',
    40.30, 8.50, (select id from grid_cells where lat = 40.3 and lng = 8.5)
  )
on conflict (slug) do update set
  name = excluded.name,
  bearing_deg = excluded.bearing_deg,
  favorable_label = excluded.favorable_label,
  unfavorable_onshore_label = excluded.unfavorable_onshore_label,
  offshore_label = excluded.offshore_label,
  center_lat = excluded.center_lat,
  center_lng = excluded.center_lng,
  grid_cell_id = excluded.grid_cell_id;

-- Sotto-zona in un secondo insert: il parent_zone_id ha bisogno dell'id di
-- 'nord' già inserito sopra.
insert into kayak_zones (
  slug, name, bearing_deg, favorable_label, unfavorable_onshore_label, offshore_label,
  center_lat, center_lng, grid_cell_id, parent_zone_id, has_asinara_shielding
) values (
  'nord-porto-torres', 'Porto Torres (riparato, Golfo Asinara)', 0, 'E-SE', 'N-NE', 'S-SW',
  40.83, 8.45, (select id from grid_cells where lat = 40.8 and lng = 8.5),
  (select id from kayak_zones where slug = 'nord'), true
)
on conflict (slug) do update set
  name = excluded.name,
  bearing_deg = excluded.bearing_deg,
  favorable_label = excluded.favorable_label,
  unfavorable_onshore_label = excluded.unfavorable_onshore_label,
  offshore_label = excluded.offshore_label,
  center_lat = excluded.center_lat,
  center_lng = excluded.center_lng,
  grid_cell_id = excluded.grid_cell_id,
  parent_zone_id = excluded.parent_zone_id,
  has_asinara_shielding = excluded.has_asinara_shielding;

-- ============================================================================
-- SPOT SURF (9, tutti Nord Sardegna)
-- Mappatura compass → gradi: N=0 NNE=22.5 NE=45 ENE=67.5 E=90 ESE=112.5 SE=135
-- SSE=157.5 S=180 SSW=202.5 SW=225 WSW=247.5 W=270 WNW=292.5 NW=315 NNW=337.5
-- ============================================================================

insert into spots (
  slug, name, lat, lng, bearing_deg,
  swell_window_label, swell_window_min_deg, swell_window_max_deg, swell_window_wraps,
  bottom_type, visibility, notes, has_asinara_shielding, macro_zone, grid_cell_id
) values
  (
    'platamona-beachbreak', 'Platamona Beachbreak', 40.819341, 8.461822, 20,
    'NW-NE', 300, 45, true, -- 01/01/2027: prima 0-45, lo swell da NW contava zero
    'sabbia', 'pubblico', 'Shorebreak, correnti risacca. Schermatura Golfo Asinara',
    false, 'nord', -- il dato dell'onda è già dentro il golfo: la tabella dell'Asinara lo ridurrebbe due volte
    (select id from grid_cells where lat = 40.8 and lng = 8.5)
  ),
  (
    'platamona-torretta', 'Platamona Torretta', 40.820691, 8.454805, 20,
    'N-NNW', 337.5, 0, true, -- a cavallo dello 0: 337.5°→360°=0°
    'roccia', 'pubblico', 'Scogli, shorebreak. Schermatura Golfo Asinara',
    true, 'nord', (select id from grid_cells where lat = 40.8 and lng = 8.5)
  ),
  (
    'marritza', 'Marritza', 40.871582, 8.628347, 20,
    'N-NE', 0, 45, false,
    'roccia', 'nascosto', 'Molto pericoloso. Favorevole NE pieno. Bearing approssimativo (~020°) nel brief',
    false, 'nord', (select id from grid_cells where lat = 40.9 and lng = 8.6)
  ),
  (
    -- 22/12/2026: guarda a NW (costa ~318°; prima 20°), settore da W a NE (prima NW 292,5-337,5)
    -- 02/01/2027: spiaggia di Ampurias; reso pubblico (prima nascosto)
    'lu-bagnu-right', 'Lu Bagnu', 40.906257, 8.688134, 318,
    'W-NE', 250, 40, true,
    'sabbia/roccia', 'pubblico', 'Rocce, correnti. Favorevole NE. Bearing approssimativo (~020°) nel brief',
    false, 'nord', (select id from grid_cells where lat = 40.9 and lng = 8.7)
  ),
  (
    'lu-bagnu-left', 'Lu Bagnu Left', 40.906915, 8.688869, 20,
    'NW', 292.5, 337.5, false, -- settore NW ±22.5° (prima 315-315: un solo grado)
    'sabbia/roccia', 'pubblico', 'Rocce sommerse. Favorevole NE, secondario NW. Bearing approssimativo (~020°) nel brief',
    false, 'nord', (select id from grid_cells where lat = 40.9 and lng = 8.7)
  ),
  (
    -- 22/12/2026: guarda a NNW (costa ~342°; prima 20°), settore da W a NE (prima NW 292,5-337,5)
    'la-ciaccia', 'La Ciaccia', 40.918954, 8.777462, 342,
    'W-NE', 260, 50, true,
    'sabbia/roccia', 'pubblico', 'Rocce, fondale basso. Ideale maestrale forte/NW. Bearing approssimativo (~020°) nel brief',
    false, 'nord', (select id from grid_cells where lat = 40.9 and lng = 8.8)
  ),
  (
    -- 22/12/2026: guarda a NW (bocca della baia ~305°; prima 222°), settore da WSW a NNE (prima 270-315)
    'la-marinedda', 'La Marinedda', 41.016269, 8.886206, 320,
    'WSW-NNE', 240, 30, true,
    'sabbia/roccia', 'pubblico', 'Shorebreak, correnti, rocce',
    false, 'nord', (select id from grid_cells where lat = 41.0 and lng = 8.9)
  ),
  (
    'porto-ferro', 'Porto Ferro', 40.685856, 8.205784, 270,
    'SW-NW', 225, 315, false,
    'misto (sabbia prevalente)', 'pubblico', 'Baia aperta, NO schermatura. Correnti, shorebreak, secche',
    false, 'nord', (select id from grid_cells where lat = 40.7 and lng = 8.2)
  ),
  (
    -- 22/12/2026: guarda a NW (prima 20°); swell da W per NW e N fino a NE (prima N-NE 0-45: azzerava lo swell da NW)
    -- 31/12/2026: punto spostato a Li Junchi (prima 40.995, 8.870, davanti a Li Feruli); guarda a 307° (linea di costa OSM e satellite), prima 320°
    'badesi', 'Badesi', 40.9744, 8.8523, 307,
    'W-NE', 250, 40, true,
    'sabbia', 'pubblico', 'Correnti forti vicino foce Coghinas',
    false, 'nord', (select id from grid_cells where lat = 41.0 and lng = 8.9)
  ),
  (
    'poetto', 'Poetto', 39.2051, 9.1668, 160,
    'E-S', 90, 180, false,
    'sabbia', 'pubblico', 'Beach break facile con molti picchi. Onde fino a circa 2-2,5 m. Affollato in estate e nei weekend. Dopo i ripascimenti segnalata corrente laterale. Vento favorevole da NW (offshore); Scirocco e Libeccio al traverso',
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

-- ============================================================================
-- SOGLIE (tutte) — nessuna chiave naturale comoda: si ripulisce e si reinserisce
-- ============================================================================

delete from thresholds where sport_id in ('surf', 'kayak', 'sup');

-- ============================================================================
-- SOGLIE SURF — vento (indipendente dal livello: level_code NULL)
-- ============================================================================

insert into thresholds (sport_id, level_code, variable_code, color, min_value, min_inclusive, max_value, max_inclusive, is_veto, assumption_note) values
  -- onshore: verde<10 · giallo 10-15 · rosso>=15 (istruttore, 05/11/2026: tetto del giallo a 15 nodi;
  -- prima giallo esteso fino a 22 per chiudere il buco 18-22 del brief)
  ('surf', null, 'vento_onshore', 'verde', null, true, 10, false, false, null),
  ('surf', null, 'vento_onshore', 'giallo', 10, true, 15, false, false, null),
  ('surf', null, 'vento_onshore', 'rosso', 15, true, null, true, false, null),

  -- cross-shore: buono da 7 nodi, pericoloso oltre 18
  ('surf', null, 'vento_crossshore', 'giallo', null, true, 7, false, false, null), -- sotto 7 nodi giallo: confermato dall'istruttore 05/11/2026
  ('surf', null, 'vento_crossshore', 'verde', 7, true, 18, false, false, null),
  ('surf', null, 'vento_crossshore', 'rosso', 18, true, null, true, false, null),

  -- offshore: verde<5 · giallo<10 · rosso>=10
  ('surf', null, 'vento_offshore', 'verde', null, true, 5, false, false, null),
  ('surf', null, 'vento_offshore', 'giallo', 5, true, 10, false, false, null),
  ('surf', null, 'vento_offshore', 'rosso', 10, true, null, true, false, null);

-- ============================================================================
-- SOGLIE SURF — onda per livello (doppia coda, veto solo sulla coda "pericolosa")
-- ============================================================================

insert into thresholds (sport_id, level_code, variable_code, color, min_value, min_inclusive, max_value, max_inclusive, is_veto, assumption_note) values
  -- PRINCIPIANTE: rosso piatto <0,40 · verde 0,40-0,80 · giallo 0,80-1 · rosso pericoloso >1
  ('surf', 'principiante', 'onda', 'rosso', null, true, 0.40, false, false, null),
  ('surf', 'principiante', 'onda', 'verde', 0.40, true, 0.80, false, false, null),
  ('surf', 'principiante', 'onda', 'giallo', 0.80, true, 1.00, false, false, null),
  ('surf', 'principiante', 'onda', 'rosso', 1.00, true, null, true, true, null),

  -- PRATICANTE: rosso piatto <0,50 · giallo 0,50-0,80 · verde 0,80-2 · giallo 2-2,5 · rosso pericoloso >2,5
  ('surf', 'praticante', 'onda', 'rosso', null, true, 0.50, false, false, null),
  ('surf', 'praticante', 'onda', 'giallo', 0.50, true, 0.80, false, false, null),
  ('surf', 'praticante', 'onda', 'verde', 0.80, true, 2.00, false, false, null),
  ('surf', 'praticante', 'onda', 'giallo', 2.00, true, 2.50, false, false, null),
  ('surf', 'praticante', 'onda', 'rosso', 2.50, true, null, true, true, null);

-- ============================================================================
-- SOGLIE SURF — qualità onda (wind_wave/swell) e periodo (indipendenti dal livello)
-- ============================================================================

insert into thresholds (sport_id, level_code, variable_code, color, min_value, min_inclusive, max_value, max_inclusive, is_veto) values
  ('surf', null, 'qualita_onda', 'verde', null, true, 0.4, false, false),
  ('surf', null, 'qualita_onda', 'giallo', 0.4, true, 0.8, false, false),
  ('surf', null, 'qualita_onda', 'rosso', 0.8, true, null, true, false),

  -- Periodo: <5s non surfabile (rosso) · 5-8s disorganizzato (giallo) · >=8s discreto/groundswell (verde)
  ('surf', null, 'periodo', 'rosso', null, true, 5, false, false),
  ('surf', null, 'periodo', 'giallo', 5, true, 8, false, false),
  ('surf', null, 'periodo', 'verde', 8, true, null, true, false);

-- ============================================================================
-- SOGLIE KAYAK/SUP — identiche per i due sport (righe duplicate per sport_id)
-- ============================================================================

insert into thresholds (sport_id, level_code, variable_code, color, min_value, min_inclusive, max_value, max_inclusive, is_veto, assumption_note) values
  -- Vento (nodi) — veto condizionale: applicato dal motore solo quando la direzione
  -- risulta offshore (vedi nota in testa al file, assunzione #3).
  ('kayak', 'principiante', 'vento', 'verde', null, true, 5, false, false, null),
  ('kayak', 'principiante', 'vento', 'giallo', 5, true, 8, false, false, null),
  ('kayak', 'principiante', 'vento', 'rosso', 8, true, null, true, true, 'Veto solo se vento classificato offshore (vedi nota in testa al file).'),
  ('kayak', 'praticante', 'vento', 'verde', null, true, 10, false, false, null),
  ('kayak', 'praticante', 'vento', 'giallo', 10, true, 15, false, false, null),
  ('kayak', 'praticante', 'vento', 'rosso', 15, true, null, true, true, 'Veto solo se vento classificato offshore (vedi nota in testa al file).'),
  ('kayak', 'esperto', 'vento', 'verde', null, true, 15, false, false, null),
  ('kayak', 'esperto', 'vento', 'giallo', 15, true, 20, false, false, null),
  ('kayak', 'esperto', 'vento', 'rosso', 20, true, null, true, true, 'Veto solo se vento classificato offshore (vedi nota in testa al file).'),

  ('sup', 'principiante', 'vento', 'verde', null, true, 5, false, false, null),
  ('sup', 'principiante', 'vento', 'giallo', 5, true, 8, false, false, null),
  ('sup', 'principiante', 'vento', 'rosso', 8, true, null, true, true, 'Veto solo se vento classificato offshore (vedi nota in testa al file).'),
  ('sup', 'praticante', 'vento', 'verde', null, true, 10, false, false, null),
  ('sup', 'praticante', 'vento', 'giallo', 10, true, 15, false, false, null),
  ('sup', 'praticante', 'vento', 'rosso', 15, true, null, true, true, 'Veto solo se vento classificato offshore (vedi nota in testa al file).'),
  ('sup', 'esperto', 'vento', 'verde', null, true, 15, false, false, null),
  ('sup', 'esperto', 'vento', 'giallo', 15, true, 20, false, false, null),
  ('sup', 'esperto', 'vento', 'rosso', 20, true, null, true, true, 'Veto solo se vento classificato offshore (vedi nota in testa al file).');

insert into thresholds (sport_id, level_code, variable_code, color, min_value, min_inclusive, max_value, max_inclusive, is_veto) values
  -- Onda (m) — mai veto per kayak/SUP
  ('kayak', 'principiante', 'onda', 'verde', null, true, 0.3, false, false),
  ('kayak', 'principiante', 'onda', 'giallo', 0.3, true, 0.5, false, false),
  ('kayak', 'principiante', 'onda', 'rosso', 0.5, true, null, true, false),
  ('kayak', 'praticante', 'onda', 'verde', null, true, 0.5, false, false),
  ('kayak', 'praticante', 'onda', 'giallo', 0.5, true, 1.0, false, false),
  ('kayak', 'praticante', 'onda', 'rosso', 1.0, true, null, true, false),
  ('kayak', 'esperto', 'onda', 'verde', null, true, 1.0, false, false),
  ('kayak', 'esperto', 'onda', 'giallo', 1.0, true, 1.5, false, false),
  ('kayak', 'esperto', 'onda', 'rosso', 1.5, true, null, true, false),

  ('sup', 'principiante', 'onda', 'verde', null, true, 0.3, false, false),
  ('sup', 'principiante', 'onda', 'giallo', 0.3, true, 0.5, false, false),
  ('sup', 'principiante', 'onda', 'rosso', 0.5, true, null, true, false),
  ('sup', 'praticante', 'onda', 'verde', null, true, 0.5, false, false),
  ('sup', 'praticante', 'onda', 'giallo', 0.5, true, 1.0, false, false),
  ('sup', 'praticante', 'onda', 'rosso', 1.0, true, null, true, false),
  ('sup', 'esperto', 'onda', 'verde', null, true, 1.0, false, false),
  ('sup', 'esperto', 'onda', 'giallo', 1.0, true, 1.5, false, false),
  ('sup', 'esperto', 'onda', 'rosso', 1.5, true, null, true, false);

insert into thresholds (sport_id, level_code, variable_code, color, min_value, min_inclusive, max_value, max_inclusive, is_veto) values
  -- Corrente (nodi) — sempre veto quando rossa
  ('kayak', 'principiante', 'corrente', 'verde', null, true, 0.5, false, false),
  ('kayak', 'principiante', 'corrente', 'giallo', 0.5, true, 1.0, false, false),
  ('kayak', 'principiante', 'corrente', 'rosso', 1.0, true, null, true, true),
  ('kayak', 'praticante', 'corrente', 'verde', null, true, 1.0, false, false),
  ('kayak', 'praticante', 'corrente', 'giallo', 1.0, true, 2.0, false, false),
  ('kayak', 'praticante', 'corrente', 'rosso', 2.0, true, null, true, true),
  ('kayak', 'esperto', 'corrente', 'verde', null, true, 2.0, false, false),
  ('kayak', 'esperto', 'corrente', 'giallo', 2.0, true, 4.0, false, false),
  ('kayak', 'esperto', 'corrente', 'rosso', 4.0, true, null, true, true),

  ('sup', 'principiante', 'corrente', 'verde', null, true, 0.5, false, false),
  ('sup', 'principiante', 'corrente', 'giallo', 0.5, true, 1.0, false, false),
  ('sup', 'principiante', 'corrente', 'rosso', 1.0, true, null, true, true),
  ('sup', 'praticante', 'corrente', 'verde', null, true, 1.0, false, false),
  ('sup', 'praticante', 'corrente', 'giallo', 1.0, true, 2.0, false, false),
  ('sup', 'praticante', 'corrente', 'rosso', 2.0, true, null, true, true),
  ('sup', 'esperto', 'corrente', 'verde', null, true, 2.0, false, false),
  ('sup', 'esperto', 'corrente', 'giallo', 2.0, true, 4.0, false, false),
  ('sup', 'esperto', 'corrente', 'rosso', 4.0, true, null, true, true);

-- ============================================================================
-- PESI DI AGGREGAZIONE
-- ============================================================================

insert into risk_weights (sport_id, variable_code, weight) values
  ('surf', 'vento', 0.35),
  ('surf', 'onda', 0.30),
  ('surf', 'qualita_onda', 0.20),
  ('surf', 'periodo', 0.15),

  ('kayak', 'vento', 0.40),
  ('kayak', 'corrente', 0.35),
  ('kayak', 'onda', 0.25),

  ('sup', 'vento', 0.40),
  ('sup', 'corrente', 0.35),
  ('sup', 'onda', 0.25)
on conflict (sport_id, variable_code) do update set weight = excluded.weight;
