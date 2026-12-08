-- KAVOUT : base privée. À coller dans Supabase > SQL Editor > Run. Peut être relancé sans rien effacer.
-- Principe : sans compte inscrit ET actif dans « membres », rien ne se lit et rien ne s'écrit.

create schema if not exists prive;
revoke all on schema prive from public, anon;

create table if not exists public.membres (
  uid uuid primary key references auth.users(id) on delete cascade,
  id text not null unique check (id ~ '^[a-z0-9-]{1,60}$'),
  nom text not null check (length(nom) between 2 and 60),
  email text,
  role text not null default 'recruteur',
  actif boolean not null default true,
  doit_changer boolean not null default false,
  cree timestamptz not null default now()
);
-- Posée à part pour que relancer ce fichier mette aussi à jour une table existante. « lecteur » : lit le carnet, n'écrit jamais.
-- « synchro » : le service de liaison avec app_scout. Lit le carnet, écrit les effectifs, les fiches joueurs et les avis, rien d'autre.
alter table public.membres drop constraint if exists membres_role_check;
alter table public.membres add constraint membres_role_check check (role in ('admin', 'recruteur', 'lecteur', 'synchro'));
create table if not exists public.recs (
  type text not null, id text not null,
  maj bigint not null, data jsonb not null,
  modifie_par uuid, seq bigint not null,
  primary key (type, id)
);
create index if not exists recs_seq on public.recs (seq);
create sequence if not exists prive.suite;
-- Chaque version remplacée est gardée : une erreur ou un effacement se rattrape.
create table if not exists prive.historique (
  n bigint generated always as identity primary key, quand timestamptz not null default now(),
  par uuid, type text, id text, data jsonb
);

-- Les fonctions de contrôle lisent « membres » sans passer par ses propres règles.
create or replace function prive.role_actif() returns text
language sql stable security definer set search_path = ''
as $$ select m.role from public.membres m where m.uid = auth.uid() and m.actif $$;
revoke all on function prive.role_actif() from public, anon;
grant usage on schema prive to authenticated;
grant execute on function prive.role_actif() to authenticated;

alter table public.membres enable row level security;
alter table public.recs enable row level security;
alter table prive.historique enable row level security;
revoke all on public.membres, public.recs, prive.historique from public, anon, authenticated;
grant select on public.membres, public.recs to authenticated;
grant select, insert, update, delete on public.membres to service_role;
grant select on public.recs to service_role;

drop policy if exists "membres actifs" on public.membres;
create policy "membres actifs" on public.membres for select to authenticated
  using (uid = (select auth.uid()) or (select prive.role_actif()) in ('admin', 'recruteur', 'synchro'));
drop policy if exists "carnet de la cellule" on public.recs;
create policy "carnet de la cellule" on public.recs for select to authenticated
  using ((select prive.role_actif()) is not null);

