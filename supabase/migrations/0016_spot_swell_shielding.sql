-- Schermatura dello swell per spot e direzione (sostituisce, in prospettiva, il
-- booleano spots.has_asinara_shielding + i fattori fissi di src/lib/engine/shielding.ts).
-- Ricerca: COSE DA UMANO/SeaPulse_schermatura_Golfo_Asinara.txt (14/10/2026).
--
-- Una riga = un settore di direzione di PROVENIENZA dello swell (gradi, [min, max)),
-- eventualmente per fascia di periodo, con il fattore K_H = Hs_spot / Hs_largo.
-- I settori non si avvolgono sullo 0°: un settore a cavallo si scrive in due righe.
-- Nessun valore è "dato": ogni riga dichiara fonte, campione, dispersione e stato
-- di validazione, e il motore non deve spacciare per misura una stima provvisoria.
-- Scrittura solo con la chiave di servizio (nessuna policy di insert/update).

create table spot_swell_shielding (
  id bigint generated always as identity primary key,
  spot_id bigint not null references spots(id) on delete cascade,

  direction_from_min double precision not null check (direction_from_min >= 0 and direction_from_min < 360),
  direction_from_max double precision not null check (direction_from_max > 0 and direction_from_max <= 360),
  -- fascia di periodo (s) a cui vale il fattore; null = tutti i periodi
  period_min_s double precision check (period_min_s is null or period_min_s >= 0),
  period_max_s double precision,

  -- K_H = Hs_spot / Hs_largo. Non limitato a 1: localmente la fisica può dare > 1.
  height_factor double precision not null check (height_factor >= 0),

  reference_point text not null,          -- punto "largo" di confronto (es. "41.25N 8.00E")
  source_type text not null check (source_type in
    ('ipotesi_geometrica', 'rianalisi_copernicus', 'modello_costiero', 'osservazioni')),
  source_reference text not null,         -- dataset / metodo / file di analisi
  sample_count integer check (sample_count is null or sample_count >= 0),
  spread_low double precision,            -- limite basso dell'intervallo di variabilità (es. 25° percentile)
  spread_high double precision,           -- limite alto (es. 75° percentile)
  validation_status text not null check (validation_status in
    ('ipotesi_geometrica', 'stima_da_modello', 'validato_su_osservazioni', 'provvisorio')),
  last_updated timestamptz not null default now(),

  check (direction_from_max > direction_from_min),
  check (period_max_s is null or period_min_s is null or period_max_s > period_min_s)
);

create index spot_swell_shielding_spot_idx on spot_swell_shielding (spot_id, direction_from_min);

alter table spot_swell_shielding enable row level security;
create policy "public read" on spot_swell_shielding for select using (true);

comment on table spot_swell_shielding is
  'Fattore di altezza K_H per spot e settore di direzione dello swell, con fonte e stato di validazione. Se uno spot non ha righe, nessuna schermatura tabellare (vale il comportamento attuale).';
