-- Diario sessioni: una sessione è "attiva" finché ended_at è null. La
-- recensione (perceived_conditions/crowd_level/review_submitted) resta
-- facoltativa e indipendente dalla chiusura — si può chiudere una sessione
-- (impostare ended_at) senza mai averla recensita.
alter table sessions add column ended_at timestamptz;