-- Effectifs venus d'app_scout (privés : jamais dans le dépôt public). Un joueur parti n'est pas effacé, il passe « retire ».
create table if not exists public.effectifs (
  id text primary key check (id ~ '^as-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  comp text, club text,
  nom text not null check (length(nom) between 1 and 120),
  poste text, num integer, naissance integer, nationalite text, taille integer, pied text,
  photo_url text check (photo_url like 'https://%'),
  alias text[] not null default '{}',   -- anciens ids « bsd-… » et « m-… » du même joueur
  retire boolean not null default false,
  maj bigint not null default 0          -- posé par la base, en millisecondes : les appareils ne relisent que le neuf
);
create index if not exists effectifs_maj on public.effectifs (maj, id);
create or replace function prive.dater_effectif() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and to_jsonb(new) - 'maj' = to_jsonb(old) - 'maj' then new.maj := old.maj;   -- renvoi à l'identique : rien à relire
  else new.maj := (extract(epoch from clock_timestamp()) * 1000)::bigint; end if;
  return new;
end $$;
revoke all on function prive.dater_effectif() from public, anon, authenticated;
drop trigger if exists dater on public.effectifs;
create trigger dater before insert or update on public.effectifs for each row execute function prive.dater_effectif();
alter table public.effectifs enable row level security;
revoke all on public.effectifs from public, anon, authenticated;
grant select, insert, update on public.effectifs to authenticated;   -- les règles ci-dessous disent qui
drop policy if exists "effectifs lus" on public.effectifs;
create policy "effectifs lus" on public.effectifs for select to authenticated using ((select prive.role_actif()) is not null);
drop policy if exists "effectifs ajoutes" on public.effectifs;
create policy "effectifs ajoutes" on public.effectifs for insert to authenticated with check ((select prive.role_actif()) = 'synchro');
drop policy if exists "effectifs corriges" on public.effectifs;
create policy "effectifs corriges" on public.effectifs for update to authenticated
  using ((select prive.role_actif()) = 'synchro') with check ((select prive.role_actif()) = 'synchro');

-- Seule porte d'écriture du carnet. La version la plus récente gagne, l'ancienne part dans l'historique.
-- Effacer l'avis d'un autre, une fiche joueur ou un match : administrateur seulement, sauf fusion d'un doublon saisi à la main.
create or replace function public.pousser(p jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_role text; v_id text; x jsonb; a public.recs%rowtype; v_trouve boolean; v_maj bigint; v_data jsonb;
  v_type text; v_rid text; v_suppr boolean; v_ok boolean;
  pris jsonb := '[]'::jsonb; refus jsonb := '[]'::jsonb;
  ici bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  deplace constant text[] := '{id,joueur,de,maj,majPar}';   -- les seuls champs qu'une fusion change dans un avis
begin
  select m.role, m.id into v_role, v_id from public.membres m where m.uid = auth.uid() and m.actif;
  if v_role is null or v_role not in ('admin', 'recruteur', 'synchro') then raise exception 'acces refuse' using errcode = '42501'; end if;
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) > 300 then raise exception 'envoi invalide' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(7203511);   -- un envoi à la fois : « seq » suit l'ordre réel
  for x in select * from jsonb_array_elements(p) loop
    v_type := x->>'type'; v_data := x->'data'; v_rid := v_data->>'id';
    if v_type is null or v_type not in ('joueur', 'obs', 'eval', 'liste', 'feuille', 'match', 'suivi')
       or jsonb_typeof(v_data) is distinct from 'object' or v_rid is null or length(v_rid) not between 1 and 299
       or jsonb_typeof(v_data->'maj') is distinct from 'number' or pg_column_size(v_data) > 400000
       or coalesce(jsonb_typeof(v_data->'suppr'), 'boolean') <> 'boolean' then   -- l'appli lit « suppr: 1 » comme un effacement
      raise exception 'element invalide' using errcode = '22023';
    end if;
    v_maj := least(trunc((v_data->>'maj')::numeric), ici + 300000)::bigint;   -- appareil mal réglé : jamais dans le futur
    v_suppr := coalesce(v_data->>'suppr', '') = 'true';
    select * into a from public.recs r where r.type = v_type and r.id = v_rid; v_trouve := found;
    if v_trouve and a.maj >= v_maj then
      if a.data <> jsonb_set(v_data, '{maj}', to_jsonb(v_maj)) then refus := refus || jsonb_build_object('type', v_type, 'data', a.data); 
      else pris := pris || jsonb_build_object('type', v_type, 'id', v_rid, 'maj', a.maj); end if;
      continue;
    end if;
    v_ok := true;
    if v_role = 'synchro' then
      -- Les fiches du référentiel (jamais effacées) et les avis. L'id d'un avis porte son auteur : même effacé puis réécrit, il ne change pas d'auteur.
      v_ok := v_type = 'joueur' and v_rid like 'as-%' and not v_suppr
        or v_type in ('obs', 'eval')
          and (not v_trouve or coalesce(a.data->>'suppr', '') = 'true' or a.data->>'par' = coalesce(v_data->>'par', case when v_suppr then a.data->>'par' end))
          and (v_suppr or v_data->>'par' ~ '^[a-z0-9-]{1,60}$'
            and v_rid = case v_type when 'obs' then (v_data->>'match') || '|' else '' end || (v_data->>'joueur') || '|' || (v_data->>'par'));
    elsif v_role <> 'admin' then
      if v_type in ('obs', 'eval', 'suivi') then
        if v_suppr then
          -- un regroupement de doublons déplace l'avis (« vers ») : il doit exister à sa nouvelle place
          v_ok := not v_trouve or a.data->>'par' = v_id or coalesce((a.data->>'suppr') = 'true', false)
            or exists (select 1 from public.recs r where r.type = v_type and r.id = v_data->>'vers' and r.id <> v_rid and coalesce(r.data->>'suppr', '') <> 'true' and r.data->>'de' = v_rid and r.data - deplace = a.data - deplace);
        elsif v_data->>'par' is distinct from v_id then
          -- écrire au nom d'un autre : seulement pour déplacer un avis qui existe déjà de lui
          v_ok := exists (select 1 from public.recs r where r.type = v_type and r.id = v_data->>'de' and r.data - deplace = v_data - deplace)
            and not v_trouve;
        elsif v_trouve and coalesce(a.data->>'suppr', '') <> 'true' and a.data->>'par' is distinct from v_id then v_ok := false;
        end if;
      elsif v_suppr and v_type in ('joueur', 'match') then
        v_ok := not v_trouve or a.data->>'par' = v_id and not exists (select 1 from public.recs r where r.type in ('obs', 'eval') and coalesce(r.data->>'suppr', '') <> 'true' and r.data->>v_type = v_rid and r.data->>'par' is distinct from v_id)
          -- fusion d'un joueur saisi à la main (« m-… ») : les avis des autres doivent déjà avoir leur copie
          or v_type = 'joueur' and v_rid like 'm-%'
            and exists (select 1 from public.recs r where r.type = v_type and r.id = v_data->>'vers' and r.id <> v_rid and coalesce(r.data->>'suppr', '') <> 'true')
            and not exists (select 1 from public.recs o where o.type in ('obs', 'eval') and coalesce(o.data->>'suppr', '') <> 'true' and o.data->>'joueur' = v_rid and o.data->>'par' is distinct from v_id
              and not exists (select 1 from public.recs c where c.type = o.type and c.id <> o.id and c.data->>'de' = o.id and c.data - deplace = o.data - deplace));
      elsif v_suppr and v_type = 'liste' then
        v_ok := not v_trouve or a.data->>'par' is not distinct from v_id;
      end if;
    end if;
    if v_ok is not true then
      if v_trouve then refus := refus || jsonb_build_object('type', v_type, 'data', a.data);
      else refus := refus || jsonb_build_object('type', v_type, 'data', null, 'id', v_rid); end if;
      continue;
    end if;
    v_data := jsonb_set(v_data, '{maj}', to_jsonb(v_maj));
    if v_trouve then
      insert into prive.historique (par, type, id, data) values (a.modifie_par, v_type, v_rid, a.data);
      update public.recs r set maj = v_maj, data = v_data, modifie_par = auth.uid(), seq = nextval('prive.suite') where r.type = v_type and r.id = v_rid;
    else
      insert into public.recs (type, id, maj, data, modifie_par, seq) values (v_type, v_rid, v_maj, v_data, auth.uid(), nextval('prive.suite'));
    end if;
    pris := pris || jsonb_build_object('type', v_type, 'id', v_rid, 'maj', v_maj);
  end loop;
  return jsonb_build_object('pris', pris, 'refus', refus);
end $$;
revoke all on function public.pousser(jsonb) from public, anon;
grant execute on function public.pousser(jsonb) to authenticated;

-- Après un premier mot de passe changé par la personne elle-même.
create or replace function public.mot_de_passe_change() returns void
language sql security definer set search_path = ''
as $$ update public.membres m set doit_changer = false where m.uid = auth.uid() $$;
revoke all on function public.mot_de_passe_change() from public, anon;
grant execute on function public.mot_de_passe_change() to authenticated;

-- Réveil : le robot GitHub l'appelle plusieurs fois par jour pour que l'offre gratuite ne se mette pas en pause.
-- Ne lit et ne donne aucune donnée du carnet : elle note seulement l'heure, au plus une fois par minute.
create table if not exists prive.eveil (un boolean primary key default true check (un), quand timestamptz not null);
alter table prive.eveil enable row level security;
revoke all on prive.eveil from public, anon, authenticated;
create or replace function public.reveil() returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare t timestamptz;
begin
  insert into prive.eveil as e (un, quand) values (true, now())
    on conflict (un) do update set quand = excluded.quand where e.quand < now() - interval '1 minute';
  select e.quand into t from prive.eveil e;
  return t;
end $$;
revoke all on function public.reveil() from public;
grant execute on function public.reveil() to anon, authenticated;
notify pgrst, 'reload schema';
