-- KAVOUT : contrôle de la protection. Colle et Run : tout est annulé à la fin, rien ne reste dans la base.
begin;
do $$
declare a uuid := gen_random_uuid(); r uuid := gen_random_uuid(); d uuid := gen_random_uuid(); s uuid := gen_random_uuid(); l uuid := gen_random_uuid(); y uuid := gen_random_uuid(); n int; x jsonb; ob jsonb; bil jsonb; m1 bigint;
  e1 text := 'as-00000000-0000-4000-8000-000000000001';
  t bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  insert into auth.users (id, email, aud, role) values (a, 'a@essai.invalid', 'authenticated', 'authenticated'), (r, 'r@essai.invalid', 'authenticated', 'authenticated'), (d, 'd@essai.invalid', 'authenticated', 'authenticated'), (s, 's@essai.invalid', 'authenticated', 'authenticated'), (l, 'l@essai.invalid', 'authenticated', 'authenticated'), (y, 'y@essai.invalid', 'authenticated', 'authenticated');
  insert into public.membres (uid, id, nom, role, actif) values (a, 'essai-admin', 'Essai admin', 'admin', true), (r, 'essai-recruteur', 'Essai recruteur', 'recruteur', true), (d, 'essai-coupe', 'Essai coupe', 'recruteur', false), (l, 'essai-lecteur', 'Essai lecteur', 'lecteur', true), (y, 'essai-synchro', 'Essai synchro', 'synchro', true);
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

  -- Compte « synchro » : lit le carnet et les membres, ecrit les effectifs, les fiches joueurs et les avis, rien d'autre.
  perform set_config('request.jwt.claims', json_build_object('sub', y, 'role', 'authenticated')::text, true);
  select count(*) into n from public.recs where id = 'm|j|essai-admin'; if n <> 1 then raise exception 'ECHEC 25 : la synchro ne lit pas le carnet'; end if;
  select count(*) into n from public.membres where id like 'essai-%'; if n <> 5 then raise exception 'ECHEC 26 : la synchro ne lit pas les membres'; end if;
  insert into public.effectifs (id, nom, alias) values (e1, 'Joueur Essai', '{m-essai}');
  select maj into m1 from public.effectifs where id = e1; if m1 < t then raise exception 'ECHEC 27 : un effectif n''est pas date par la base'; end if;
  update public.effectifs set nom = 'Joueur Essai', maj = 1 where id = e1;
  select count(*) into n from public.effectifs where id = e1 and maj = m1; if n <> 1 then raise exception 'ECHEC 28 : un renvoi a l''identique change la date'; end if;
  perform pg_sleep(0.01);
  update public.effectifs set retire = true where id = e1;
  select count(*) into n from public.effectifs where id = e1 and retire and maj > m1; if n <> 1 then raise exception 'ECHEC 29 : la synchro ne corrige pas un effectif'; end if;
  begin delete from public.effectifs where id = e1; raise exception 'ECHEC 30 : la synchro efface un effectif'; exception when insufficient_privilege then null; end;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'joueur', 'data', jsonb_build_object('id', e1, 'maj', t, 'nom', 'Joueur Essai'))));
  if jsonb_array_length(x->'pris') <> 1 then raise exception 'ECHEC 31 : la synchro n''ecrit pas une fiche joueur'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'joueur', 'data', jsonb_build_object('id', e1, 'maj', t + 40, 'suppr', true))));
  if jsonb_array_length(x->'refus') <> 1 then raise exception 'ECHEC 32 : la synchro efface une fiche joueur'; end if;
  x := public.pousser((select jsonb_agg(jsonb_build_object('type', v, 'data', jsonb_build_object('id', 'essai-synchro-' || v, 'maj', t, 'par', 'essai-synchro'))) from unnest(array['liste', 'match', 'feuille', 'suivi']) v));
  if jsonb_array_length(x->'refus') <> 4 then raise exception 'ECHEC 33 : la synchro ecrit autre chose qu''une fiche joueur ou un avis'; end if;
  begin update public.membres set role = 'admin' where uid = y; raise exception 'ECHEC 34 : la synchro change son role'; exception when insufficient_privilege then null; end;
  x := public.pousser((select jsonb_agg(jsonb_build_object('type', 'joueur', 'data', jsonb_build_object('id', v, 'maj', t, 'nom', 'Intrus'))) from unnest(array['m-essai-synchro', 'bsd-999999999']) v));
  if jsonb_array_length(x->'refus') <> 2 then raise exception 'ECHEC 43 : la synchro ecrit une fiche hors referentiel'; end if;

  -- Avis venus d'app_scout : la synchro les cree, les corrige et les efface, sans jamais changer leur auteur (membre ou non).
  ob := jsonb_build_object('id', 'essai-match|' || e1 || '|essai-recruteur', 'match', 'essai-match', 'joueur', e1, 'par', 'essai-recruteur', 'maj', t);
  bil := jsonb_build_object('id', e1 || '|u-essai', 'joueur', e1, 'par', 'u-essai', 'maj', t);
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'obs', 'data', ob), jsonb_build_object('type', 'eval', 'data', bil)));
  if jsonb_array_length(x->'pris') <> 2 then raise exception 'ECHEC 44 : la synchro ne cree pas un avis'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'obs', 'data', ob || jsonb_build_object('maj', t + 1, 'niveau', 'B')), jsonb_build_object('type', 'eval', 'data', bil || jsonb_build_object('maj', t + 1, 'niveau', 'B'))));
  if jsonb_array_length(x->'pris') <> 2 then raise exception 'ECHEC 45 : la synchro ne corrige pas un avis'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'obs', 'data', ob || jsonb_build_object('maj', t + 2, 'par', 'essai-admin'))));
  if jsonb_array_length(x->'refus') <> 1 then raise exception 'ECHEC 46 : la synchro change l''auteur d''un avis'; end if;
  x := public.pousser(jsonb_build_array(
    jsonb_build_object('type', 'eval', 'data', bil || jsonb_build_object('id', e1 || '|essai-admin')),
    jsonb_build_object('type', 'obs', 'data', bil || jsonb_build_object('id', e1 || '|u-essai-2', 'par', 'u-essai-2')),
    jsonb_build_object('type', 'eval', 'data', bil - 'par' || jsonb_build_object('id', e1 || '|')),
    jsonb_build_object('type', 'eval', 'data', bil || jsonb_build_object('id', e1 || '|Pas un id', 'par', 'Pas un id'))));
  if jsonb_array_length(x->'refus') <> 4 then raise exception 'ECHEC 47 : la synchro cree un avis dont l''id ne porte pas l''auteur'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'obs', 'data', jsonb_build_object('id', ob->>'id', 'maj', t + 3, 'suppr', true, 'par', 'essai-admin'))));
  if jsonb_array_length(x->'refus') <> 1 then raise exception 'ECHEC 48 : la synchro efface un avis sous un autre nom'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'obs', 'data', jsonb_build_object('id', ob->>'id', 'maj', t + 4, 'suppr', true))));
  if jsonb_array_length(x->'pris') <> 1 then raise exception 'ECHEC 49 : la synchro n''efface pas un avis'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'obs', 'data', ob || jsonb_build_object('maj', t + 5, 'par', 'essai-admin'))));
  if jsonb_array_length(x->'refus') <> 1 then raise exception 'ECHEC 50 : un avis efface change d''auteur en revenant'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'obs', 'data', ob || jsonb_build_object('maj', t + 6))));
  if jsonb_array_length(x->'pris') <> 1 then raise exception 'ECHEC 51 : un avis efface ne revient pas pour son auteur'; end if;
  x := public.pousser((select jsonb_agg(jsonb_build_object('type', k, 'data', jsonb_build_object('id', 'perso-essai', 'maj', t + 50, 'suppr', true))) from unnest(array['liste', 'match', 'feuille', 'suivi']) k));
  if jsonb_array_length(x->'refus') <> 4 then raise exception 'ECHEC 52 : la synchro efface autre chose qu''un avis'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'obs', 'data', ob || jsonb_build_object('maj', t + 7, 'texte', 'repris'))));
  if jsonb_array_length(x->'pris') <> 1 then raise exception 'ECHEC 53 : un recruteur ne reprend pas son avis venu d''app_scout'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'eval', 'data', bil || jsonb_build_object('maj', t + 7)), jsonb_build_object('type', 'eval', 'data', jsonb_build_object('id', bil->>'id', 'maj', t + 8, 'suppr', true))));
  if jsonb_array_length(x->'refus') <> 2 then raise exception 'ECHEC 54 : un recruteur touche a l''avis d''un autre venu d''app_scout'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  select count(*) into n from public.effectifs where id = e1; if n <> 1 then raise exception 'ECHEC 35 : un recruteur ne voit pas les effectifs'; end if;
  begin insert into public.effectifs (id, nom) values ('as-00000000-0000-4000-8000-000000000002', 'Intrus'); raise exception 'ECHEC 36 : un recruteur ajoute un effectif'; exception when insufficient_privilege then null; end;
  update public.effectifs set nom = 'Intrus' where id = e1; get diagnostics n = row_count; if n <> 0 then raise exception 'ECHEC 37 : un recruteur change un effectif'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  update public.effectifs set nom = 'Intrus' where id = e1; get diagnostics n = row_count; if n <> 0 then raise exception 'ECHEC 38 : un administrateur change un effectif'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', l, 'role', 'authenticated')::text, true);
  select count(*) into n from public.effectifs where id = e1; if n <> 1 then raise exception 'ECHEC 39 : un lecteur ne voit pas les effectifs'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  select count(*) into n from public.effectifs; if n <> 0 then raise exception 'ECHEC 40 : un compte coupe lit les effectifs'; end if;
  select count(*) into n from public.recs; if n <> 0 then raise exception 'ECHEC 7 : un compte coupe lit encore'; end if;
  begin perform public.pousser('[]'); raise exception 'ECHEC 8 : un compte coupe ecrit encore'; exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
  select count(*) into n from public.recs; if n <> 0 then raise exception 'ECHEC 9 : un inconnu connecte lit'; end if;
  select count(*) into n from public.membres; if n <> 0 then raise exception 'ECHEC 10 : un inconnu voit la liste des membres'; end if;
  select count(*) into n from public.effectifs; if n <> 0 then raise exception 'ECHEC 41 : un inconnu lit les effectifs'; end if;

  perform set_config('role', 'anon', true); perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin perform 1 from public.recs; raise exception 'ECHEC 11 : lecture sans compte'; exception when insufficient_privilege then null; end;
  begin perform public.pousser('[]'); raise exception 'ECHEC 12 : ecriture sans compte'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.effectifs; raise exception 'ECHEC 42 : effectifs lisibles sans compte'; exception when insufficient_privilege then null; end;
  if public.reveil() is null then raise exception 'ECHEC 13 : le reveil ne repond pas'; end if;
  begin perform 1 from prive.eveil; raise exception 'ECHEC 14 : le coffre prive est lisible'; exception when insufficient_privilege then null; end;
  perform set_config('role', 'postgres', true);
end $$;
rollback;
select 'Protection verifiee : 54 controles reussis' as resultat;
