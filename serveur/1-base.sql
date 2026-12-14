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
-- « synchro » : le service de liaison avec app_scout. Lit le carnet, écrit les effectifs, les fiches joueurs, les avis et les listes, rien d'autre.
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
-- Une liste n'est lue que par son propriétaire (« par »), les personnes de son « membres », les administrateurs et « synchro ».
-- Ses entrées, « <liste>|<joueur> », la suivent.
create or replace function prive.mes_listes() returns setof text
language sql stable security definer set search_path = ''
as $$ select r.id from public.recs r join public.membres m on m.uid = auth.uid() and m.actif where r.type = 'liste' and (r.data->>'par' = m.id or r.data->'membres' ? m.id) $$;
revoke all on function prive.mes_listes() from public, anon;
grant execute on function prive.mes_listes() to authenticated;
drop policy if exists "carnet de la cellule" on public.recs;
create policy "carnet de la cellule" on public.recs for select to authenticated
  using ((select prive.role_actif()) is not null
    and (type not in ('liste', 'entree') or (select prive.role_actif()) in ('admin', 'synchro') or split_part(id, '|', 1) in (select prive.mes_listes())));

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
-- Identifiants du même joueur chez les fournisseurs, en texte : {"transfermarkt": "…", "statsbomb": "…"}. L'application ne les affiche pas.
alter table public.effectifs add column if not exists ids jsonb not null default '{}';
alter table public.effectifs drop constraint if exists effectifs_ids_check;
alter table public.effectifs add constraint effectifs_ids_check
  check (jsonb_typeof(ids) = 'object' and not jsonb_path_exists(ids, 'strict $.* ? (@.type() != "string")'));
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

-- Ancien format « liste.items[] » : chaque item devient une entrée. Rien n'est effacé, et une valeur que l'ancienne version
-- n'a pas changée ne remplace rien : « ancien » garde ce qu'elle disait en dernier. Un joueur retiré depuis ne revient pas.
create or replace function prive.reprendre(l jsonb, p_maj bigint, p_uid uuid) returns void
language plpgsql set search_path = ''
as $$
declare i jsonb; n bigint; v jsonb; d jsonb; k text; v_rid text; v_maj bigint; e public.recs%rowtype;
begin
  for i, n in select t.x, t.n - 1 from jsonb_array_elements(l->'items') with ordinality t(x, n) loop
    v_rid := (l->>'id') || '|' || (i->>'joueur');
    continue when v_rid is null or length(v_rid) > 299 or i->>'joueur' = '' or position('|' in i->>'joueur') > 0;
    v := jsonb_build_object('note', coalesce(i->>'note', ''), 'interet', coalesce(nullif(i->>'interet', ''),
      case i->>'statut' when 'Validé par la cellule' then 'confirmed' when 'Contact pris' then 'in_contact' when 'Écarté' then 'rejected' end, ''));
    select * into e from public.recs r where r.type = 'entree' and r.id = v_rid;
    if not found then
      insert into public.recs (type, id, maj, data, modifie_par, seq) values ('entree', v_rid, p_maj,
        v || jsonb_build_object('id', v_rid, 'liste', l->>'id', 'joueur', i->>'joueur', 'ordre', n, 'maj', p_maj, 'ancien', v)
          || jsonb_strip_nulls(jsonb_build_object('par', l->'par', 'parNom', l->'parNom',
               'statut', case when i->>'statut' in ('Identifié', 'En observation') then i->>'statut' end)),
        p_uid, nextval('prive.suite'));
    elsif coalesce(e.data->>'suppr', '') <> 'true' then
      d := e.data; v_maj := e.maj;
      foreach k in array '{note,interet}'::text[] loop
        if p_maj > e.maj and v->>k is distinct from coalesce(e.data->>k, '')
           and (case when e.data ? 'ancien' then v->>k is distinct from e.data->'ancien'->>k else coalesce(e.data->>k, '') = '' end) then
          d := jsonb_set(d, array[k], v->k); v_maj := p_maj;
        end if;
      end loop;
      d := d || jsonb_build_object('ancien', v, 'maj', v_maj);
      if d <> e.data then
        insert into prive.historique (par, type, id, data) values (e.modifie_par, 'entree', v_rid, e.data);
        update public.recs r set maj = v_maj, data = d, modifie_par = p_uid, seq = nextval('prive.suite') where r.type = 'entree' and r.id = v_rid;
      end if;
    end if;
  end loop;
