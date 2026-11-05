-- 0026 — Soglia vento onshore del surf (solo dati, nessuna modifica di schema).
-- Decisione dell'istruttore (05/11/2026): il giallo onshore finisce a 15 nodi,
-- da 15 in su rosso (prima giallo 10-22, rosso da 22, assunzione del seed).
-- Confermato anche il giallo cross-shore sotto i 7 nodi: tolta la nota di assunzione.
-- Rieseguibile: imposta valori fissi.

begin;

update thresholds
set max_value = 15, assumption_note = null
where sport_id = 'surf' and level_code is null and variable_code = 'vento_onshore' and color = 'giallo';

update thresholds
set min_value = 15
where sport_id = 'surf' and level_code is null and variable_code = 'vento_onshore' and color = 'rosso';

update thresholds
set assumption_note = null
where sport_id = 'surf' and level_code is null and variable_code = 'vento_crossshore' and color = 'giallo';

commit;

-- Controllo atteso: verde (null,10) · giallo [10,15) · rosso [15,null)
-- select color, min_value, max_value from thresholds
-- where sport_id = 'surf' and variable_code = 'vento_onshore' order by min_value nulls first;
