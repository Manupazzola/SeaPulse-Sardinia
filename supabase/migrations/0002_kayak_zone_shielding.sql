-- SeaPulse — sotto-zone kayak con schermatura
--
-- La zona Nord copre sia un tratto riparato (Porto Torres, dentro il Golfo
-- Asinara, stessa baia che scherma gli spot surf Platamona) sia un tratto
-- esposto (Castelsardo/S.Teresa/La Maddalena). Un solo punto di campionamento
-- non può rappresentare entrambi: onda/vento identici in mare aperto danno
-- condizioni molto diverse dentro il golfo.
--
-- Soluzione: Porto Torres diventa una sotto-zona di Nord (`parent_zone_id`),
-- con `has_asinara_shielding` che riusa la stessa logica/fattori già validati
-- per Platamona (src/lib/engine/shielding.ts), invece di inventare un secondo
-- meccanismo di schermatura.

alter table kayak_zones
  add column parent_zone_id bigint references kayak_zones(id),
  add column has_asinara_shielding boolean not null default false;

comment on column kayak_zones.parent_zone_id is
  'Sotto-zona di un''altra kayak_zone (es. Porto Torres sotto Nord). Null per le 4 zone cardinali principali.';
comment on column kayak_zones.has_asinara_shielding is
  'Stessa schermatura Golfo Asinara degli spot surf Platamona (src/lib/engine/shielding.ts): riduce lo swell in base alla direzione.';