end $$;
revoke all on function prive.reprendre(jsonb, bigint, uuid) from public, anon, authenticated;
-- Forme d'une liste : échéance en AAAA-MM-JJ (un ancien texte libre rejoint le besoin). « items » reste, vide, pour
-- les appareils pas encore à jour, qui planteraient sans lui.
create or replace function prive.liste_propre(d jsonb) returns jsonb
language sql immutable set search_path = ''
as $$ select d || '{"items": []}'::jsonb || case when coalesce(d->>'echeance', '') ~ '^([0-9]{4}-[0-9]{2}-[0-9]{2})?$' then '{}'::jsonb
  else jsonb_build_object('echeance', '', 'besoin', concat_ws(' · ', nullif(d->>'besoin', ''), d->>'echeance')) end $$;
revoke all on function prive.liste_propre(jsonb) from public, anon, authenticated;

-- Listes d'avant les droits (sans « membres ») : ceux qui les voyaient les gardent. Ne fait rien au second passage.
do $$
declare r public.recs%rowtype; tous jsonb;
begin
  perform pg_advisory_xact_lock(7203511);
  select coalesce(jsonb_object_agg(m.id, case m.role when 'lecteur' then 'lecture' else 'edition' end), '{}') into tous
    from public.membres m where m.actif and m.role <> 'synchro';
  for r in select * from public.recs x where x.type = 'liste' and not x.data ? 'membres' order by x.maj desc loop
    insert into prive.historique (par, type, id, data) values (r.modifie_par, 'liste', r.id, r.data);
    if coalesce(r.data->>'suppr', '') <> 'true' then
      if jsonb_typeof(r.data->'items') = 'array' then
        perform prive.reprendre(r.data, r.maj, r.modifie_par);
        -- « Identifié » et « En observation » étaient des statuts de liste : ils passent sur la fiche du joueur qui n'en a pas.
        with a as (
          select distinct on (j.id) j.id, j.modifie_par, j.data,
              case i->>'statut' when 'Identifié' then 'identified' else 'to_observe' end as statut
            from jsonb_array_elements(r.data->'items') i
            join public.recs j on j.type = 'joueur' and j.id = i->>'joueur'
            where i->>'statut' in ('Identifié', 'En observation') and coalesce(j.data->>'observation', '') = '' and coalesce(j.data->>'suppr', '') <> 'true'),
          h as (insert into prive.historique (par, type, id, data) select a.modifie_par, 'joueur', a.id, a.data from a)
        update public.recs j set maj = j.maj + 1, data = j.data || jsonb_build_object('observation', a.statut, 'maj', j.maj + 1), seq = nextval('prive.suite')
          from a where j.type = 'joueur' and j.id = a.id;   -- « + 1 » : une saisie faite hors ligne reste plus récente
      end if;
      r.data := prive.liste_propre(r.data);
    end if;
    -- « maj » inchangé pour la même raison.
    update public.recs x set data = r.data || jsonb_build_object('membres', tous), seq = nextval('prive.suite') where x.type = 'liste' and x.id = r.id;
  end loop;
end $$;

-- Union de deux listes d'identifiants de membres (texte « [a-z0-9-]{1,60} » seul, ordre de première apparition) :
-- sert à « pris_par » des entrées, qui ne fait que grandir.
create or replace function prive.union_ids(a jsonb, b jsonb) returns jsonb
language sql immutable set search_path = ''
as $$ select coalesce(jsonb_agg(u.i order by u.o), '[]'::jsonb) from (
  select t.i, min(t.o) as o from (
    select e.value as i, e.ordinality as o from jsonb_array_elements_text(case when jsonb_typeof(a) = 'array' then a else '[]'::jsonb end) with ordinality e
    union all
    select e.value, 1000000 + e.ordinality from jsonb_array_elements_text(case when jsonb_typeof(b) = 'array' then b else '[]'::jsonb end) with ordinality e
  ) t where t.i ~ '^[a-z0-9-]{1,60}$' group by t.i) u $$;
revoke all on function prive.union_ids(jsonb, jsonb) from public, anon, authenticated;

