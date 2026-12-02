-- Spot preferiti (brief v4, livello "Registrato": ciò che richiede che
-- SeaPulse si ricordi dell'utente). Base per gli avvisi "il mio spot diventa
-- verde/giallo" (dopo). Comodità, non sicurezza: semafori, avvisi e
-- previsione restano uguali per tutti, con o senza preferiti.
--
-- Una riga per (utente, spot): la chiave primaria impedisce i doppioni e
-- limita da sola il numero di righe al numero di spot. Si cancellano con lo
-- spot o con l'account. Leggibili e modificabili SOLO dal proprietario: i
-- preferiti degli altri non si vedono mai, nemmeno contati.

create table if not exists favorite_spots (
  user_id uuid not null references auth.users(id) on delete cascade,
  spot_id bigint not null references spots(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, spot_id)
);

-- per i futuri avvisi: "chi ha questo spot tra i preferiti" (lo legge solo la pipeline, con la chiave di servizio)
create index if not exists idx_favorite_spots_spot on favorite_spots (spot_id);

alter table favorite_spots enable row level security;

drop policy if exists "select own favorite" on favorite_spots;
drop policy if exists "insert own favorite" on favorite_spots;
drop policy if exists "delete own favorite" on favorite_spots;
create policy "select own favorite" on favorite_spots for select using (auth.uid() = user_id);
create policy "insert own favorite" on favorite_spots for insert with check (auth.uid() = user_id);
create policy "delete own favorite" on favorite_spots for delete using (auth.uid() = user_id);
-- niente update: un preferito si mette o si toglie

-- l'ospite non ha preferiti: niente permessi ad anon, nemmeno filtrati dalla RLS
revoke all on favorite_spots from anon;
revoke all on favorite_spots from authenticated;
grant select, insert, delete on favorite_spots to authenticated;
