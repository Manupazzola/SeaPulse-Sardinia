-- 0032 — Spot archiviati (localismo, decisione dell'autore del 21/12/2026).
--
-- Uno spot archiviato sparisce per tutti (app, API, dati scaricati dal browser) tranne
-- che per gli admin (calibration_admins), che lo vedono ancora sulla mappa con un colore
-- diverso. Non si cancella niente: recensioni, diario, preferiti, avvisi già inviati e
-- previsioni restano nel DB, e la pipeline (chiave di servizio, salta l'RLS) continua a
-- calcolarlo, così l'admin ne vede i semafori. Riattivare = archived_at a null.
--
-- Il "nascosto" a zoom generale (visibility) non protegge niente (le coordinate arrivano
-- comunque al browser): per togliere uno spot si archivia.

alter table spots add column if not exists archived_at timestamptz;

comment on column spots.archived_at is
  'Spot archiviato (non cancellato): invisibile a tutti tranne gli admin (calibration_admins). Null = attivo.';

-- ----------------------------------------------------------------------------
-- spots: anon vede solo gli attivi; gli utenti registrati anche gli archiviati se admin.
-- Due policy separate perché anon non ha il permesso di eseguire is_calibration_admin()
-- (0021): chiamarla in una policy valida anche per anon darebbe errore.
-- (select ...) attorno alla funzione: calcolata una volta per query, non per riga.
-- ----------------------------------------------------------------------------
drop policy if exists "public read" on spots;
drop policy if exists "read active" on spots;
drop policy if exists "read active or admin" on spots;
create policy "read active" on spots for select to anon
  using (archived_at is null);
create policy "read active or admin" on spots for select to authenticated
  using (archived_at is null or (select is_calibration_admin()));

-- ----------------------------------------------------------------------------
-- Tabelle legate allo spot: una riga si vede solo se si vede il suo spot. La
-- sottoquery su spots passa dall'RLS qui sopra, quindi vale lo stesso per anon e admin.
-- ----------------------------------------------------------------------------
drop policy if exists "public read" on spot_forecast_derived;
create policy "public read" on spot_forecast_derived for select
  using (exists (select 1 from spots s where s.id = spot_id));

-- forecast_risk ha anche le righe delle zone kayak (spot_id nullo): restano pubbliche
drop policy if exists "public read" on forecast_risk;
create policy "public read" on forecast_risk for select
  using (spot_id is null or exists (select 1 from spots s where s.id = spot_id));

drop policy if exists "public read" on spot_swell_shielding;
create policy "public read" on spot_swell_shielding for select
  using (exists (select 1 from spots s where s.id = spot_id));