-- Seule porte d'écriture du carnet. La version la plus récente gagne, l'ancienne part dans l'historique.
-- Effacer l'avis d'un autre, une fiche joueur ou un match : administrateur seulement, sauf fusion d'un doublon saisi à la main.
-- Listes et entrées : écrites par le propriétaire, les membres en « edition » et les administrateurs.
-- Partage (« membres ») : changé par le propriétaire, un administrateur ou « synchro ». « par » : par « synchro » seule.
-- Demande de rapport (entrée) : « pris_par » ne fait que grandir (union, jamais réécrit par un appareil : il envoie « prend: true » et le
-- serveur ajoute son identifiant, sans toucher au reste) ; « demande_a » (destinataires) vient de « synchro » seule.
create or replace function public.pousser(p jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_role text; v_id text; x jsonb; a public.recs%rowtype; v_trouve boolean; v_maj bigint; v_data jsonb;
  v_type text; v_rid text; v_suppr boolean; v_ok boolean;
  v_liste jsonb; v_lid text; v_joueur text; v_droit text; v_vu boolean; v_efface boolean; v_par text; v_membres jsonb;
  v_prend boolean; v_pris jsonb; v_dem jsonb;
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
    if v_type is null or v_type not in ('joueur', 'obs', 'eval', 'liste', 'entree', 'feuille', 'match', 'suivi')
       or jsonb_typeof(v_data) is distinct from 'object' or v_rid is null or length(v_rid) not between 1 and 299
       or jsonb_typeof(v_data->'maj') is distinct from 'number' or pg_column_size(v_data) > 400000
       or coalesce(jsonb_typeof(v_data->'suppr'), 'boolean') <> 'boolean' then   -- l'appli lit « suppr: 1 » comme un effacement
      raise exception 'element invalide' using errcode = '22023';
    end if;
    v_maj := least(trunc((v_data->>'maj')::numeric), ici + 300000)::bigint;   -- appareil mal réglé : jamais dans le futur
    v_suppr := coalesce(v_data->>'suppr', '') = 'true';
    select * into a from public.recs r where r.type = v_type and r.id = v_rid; v_trouve := found;
    v_ok := true; v_vu := true;   -- « vu » : la version du serveur peut être renvoyée à cette personne
    if v_type in ('liste', 'entree') then
      v_lid := split_part(v_rid, '|', 1);
      if v_type = 'liste' then v_liste := a.data;
      else select r.data into v_liste from public.recs r where r.type = 'liste' and r.id = v_lid; end if;
      v_droit := case when v_role = 'admin' or v_liste->>'par' = v_id then 'edition' else v_liste->'membres'->>v_id end;
      v_efface := coalesce(v_liste->>'suppr', '') = 'true';
      v_vu := v_role = 'synchro' or v_droit is not null;
      if v_type = 'liste' then
        -- L'appareil n'envoie jamais « membres » entier mais ses seuls changements (« partage », null = retiré) :
        -- ainsi une copie en retard ne rend pas un accès retiré ailleurs. Un effacement garde les membres, pour qu'ils le reçoivent.
        if v_role <> 'synchro' then
          v_par := case when v_trouve then a.data->>'par' else v_id end;
          v_membres := case when v_trouve then a.data->'membres' else jsonb_build_object(v_id, 'edition') end;
          if (v_role = 'admin' or v_par = v_id) and jsonb_typeof(v_data->'partage') = 'object' then
            select jsonb_strip_nulls(coalesce(v_membres, '{}') || coalesce(jsonb_object_agg(d.key, d.value), '{}')) into v_membres
              from jsonb_each_text(v_data->'partage') d
              where d.key is distinct from v_par and (d.value is null
                or d.value in ('lecture', 'edition') and exists (select 1 from public.membres m where m.id = d.key and m.role <> 'synchro'));
          end if;
          v_data := v_data - 'membres' - 'par' || jsonb_strip_nulls(jsonb_build_object('membres', v_membres, 'par', v_par));
        elsif v_suppr and v_trouve then
          v_data := jsonb_strip_nulls(jsonb_build_object('membres', a.data->'membres', 'par', a.data->'par')) || v_data;
        end if;
        v_data := v_data - 'partage';
        if v_role = 'synchro' then
          v_ok := position('|' in v_rid) = 0 and (v_suppr or case when jsonb_typeof(v_data->'membres') = 'object'
            then not exists (select 1 from jsonb_each_text(v_data->'membres') m where m.value is null or m.value not in ('lecture', 'edition')) else false end);
        elsif not v_trouve then
          v_ok := v_rid ~ '^[A-Za-z0-9_-]{1,100}$' and v_rid not like 'as-%';   -- « as- » : les listes nées dans app_scout
        else   -- une liste effacée le reste ; l'effacer : son auteur ou un administrateur
          v_ok := v_droit = 'edition' and case when v_suppr then v_efface or v_role = 'admin' or a.data->>'par' = v_id else not v_efface end;
        end if;
        if not v_suppr then
          if v_ok and v_role <> 'synchro' and jsonb_typeof(v_data->'items') = 'array' then
            perform prive.reprendre(v_data, v_maj, auth.uid());   -- même si la liste elle-même est en retard
          end if;
          v_data := prive.liste_propre(v_data);
        end if;
      else
        v_joueur := substr(v_rid, length(v_lid) + 2);
        v_ok := v_joueur <> '' and position('|' in v_joueur) = 0
          and (v_suppr or coalesce(v_data->>'liste' = v_lid and v_data->>'joueur' = v_joueur, false))
          and case when v_role = 'synchro' then v_suppr or v_liste is not null and not v_efface
              else v_liste is not null and v_droit = 'edition' and not v_efface end;
      end if;
    end if;
    if v_type = 'entree' and v_ok and not v_suppr then
      v_prend := v_role <> 'synchro' and v_data->'prend' = 'true'::jsonb;
      v_pris := prive.union_ids(a.data->'pris_par', case when v_role = 'synchro' then v_data->'pris_par' end);
      v_dem := case when v_role = 'synchro' and v_data ? 'demande_a' then prive.union_ids(null, v_data->'demande_a') else prive.union_ids(a.data->'demande_a', null) end;
      if v_prend then   -- « Je m'en occupe » : seulement sur une demande qui existe ; refaite, elle ne change rien
        if not v_trouve or coalesce(a.data->>'suppr', '') = 'true' then v_ok := false;
        elsif v_pris ? v_id then
          pris := pris || jsonb_build_object('type', v_type, 'id', v_rid, 'maj', a.maj); continue;
        else v_pris := v_pris || to_jsonb(v_id); v_data := a.data; v_maj := a.maj + 1; end if;
      end if;
      if v_ok then
        v_data := v_data - 'prend' - 'pris_par' - 'demande_a' || jsonb_strip_nulls(jsonb_build_object(
          'pris_par', case when v_pris <> '[]'::jsonb then v_pris end, 'demande_a', case when v_dem <> '[]'::jsonb then v_dem end));
      end if;
    end if;
    if v_trouve and a.maj >= v_maj then
      if a.data = jsonb_set(v_data, '{maj}', to_jsonb(v_maj)) then pris := pris || jsonb_build_object('type', v_type, 'id', v_rid, 'maj', a.maj);
      elsif v_vu then refus := refus || jsonb_build_object('type', v_type, 'data', a.data);
      else refus := refus || jsonb_build_object('type', v_type, 'data', null, 'id', v_rid); end if;
      continue;
    end if;
    if v_type in ('liste', 'entree') then null;   -- jugées plus haut
    elsif v_role = 'synchro' then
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
      end if;
    end if;
    if v_ok is not true then
      if v_trouve and v_vu then refus := refus || jsonb_build_object('type', v_type, 'data', a.data);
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

-- Bouton « Synchroniser » : une seule ligne. « demandee » monte à chaque clic d'un admin ou d'un recruteur ; le service d'app_scout
-- lit le numéro, envoie, puis acquitte CE numéro : un clic arrivé pendant l'envoi reste en attente. Aucun droit direct sur la table.
create table if not exists prive.demande_synchro (
  un boolean primary key default true check (un),
  demandee bigint not null default 0, faite bigint not null default 0, quand timestamptz, par uuid
);
alter table prive.demande_synchro enable row level security;
revoke all on prive.demande_synchro from public, anon, authenticated;
-- Renvoie {"deja": true} si une demande attendait déjà (le clic est compté quand même : il couvre ce qui vient d'être saisi).
create or replace function public.demander_synchro() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_role text := prive.role_actif(); deja boolean;
begin
  if v_role is null or v_role not in ('admin', 'recruteur') then raise exception 'acces refuse' using errcode = '42501'; end if;
  insert into prive.demande_synchro as d (un, demandee, quand, par) values (true, 1, now(), auth.uid())
    on conflict (un) do update set demandee = d.demandee + 1, quand = now(), par = auth.uid()
    returning d.demandee - 1 > d.faite into deja;
  return jsonb_build_object('deja', deja);
end $$;
revoke all on function public.demander_synchro() from public, anon;
grant execute on function public.demander_synchro() to authenticated;
-- Réservées au compte « synchro » : numéro de la demande en attente (null s'il n'y en a pas), puis acquittement de ce numéro.
-- Dans « public » (et non « prive ») : l'API ne publie que ce schéma.
create or replace function public.demande_synchro_en_attente() returns bigint
language plpgsql stable security definer set search_path = ''
as $$
begin
  if prive.role_actif() is distinct from 'synchro' then raise exception 'acces refuse' using errcode = '42501'; end if;
  return (select d.demandee from prive.demande_synchro d where d.demandee > d.faite);
end $$;
revoke all on function public.demande_synchro_en_attente() from public, anon;
grant execute on function public.demande_synchro_en_attente() to authenticated;
create or replace function public.demande_synchro_faite(p_n bigint) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if prive.role_actif() is distinct from 'synchro' then raise exception 'acces refuse' using errcode = '42501'; end if;
  update prive.demande_synchro d set faite = greatest(d.faite, least(p_n, d.demandee)) where true;
end $$;
revoke all on function public.demande_synchro_faite(bigint) from public, anon;
grant execute on function public.demande_synchro_faite(bigint) to authenticated;
notify pgrst, 'reload schema';
