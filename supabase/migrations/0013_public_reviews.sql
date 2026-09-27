-- Recensioni pubbliche per spot (scelte con l'utente, 2026-09-27):
-- - accanto a ogni recensione: foto, NOME VISIBILE scelto nel profilo (mai
--   l'email) e contatori "sessioni · recensioni" da sempre;
-- - una recensione è pubblica solo a sessione CHIUSA (ended_at valorizzato);
-- - opzione "recensioni anonime": nome e foto nascosti ("Surfista"), contatori sì.
--
-- I profili NON sono leggibili dagli altri: la tabella ha RLS "solo il
-- proprietario". Gli altri vedono le recensioni solo tramite spot_reviews(),
-- che espone i campi sicuri (niente user_id, niente email) e applica
-- l'anonimato. È security definer apposta: legge sessions/profiles di tutti
-- ma restituisce solo quello che si può mostrare.

create table if not exists profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  avatar_url text check (avatar_url is null or avatar_url like 'https://%'),
  anonymous_reviews boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table profiles enable row level security;

drop policy if exists "select own" on profiles;
drop policy if exists "insert own" on profiles;
drop policy if exists "update own" on profiles;
create policy "select own" on profiles for select using (auth.uid() = user_id);
create policy "insert own" on profiles for insert with check (auth.uid() = user_id);
create policy "update own" on profiles for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index if not exists idx_sessions_spot_reviews
  on sessions (spot_id, started_at desc)
  where review_submitted and ended_at is not null;

create or replace function spot_reviews(p_spot_id bigint, p_limit int default 20, p_offset int default 0)
returns table (
  id bigint,
  started_at timestamptz,
  crowd_level text,
  perceived_conditions text,
  author_name text,
  author_avatar_url text,
  author_sessions int,
  author_reviews int,
  is_mine boolean,
  total_count int
)
language sql
stable
security definer
set search_path = public
as $$
  with reviews as (
    select s.*
    from sessions s
    where s.spot_id = p_spot_id
      and s.review_submitted
      and s.ended_at is not null
  ),
  author_stats as (
    select s.user_id,
           count(*) filter (where s.ended_at is not null)::int as sessions,
           count(*) filter (where s.ended_at is not null and s.review_submitted)::int as reviews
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
         r.user_id = auth.uid(),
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
