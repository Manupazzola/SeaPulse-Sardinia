-- Bucket pubblico per le foto profilo scelte dagli utenti.
-- Nessuna policy su storage.objects: il client non scrive mai direttamente
-- qui, passa da /api/avatar che verifica il token dell'utente e carica con
-- la service_role key (sempre e solo nel percorso <user_id>.webp).
-- Già creato sul progetto via Storage API (2026-09-26); idempotente.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;
