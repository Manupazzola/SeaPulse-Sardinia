-- Iscrizioni alle notifiche push (avvisi sui preferiti, decisioni dell'autore
-- del 02/12: finestra di almeno 2 ore di luce verde o gialla, Beginner o
-- Surfer, entro 3 giorni; avviso anche quando una finestra già segnalata
-- sparisce). Comodità, non sicurezza: nessun semaforo dipende da qui.
--
-- Una riga per telefono/browser (l'"endpoint" del servizio push del browser,
-- un indirizzo https lungo e non indovinabile) con le due chiavi pubbliche
-- con cui cifrare il messaggio. Nessun dato del telefono oltre a questo:
-- niente modello, niente posizione. Si cancella con l'account.
--
-- Scrittura SOLO tramite le due funzioni sotto: lo stesso browser può
-- passare da un account a un altro, e con un semplice insert l'iscrizione
-- resterebbe al primo (la regola "solo il proprietario" impedirebbe di
-- spostarla). Le invia la pipeline con la chiave di servizio, che legge
-- tutto e cancella le iscrizioni scadute.

create table if not exists push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 1 and 200),
  auth text not null check (char_length(auth) between 1 and 100),
  created_at timestamptz not null default now(),
  -- scritti dalla pipeline: ultimo invio riuscito e invii falliti di fila
  last_sent_at timestamptz,
  failures int not null default 0
);

create index if not exists idx_push_subscriptions_user on push_subscriptions (user_id);

alter table push_subscriptions enable row level security;

drop policy if exists "select own push subscription" on push_subscriptions;
create policy "select own push subscription" on push_subscriptions for select using (auth.uid() = user_id);

revoke all on push_subscriptions from anon;
revoke all on push_subscriptions from authenticated;
grant select on push_subscriptions to authenticated;

-- Al massimo tanti telefoni per utente: oltre, si tengono i più recenti.
-- Limite tecnico contro le righe a valanga, non una scelta di prodotto.
create or replace function register_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'login richiesto';
  end if;
  -- stesso browser già iscritto (anche da un altro account): passa a chi è dentro adesso
  insert into push_subscriptions (user_id, endpoint, p256dh, auth)
  values (me, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        created_at = now(),
        failures = 0;
  delete from push_subscriptions
  where user_id = me
    and id not in (
      select id from push_subscriptions where user_id = me order by created_at desc limit 10
    );
end;
$$;

-- Toglie solo un'iscrizione propria (logout o "Disattiva su questo telefono").
create or replace function unregister_push_subscription(p_endpoint text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;

revoke execute on function register_push_subscription(text, text, text) from public, anon;
revoke execute on function unregister_push_subscription(text) from public, anon;
grant execute on function register_push_subscription(text, text, text) to authenticated;
grant execute on function unregister_push_subscription(text) to authenticated;
