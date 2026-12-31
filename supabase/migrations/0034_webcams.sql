-- 0034 — "Cam nelle vicinanze": webcam di terzi collegate agli spot.
--
-- Solo link esterni alla pagina del gestore: qui non c'è nessuna immagine né flusso.
-- Unica fonte: data/webcams.json, importato da scripts/import-webcams.mts (idempotente,
-- con la chiave di servizio). Nessuna policy di scrittura: dal browser si legge soltanto.
-- Le vecchie colonne spots.webcam_url / webcam_fonte non sono usate da questa funzione.

create table webcams (
  id bigint generated always as identity primary key,
  codice text not null unique,
  nome text not null,
  proprietario text not null,
  url text not null unique check (url ~ '^https://'),
  lat double precision,
  lng double precision,
  tipo text not null check (tipo in ('video_live', 'immagine')),
  frequenza text not null,
  note_legali text not null,
  termini_url text not null check (termini_url ~ '^https://'),
  verificato_il date not null,
  updated_at timestamptz not null default now()
);

create table spot_webcams (
  spot_id bigint not null references spots (id) on delete cascade,
  webcam_id bigint not null references webcams (id) on delete cascade,
  distanza_km numeric(4, 1) not null check (distanza_km between 0 and 30),
  copertura text not null check (copertura in ('diretta', 'vicina indicativa')),
  nota_mare text not null,
  primary key (spot_id, webcam_id)
);

create index spot_webcams_webcam_idx on spot_webcams (webcam_id);

alter table webcams enable row level security;
alter table spot_webcams enable row level security;

-- Il collegamento si vede solo se lo spot è visibile (RLS di spots: niente archiviati) e pubblico.
create policy "public read" on spot_webcams for select
  using (exists (
    select 1 from spots s where s.id = spot_id and s.visibility = 'pubblico'
  ));

-- La cam si vede solo se è collegata ad almeno uno spot visibile.
create policy "public read" on webcams for select
  using (exists (select 1 from spot_webcams sw where sw.webcam_id = webcams.id));

revoke all on webcams, spot_webcams from anon, authenticated;
grant select on webcams, spot_webcams to anon, authenticated;
