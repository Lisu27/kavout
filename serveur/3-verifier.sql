-- KAVOUT : contrôle de la protection. Colle et Run : tout est annulé à la fin, rien ne reste dans la base.
begin;
do $$
declare a uuid := gen_random_uuid(); r uuid := gen_random_uuid(); d uuid := gen_random_uuid(); s uuid := gen_random_uuid(); n int; x jsonb;
  t bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  insert into auth.users (id, email, aud, role) values (a, 'a@essai.invalid', 'authenticated', 'authenticated'), (r, 'r@essai.invalid', 'authenticated', 'authenticated'), (d, 'd@essai.invalid', 'authenticated', 'authenticated'), (s, 's@essai.invalid', 'authenticated', 'authenticated');
  insert into public.membres (uid, id, nom, role, actif) values (a, 'essai-admin', 'Essai admin', 'admin', true), (r, 'essai-recruteur', 'Essai recruteur', 'recruteur', true), (d, 'essai-coupe', 'Essai coupe', 'recruteur', false);
  perform set_config('role', 'authenticated', true);

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'obs', 'data', jsonb_build_object('id', 'm|j|essai-admin', 'maj', t, 'par', 'essai-admin', 'joueur', 'j', 'avis', 'suivre'))));
  if jsonb_array_length(x->'pris') <> 1 then raise exception 'ECHEC 1 : un administrateur ne peut pas ecrire'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  select count(*) into n from public.recs where id = 'm|j|essai-admin'; if n <> 1 then raise exception 'ECHEC 2 : un recruteur ne voit pas les avis'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'obs', 'data', jsonb_build_object('id', 'm|j|essai-admin', 'maj', t + 5, 'suppr', true))));
  if jsonb_array_length(x->'refus') <> 1 then raise exception 'ECHEC 3 : un recruteur efface l''avis d''un autre'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'obs', 'data', jsonb_build_object('id', 'm|k|essai-admin', 'maj', t, 'par', 'essai-admin', 'joueur', 'k', 'avis', 'sanssuite'))));
  if jsonb_array_length(x->'refus') <> 1 then raise exception 'ECHEC 4 : un recruteur ecrit au nom d''un autre'; end if;
  begin insert into public.recs (type, id, maj, data, seq) values ('obs', 'z', 1, '{}', 1); raise exception 'ECHEC 5'; exception when insufficient_privilege then null; end;
  begin update public.membres set role = 'admin' where uid = r; raise exception 'ECHEC 6 : un recruteur change son role'; exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  select count(*) into n from public.recs; if n <> 0 then raise exception 'ECHEC 7 : un compte coupe lit encore'; end if;
  begin perform public.pousser('[]'); raise exception 'ECHEC 8 : un compte coupe ecrit encore'; exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
  select count(*) into n from public.recs; if n <> 0 then raise exception 'ECHEC 9 : un inconnu connecte lit'; end if;
  select count(*) into n from public.membres; if n <> 0 then raise exception 'ECHEC 10 : un inconnu voit la liste des membres'; end if;

  perform set_config('role', 'anon', true); perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin perform 1 from public.recs; raise exception 'ECHEC 11 : lecture sans compte'; exception when insufficient_privilege then null; end;
  begin perform public.pousser('[]'); raise exception 'ECHEC 12 : ecriture sans compte'; exception when insufficient_privilege then null; end;
  if public.reveil() is null then raise exception 'ECHEC 13 : le reveil ne repond pas'; end if;
  begin perform 1 from prive.eveil; raise exception 'ECHEC 14 : le coffre prive est lisible'; exception when insufficient_privilege then null; end;
  perform set_config('role', 'postgres', true);
end $$;
rollback;
select 'Protection verifiee : 14 controles reussis' as resultat;
