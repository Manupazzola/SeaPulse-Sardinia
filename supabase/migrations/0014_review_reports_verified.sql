-- Moderazione recensioni + sessioni verificate (scelte con l'utente, 2026-09-27)
--
-- 1. SEGNALAZIONI: chi ha fatto l'accesso può segnalare una recensione altrui
--    (una volta sola, mai la propria) con un motivo. Con 3 segnalatori diversi
--    la recensione sparisce dagli spot (l'autore continua a vederla).
-- 2. MARCHIO: chi ha almeno una recensione nascosta così è "utente segnalato
--    più volte": l'avviso compare accanto alle sue recensioni ancora visibili.
-- 3. SESSIONE VERIFICATA: all'avvio l'app manda la posizione; il database
--    calcola solo "entro 2 km dallo spot sì/no" e CANCELLA subito le
--    coordinate (non restano mai salvate). Il flag lo decide solo il trigger:
--    un valore scritto a mano dal client viene ignorato.

-- ---------------------------------------------------------------- verificata
alter table sessions add column if not exists verified boolean not null default false;
-- solo di passaggio: il trigger le legge e le azzera prima di salvare
alter table sessions add column if not exists start_lat double precision;
alter table sessions add column if not exists start_lng double precision;

create or replace function sessions_verify_location() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  spot_lat double precision;
  spot_lng double precision;
begin
  if tg_op = 'UPDATE' then
    new.verified := old.verified;
  else
    new.verified := false;
    if new.spot_id is not null and new.start_lat is not null and new.start_lng is not null then
      select lat, lng into spot_lat, spot_lng from spots where id = new.spot_id;
      if spot_lat is not null then
        -- distanza haversine in metri
        new.verified := 2 * 6371000 * asin(sqrt(
          power(sin(radians(new.start_lat - spot_lat) / 2), 2) +
          cos(radians(spot_lat)) * cos(radians(new.start_lat)) *
          power(sin(radians(new.start_lng - spot_lng) / 2), 2)
        )) <= 2000;
      end if;
    end if;
  end if;
  new.start_lat := null;
  new.start_lng := null;
  return new;
end;
$$;

drop trigger if exists sessions_verify_location on sessions;
create trigger sessions_verify_location
  before insert or update on sessions
  for each row execute function sessions_verify_location();

-- ------------------------------------------------------------- segnalazioni
create table if not exists review_reports (
  id bigint generated always as identity primary key,
  session_id bigint not null references sessions(id) on delete cascade,
  reporter_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  reason text not null check (reason in ('falsa', 'offensiva', 'spam', 'altro')),
  created_at timestamptz not null default now(),
  unique (session_id, reporter_id)
);

create index if not exists idx_review_reports_session on review_reports (session_id);

alter table review_reports enable row level security;

-- vero se la sessione è una recensione pubblica di QUALCUN ALTRO
create or replace function is_reportable_review(p_session_id bigint) returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from sessions s
    where s.id = p_session_id
      and s.user_id <> auth.uid()
      and s.review_submitted
      and s.ended_at is not null
  );
$$;

drop policy if exists "insert own report" on review_reports;
drop policy if exists "select own report" on review_reports;
create policy "insert own report" on review_reports for insert
  with check (reporter_id = auth.uid() and is_reportable_review(session_id));
create policy "select own report" on review_reports for select using (reporter_id = auth.uid());

-- Soglia unica per "nascosta dopo segnalazioni"
create or replace function review_hidden_threshold() returns int language sql immutable as $$ select 3 $$;

-- Le MIE recensioni nascoste (per mostrarlo nel profilo): l'autore non può
-- leggere le segnalazioni altrui, solo sapere quali sue recensioni sono nascoste.
create or replace function my_hidden_review_ids() returns setof bigint
language sql
stable
security definer
set search_path = public
as $$
  select r.session_id
  from review_reports r
  join sessions s on s.id = r.session_id
  where s.user_id = auth.uid()
  group by r.session_id
  having count(*) >= review_hidden_threshold();
$$;

-- ------------------------------------------------- spot_reviews aggiornata
drop function if exists spot_reviews(bigint, int, int);

create function spot_reviews(p_spot_id bigint, p_limit int default 20, p_offset int default 0)
returns table (
  id bigint,
  started_at timestamptz,
  crowd_level text,
  perceived_conditions text,
  author_name text,
  author_avatar_url text,
  author_sessions int,
  author_reviews int,
  author_flagged boolean,
  verified boolean,
  is_mine boolean,
  already_reported boolean,
  total_count int
)
language sql
stable
security definer
set search_path = public
as $$
  with hidden as (
    select session_id
    from review_reports
    group by session_id
    having count(*) >= review_hidden_threshold()
  ),
  reviews as (
    select s.*
    from sessions s
    where s.spot_id = p_spot_id
      and s.review_submitted
      and s.ended_at is not null
      and s.id not in (select session_id from hidden)
  ),
  author_stats as (
    select s.user_id,
           count(*) filter (where s.ended_at is not null)::int as sessions,
           count(*) filter (where s.ended_at is not null and s.review_submitted)::int as reviews,
           bool_or(s.id in (select session_id from hidden)) as flagged
    from sessions s
    where s.user_id in (select user_id from reviews)
    group by s.user_id
  )
  select r.id,
         r.started_at,
         r.crowd_level,
         r.perceived_conditions,
         case when coalesce(p.anonymous_reviews, false) then 'Surfista'
              else coalesce(p.display_name, 'Surfista') end,
         case when coalesce(p.anonymous_reviews, false) then null else p.avatar_url end,
         a.sessions,
         a.reviews,
         a.flagged,
         r.verified,
         coalesce(r.user_id = auth.uid(), false),
         exists (select 1 from review_reports rr where rr.session_id = r.id and rr.reporter_id = auth.uid()),
         (count(*) over ())::int
  from reviews r
  left join profiles p on p.user_id = r.user_id
  join author_stats a on a.user_id = r.user_id
  order by r.started_at desc
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
$$;

revoke all on function spot_reviews(bigint, int, int) from public;
grant execute on function spot_reviews(bigint, int, int) to anon, authenticated;
revoke all on function my_hidden_review_ids() from public;
grant execute on function my_hidden_review_ids() to authenticated;
