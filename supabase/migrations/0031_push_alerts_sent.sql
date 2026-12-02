-- Registro degli avvisi mandati (notifiche sui preferiti, decisioni dell'autore
-- del 02/12). Una riga per utente, spot e finestra segnalata: serve a non
-- ripetere lo stesso avviso a ogni giro della pipeline, a dire "ora è verde"
-- una volta sola e a mandare l'annullamento se la finestra sparisce.
-- Logica in src/lib/alerts/diff.ts; scrive solo scripts/forecast/notify.mts.
--
-- Comodità, non sicurezza: nessun semaforo dipende da qui. Solo la chiave di
-- servizio (pipeline) legge e scrive: nessun permesso a ospiti e registrati.
-- Si cancella con l'account o con lo spot; le righe finite da più di 7 giorni
-- le toglie notify.mts.

create table if not exists push_alerts_sent (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  spot_id bigint not null references spots(id) on delete cascade,
  start_at timestamptz not null,
  end_at timestamptz not null check (end_at > start_at),
  -- il migliore GIÀ SEGNALATO (verde → giallo → verde non ripete "ora è verde")
  color risk_color not null check (color in ('verde', 'giallo')),
  notified_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- annullata o fusa in un'altra finestra; null = ancora aperta
  closed_at timestamptz
);

create index if not exists idx_push_alerts_sent_open on push_alerts_sent (user_id, spot_id) where closed_at is null;
create index if not exists idx_push_alerts_sent_end on push_alerts_sent (end_at);

alter table push_alerts_sent enable row level security;

revoke all on push_alerts_sent from anon;
revoke all on push_alerts_sent from authenticated;
