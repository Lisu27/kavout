-- KAVOUT : contrôle de la protection. Colle et Run : tout est annulé à la fin, rien ne reste dans la base.
begin;
do $$
declare a uuid := gen_random_uuid(); r uuid := gen_random_uuid(); d uuid := gen_random_uuid(); s uuid := gen_random_uuid(); l uuid := gen_random_uuid(); n int; x jsonb;
  t bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  insert into auth.users (id, email, aud, role) values (a, 'a@essai.invalid', 'authenticated', 'authenticated'), (r, 'r@essai.invalid', 'authenticated', 'authenticated'), (d, 'd@essai.invalid', 'authenticated', 'authenticated'), (s, 's@essai.invalid', 'authenticated', 'authenticated'), (l, 'l@essai.invalid', 'authenticated', 'authenticated');
  insert into public.membres (uid, id, nom, role, actif) values (a, 'essai-admin', 'Essai admin', 'admin', true), (r, 'essai-recruteur', 'Essai recruteur', 'recruteur', true), (d, 'essai-coupe', 'Essai coupe', 'recruteur', false), (l, 'essai-lecteur', 'Essai lecteur', 'lecteur', true);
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

  -- Effacements detournes : l'administrateur pose des fiches, des matchs et un avis ; le recruteur essaie de les faire disparaitre.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  x := public.pousser(jsonb_build_array(
    jsonb_build_object('type', 'joueur', 'data', jsonb_build_object('id', 'm-essai-doublon', 'maj', t, 'par', 'essai-admin')),
    jsonb_build_object('type', 'joueur', 'data', jsonb_build_object('id', 'bsd-essai', 'maj', t, 'par', 'essai-admin')),
    jsonb_build_object('type', 'joueur', 'data', jsonb_build_object('id', 'bsd-essai-2', 'maj', t, 'par', 'essai-admin')),
    jsonb_build_object('type', 'joueur', 'data', jsonb_build_object('id', 'bsd-essai-3', 'maj', t, 'par', 'essai-admin')),
    jsonb_build_object('type', 'match', 'data', jsonb_build_object('id', 'perso-essai', 'maj', t, 'par', 'essai-admin')),
    jsonb_build_object('type', 'match', 'data', jsonb_build_object('id', 'perso-essai-2', 'maj', t, 'par', 'essai-admin')),
    jsonb_build_object('type', 'obs', 'data', jsonb_build_object('id', 'm|m-essai-doublon|essai-admin', 'maj', t, 'par', 'essai-admin', 'match', 'm', 'joueur', 'm-essai-doublon', 'avis', 'suivre', 'notes', jsonb_build_array('vif')))));

  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'obs', 'data', jsonb_build_object('id', 'm|x|essai-recruteur', 'maj', t, 'par', 'essai-recruteur', 'de', 'm|j|essai-admin'))));
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'obs', 'data', jsonb_build_object('id', 'm|j|essai-admin', 'maj', t + 10, 'suppr', true, 'vers', 'm|x|essai-recruteur'))));
  if jsonb_array_length(x->'refus') <> 1 then raise exception 'ECHEC 15 : un recruteur efface l''avis d''un autre avec une fausse copie'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'joueur', 'data', jsonb_build_object('id', 'bsd-essai-3', 'maj', t + 10, 'suppr', true, 'vers', 'bsd-essai-2'))));
  if jsonb_array_length(x->'refus') <> 1 then raise exception 'ECHEC 16 : un recruteur efface une fiche officielle en la disant fusionnee'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'match', 'data', jsonb_build_object('id', 'perso-essai', 'maj', t + 10, 'suppr', true, 'vers', 'perso-essai-2'))));
  if jsonb_array_length(x->'refus') <> 1 then raise exception 'ECHEC 17 : un recruteur efface le match d''un autre'; end if;
  begin
    perform public.pousser(jsonb_build_array(jsonb_build_object('type', 'joueur', 'data', jsonb_build_object('id', 'bsd-essai-2', 'maj', t + 10, 'suppr', 1))));
    raise exception 'ECHEC 18 : un effacement deguise (suppr = 1) passe';
  exception when invalid_parameter_value then null; end;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'obs', 'data', jsonb_build_object('id', 'm|z|essai-admin', 'maj', t, 'par', 'essai-admin', 'de', 'm|m-essai-doublon|essai-admin', 'match', 'm', 'joueur', 'z', 'avis', 'suivre', 'notes', jsonb_build_array('lent')))));
  if jsonb_array_length(x->'refus') <> 1 then raise exception 'ECHEC 19 : un recruteur reecrit les notes d''un autre dans une copie'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'joueur', 'data', jsonb_build_object('id', 'm-essai-doublon', 'maj', t + 10, 'suppr', true, 'vers', 'bsd-essai'))));
  if jsonb_array_length(x->'refus') <> 1 then raise exception 'ECHEC 20 : une fiche part sans les avis des autres'; end if;
  -- La fusion normale (« Reprendre la version officielle ») doit toujours passer, dans l'ordre d'envoi de l'appli.
  x := public.pousser(jsonb_build_array(
    jsonb_build_object('type', 'obs', 'data', jsonb_build_object('id', 'm|bsd-essai|essai-admin', 'maj', t + 20, 'majPar', 'Essai recruteur', 'par', 'essai-admin', 'de', 'm|m-essai-doublon|essai-admin', 'match', 'm', 'joueur', 'bsd-essai', 'avis', 'suivre', 'notes', jsonb_build_array('vif'))),
    jsonb_build_object('type', 'joueur', 'data', jsonb_build_object('id', 'm-essai-doublon', 'maj', t + 30, 'suppr', true, 'vers', 'bsd-essai')),
    jsonb_build_object('type', 'obs', 'data', jsonb_build_object('id', 'm|m-essai-doublon|essai-admin', 'maj', t + 30, 'suppr', true, 'vers', 'm|bsd-essai|essai-admin'))));
  if jsonb_array_length(x->'pris') <> 3 then raise exception 'ECHEC 21 : la fusion normale d''un doublon est refusee'; end if;

  -- Compte « lecteur » : lit le carnet, n'ecrit jamais, ne voit que sa propre ligne de membres.
  perform set_config('request.jwt.claims', json_build_object('sub', l, 'role', 'authenticated')::text, true);
  select count(*) into n from public.recs where id = 'm|j|essai-admin'; if n <> 1 then raise exception 'ECHEC 22 : un lecteur ne voit pas les avis'; end if;
  begin perform public.pousser('[]'); raise exception 'ECHEC 23 : un lecteur ecrit'; exception when insufficient_privilege then null; end;
  select count(*) into n from public.membres; if n <> 1 then raise exception 'ECHEC 24 : un lecteur voit les autres membres'; end if;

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
select 'Protection verifiee : 24 controles reussis' as resultat;
