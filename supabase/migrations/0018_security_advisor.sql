-- Mini-audit di sicurezza (S7, 2026-10-19): avvisi del Security Advisor di Supabase.
-- Solo permessi e search_path delle funzioni: nessuna tabella, nessun dato toccato.
-- Supabase concede EXECUTE ad anon e authenticated con i privilegi predefiniti, quindi
-- "revoke ... from public" (migrazioni 0013/0014) non basta: va tolto per ruolo.
--
-- spot_reviews() resta pubblica di proposito: è l'unica superficie delle recensioni
-- (niente user_id, anonimato applicato lato server).

-- Solo per chi ha fatto l'accesso (usa auth.uid(); per un anonimo darebbe vuoto/false)
revoke execute on function my_hidden_review_ids() from anon;
-- is_reportable_review: la 0014 non aveva tolto EXECUTE a public, quindi anche da public
revoke execute on function is_reportable_review(bigint) from public, anon;
grant execute on function is_reportable_review(bigint) to authenticated;

-- Funzione del trigger: non ha bisogno di EXECUTE per chi scrive in sessions
revoke execute on function sessions_verify_location() from public, anon, authenticated;

-- search_path fisso (restituisce solo la soglia: 3)
alter function review_hidden_threshold() set search_path = public;
