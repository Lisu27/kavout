-- KAVOUT : contrôle de la protection. Colle et Run : tout est annulé à la fin, rien ne reste dans la base.
begin;
do $$
declare a uuid := gen_random_uuid(); r uuid := gen_random_uuid(); d uuid := gen_random_uuid(); s uuid := gen_random_uuid(); l uuid := gen_random_uuid(); y uuid := gen_random_uuid(); n int; x jsonb; ob jsonb; bil jsonb; li jsonb; en jsonb; faux jsonb; m1 bigint; v1 bigint; dm jsonb; ed jsonb;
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

  -- Compte « synchro » : lit le carnet et les membres, ecrit les effectifs, les fiches joueurs, les avis et les listes, rien d'autre.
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
  select maj into m1 from public.effectifs where id = e1 and ids = '{}'; perform pg_sleep(0.01);
  update public.effectifs set ids = '{"transfermarkt": "essai-1", "reep": "essai-2"}' where id = e1;
  select count(*) into n from public.effectifs where id = e1 and ids->>'reep' = 'essai-2' and maj > m1;
  if n <> 1 then raise exception 'ECHEC 77 : la synchro n''ecrit pas les identifiants d''un effectif, ou les appareils ne les relisent pas'; end if;
  foreach faux in array array['[]', '"x"', '{"a": 1}', '{"a": null}', '{"a": ["x"]}', '{"a": {"b": "x"}}']::jsonb[] loop
    begin update public.effectifs set ids = faux where id = e1; raise exception 'ECHEC 78 : identifiants mal formes acceptes'; exception when check_violation then null; end;
  end loop;
  begin delete from public.effectifs where id = e1; raise exception 'ECHEC 30 : la synchro efface un effectif'; exception when insufficient_privilege then null; end;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'joueur', 'data', jsonb_build_object('id', e1, 'maj', t, 'nom', 'Joueur Essai'))));
  if jsonb_array_length(x->'pris') <> 1 then raise exception 'ECHEC 31 : la synchro n''ecrit pas une fiche joueur'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'joueur', 'data', jsonb_build_object('id', e1, 'maj', t + 40, 'suppr', true))));
  if jsonb_array_length(x->'refus') <> 1 then raise exception 'ECHEC 32 : la synchro efface une fiche joueur'; end if;
  x := public.pousser((select jsonb_agg(jsonb_build_object('type', v, 'data', jsonb_build_object('id', 'essai-synchro-' || v, 'maj', t, 'par', 'essai-synchro'))) from unnest(array['match', 'feuille', 'suivi']) v));
  if jsonb_array_length(x->'refus') <> 3 then raise exception 'ECHEC 33 : la synchro ecrit un match, une feuille ou un suivi'; end if;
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
  x := public.pousser((select jsonb_agg(jsonb_build_object('type', k, 'data', jsonb_build_object('id', 'perso-essai', 'maj', t + 50, 'suppr', true))) from unnest(array['match', 'feuille', 'suivi']) k));
  if jsonb_array_length(x->'refus') <> 3 then raise exception 'ECHEC 52 : la synchro efface un match, une feuille ou un suivi'; end if;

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

  -- Listes : chacun ne voit et n'ecrit que les siennes et celles partagees avec lui ; un administrateur, toutes.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  li := jsonb_build_object('id', 'liste-essai-a', 'maj', t, 'nom', 'Essai A', 'par', 'essai-recruteur', 'membres', jsonb_build_object('essai-recruteur', 'edition'));
  en := jsonb_build_object('id', 'liste-essai-a|' || e1, 'liste', 'liste-essai-a', 'joueur', e1, 'maj', t, 'note', 'secret');
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', li), jsonb_build_object('type', 'entree', 'data', en)));
  select count(*) into n from public.recs where id = 'liste-essai-a' and data->'membres' = '{"essai-admin": "edition"}' and data->>'par' = 'essai-admin';
  if jsonb_array_length(x->'pris') <> 2 or n <> 1 then raise exception 'ECHEC 55 : une liste creee n''a pas son auteur pour seul membre'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', li), jsonb_build_object('type', 'entree', 'data', en)));
  if jsonb_array_length(x->'pris') <> 2 then raise exception 'ECHEC 56 : un renvoi a l''identique d''une liste est refuse'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', li || '{"id": "as-essai-intrus"}')));
  if jsonb_array_length(x->'refus') <> 1 then raise exception 'ECHEC 57 : une personne prend un id reserve a app_scout'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  select count(*) into n from public.recs where split_part(id, '|', 1) = 'liste-essai-a';
  if n <> 0 then raise exception 'ECHEC 58 : un recruteur voit la liste d''un autre'; end if;
  x := public.pousser(jsonb_build_array(
    jsonb_build_object('type', 'liste', 'data', li || jsonb_build_object('maj', t + 9, 'nom', 'Prise')),
    jsonb_build_object('type', 'entree', 'data', en || jsonb_build_object('maj', t + 9, 'note', 'pris')),
    jsonb_build_object('type', 'entree', 'data', jsonb_build_object('id', en->>'id', 'maj', t + 9, 'suppr', true)),
    jsonb_build_object('type', 'liste', 'data', li || jsonb_build_object('maj', 1)),
    jsonb_build_object('type', 'entree', 'data', en || jsonb_build_object('maj', 1, 'note', 'x'))));
  if jsonb_array_length(x->'refus') <> 5 then raise exception 'ECHEC 59 : un recruteur ecrit dans la liste d''un autre'; end if;
  if x::text like '%secret%' or x::text like '%Essai A%' then raise exception 'ECHEC 60 : un refus montre le contenu d''une liste cachee'; end if;

  -- La synchro partage : lecture pour le recruteur et le lecteur.
  perform set_config('request.jwt.claims', json_build_object('sub', y, 'role', 'authenticated')::text, true);
  select count(*) into n from public.recs where split_part(id, '|', 1) = 'liste-essai-a';
  if n <> 2 then raise exception 'ECHEC 61 : la synchro ne lit pas toutes les listes'; end if;
  li := jsonb_build_object('id', 'as-essai-liste', 'maj', t, 'nom', 'Essai B', 'echeance', '2027-01-31', 'par', 'u-essai', 'membres', jsonb_build_object('essai-recruteur', 'lecture', 'essai-lecteur', 'lecture', 'u-essai', 'edition'));
  en := jsonb_build_object('id', 'as-essai-liste|' || e1, 'liste', 'as-essai-liste', 'joueur', e1, 'maj', t, 'interet', '', 'note', '', 'ordre', 0);
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', li), jsonb_build_object('type', 'entree', 'data', en)));
  if jsonb_array_length(x->'pris') <> 2 then raise exception 'ECHEC 62 : la synchro n''ecrit pas une liste et son entree'; end if;
  x := public.pousser(jsonb_build_array(
    jsonb_build_object('type', 'liste', 'data', li - 'membres' || jsonb_build_object('maj', t + 1)),
    jsonb_build_object('type', 'liste', 'data', li || jsonb_build_object('maj', t + 1, 'membres', jsonb_build_object('essai-recruteur', 'tout'))),
    jsonb_build_object('type', 'entree', 'data', en || jsonb_build_object('id', 'as-essai-liste|autre', 'maj', t + 1)),
    jsonb_build_object('type', 'entree', 'data', en || jsonb_build_object('id', 'as-inconnue|' || e1, 'liste', 'as-inconnue'))));
  if jsonb_array_length(x->'refus') <> 4 then raise exception 'ECHEC 63 : la synchro ecrit une liste ou une entree mal formee'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.recs where split_part(id, '|', 1) = 'as-essai-liste';
  x := public.pousser(jsonb_build_array(
    jsonb_build_object('type', 'entree', 'data', en || jsonb_build_object('maj', t + 1, 'note', 'admin')),
    jsonb_build_object('type', 'entree', 'data', en || jsonb_build_object('id', 'as-inconnue|' || e1, 'liste', 'as-inconnue'))));
  if n <> 2 or jsonb_array_length(x->'pris') <> 1 or jsonb_array_length(x->'refus') <> 1 then
    raise exception 'ECHEC 64 : un administrateur ne voit ou n''ecrit pas une liste d''un autre, ou ecrit dans une liste inexistante'; end if;

  -- Demande de rapport : « pris_par » ne fait que grandir (union), « demande_a » vient de la synchro seule.
  perform set_config('request.jwt.claims', json_build_object('sub', y, 'role', 'authenticated')::text, true);
  dm := jsonb_build_object('id', 'as-essai-demande', 'maj', t, 'nom', 'Rapports', 'par', 'u-essai', 'membres', jsonb_build_object('essai-recruteur', 'edition', 'u-essai', 'edition'));
  ed := jsonb_build_object('id', 'as-essai-demande|' || e1, 'liste', 'as-essai-demande', 'joueur', e1, 'maj', t, 'interet', 'to_observe', 'note', 'garde', 'demande_a', jsonb_build_array('essai-recruteur', 'ESSAI invalide'), 'pris_par', jsonb_build_array('essai-admin'));
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', dm), jsonb_build_object('type', 'entree', 'data', ed)));
  select count(*) into n from public.recs where id = 'as-essai-demande|' || e1 and data->'pris_par' = '["essai-admin"]' and data->'demande_a' = '["essai-recruteur"]';
  if jsonb_array_length(x->'pris') <> 2 or n <> 1 then raise exception 'ECHEC 106 : la synchro n''ecrit pas la demande (destinataires, pris_par) ou garde un identifiant invalide'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'entree', 'data', jsonb_build_object('id', ed->>'id', 'liste', 'as-essai-demande', 'joueur', e1, 'maj', 1, 'prend', true))));
  select count(*) into n from public.recs where id = ed->>'id' and data->'pris_par' = '["essai-admin", "essai-recruteur"]' and data->>'note' = 'garde' and data->'demande_a' = '["essai-recruteur"]' and not data ? 'prend';
  if jsonb_array_length(x->'pris') <> 1 or n <> 1 then raise exception 'ECHEC 107 : « je prends » ne s''ajoute pas a pris_par (ou touche au reste de l''entree)'; end if;
  select r2.maj into m1 from public.recs r2 where r2.id = ed->>'id';
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'entree', 'data', jsonb_build_object('id', ed->>'id', 'liste', 'as-essai-demande', 'joueur', e1, 'maj', 2, 'prend', true))));
  select count(*) into n from public.recs where id = ed->>'id' and maj = m1 and data->'pris_par' = '["essai-admin", "essai-recruteur"]';
  if jsonb_array_length(x->'pris') <> 1 or n <> 1 then raise exception 'ECHEC 108 : « je prends » deux fois change l''entree'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'entree', 'data', ed || jsonb_build_object('maj', t + 50, 'note', 'neuf', 'pris_par', jsonb_build_array('essai-intrus'), 'demande_a', '[]'::jsonb))));
  select count(*) into n from public.recs where id = ed->>'id' and data->>'note' = 'neuf' and data->'pris_par' = '["essai-admin", "essai-recruteur"]' and data->'demande_a' = '["essai-recruteur"]';
  if jsonb_array_length(x->'pris') <> 1 or n <> 1 then raise exception 'ECHEC 109 : un appareil reecrit pris_par ou demande_a'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'entree', 'data', jsonb_build_object('id', 'as-essai-demande|autre', 'liste', 'as-essai-demande', 'joueur', 'autre', 'maj', t, 'prend', true))));
  select count(*) into n from public.recs where id = 'as-essai-demande|autre';
  if jsonb_array_length(x->'refus') <> 1 or n <> 0 then raise exception 'ECHEC 110 : « je prends » cree une demande qui n''existe pas'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', l, 'role', 'authenticated')::text, true);
  begin perform public.pousser(jsonb_build_array(jsonb_build_object('type', 'entree', 'data', jsonb_build_object('id', ed->>'id', 'liste', 'as-essai-demande', 'joueur', e1, 'maj', t + 60, 'prend', true))));
    raise exception 'ECHEC 111 : un lecteur se positionne sur une demande'; exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claims', json_build_object('sub', y, 'role', 'authenticated')::text, true);
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'entree', 'data', ed || jsonb_build_object('maj', t + 100, 'pris_par', jsonb_build_array('essai-admin', 'essai-autre')))));
  select count(*) into n from public.recs where id = ed->>'id' and data->'pris_par' = '["essai-admin", "essai-recruteur", "essai-autre"]';
  if jsonb_array_length(x->'pris') <> 1 or n <> 1 then raise exception 'ECHEC 112 : la synchro perd une prise faite sur un appareil (pas d''union)'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', l, 'role', 'authenticated')::text, true);
  select count(*) into n from public.recs where type in ('liste', 'entree');
  if n <> 2 then raise exception 'ECHEC 65 : un lecteur ne voit pas exactement les listes dont il est membre'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  select count(*) into n from public.recs where split_part(id, '|', 1) = 'as-essai-liste';
  if n <> 2 then raise exception 'ECHEC 66 : un membre en lecture ne voit pas la liste'; end if;
  x := public.pousser(jsonb_build_array(
    jsonb_build_object('type', 'liste', 'data', li || jsonb_build_object('maj', t + 2)),
    jsonb_build_object('type', 'entree', 'data', en || jsonb_build_object('maj', t + 2, 'note', 'moi')),
    jsonb_build_object('type', 'entree', 'data', jsonb_build_object('id', en->>'id', 'maj', t + 2, 'suppr', true))));
  if jsonb_array_length(x->'refus') <> 3 then raise exception 'ECHEC 67 : un membre en lecture ecrit'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', y, 'role', 'authenticated')::text, true);
  li := li || jsonb_build_object('maj', t + 3, 'membres', jsonb_build_object('essai-recruteur', 'edition', 'u-essai', 'edition'));
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', li)));
  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  x := public.pousser(jsonb_build_array(
    jsonb_build_object('type', 'entree', 'data', en || jsonb_build_object('maj', t + 4, 'note', 'moi')),
    jsonb_build_object('type', 'liste', 'data', li || jsonb_build_object('maj', t + 4, 'nom', 'Renommee', 'par', 'essai-recruteur', 'membres', jsonb_build_object('essai-recruteur', 'edition', 'essai-admin', 'edition'),
      'partage', jsonb_build_object('essai-lecteur', 'edition', 'u-essai', null)))));
  select count(*) into n from public.recs where id = 'as-essai-liste' and data->>'nom' = 'Renommee' and data->>'par' = 'u-essai' and data->'membres' = li->'membres';
  if jsonb_array_length(x->'pris') <> 2 or n <> 1 then raise exception 'ECHEC 68 : un editeur ne peut pas ecrire, ou change les membres'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', jsonb_build_object('id', 'as-essai-liste', 'maj', t + 5, 'suppr', true))));
  if jsonb_array_length(x->'refus') <> 1 then raise exception 'ECHEC 69 : un editeur efface la liste d''un autre'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', y, 'role', 'authenticated')::text, true);
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', li || jsonb_build_object('maj', t + 6, 'membres', jsonb_build_object('u-essai', 'edition')))));
  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  select count(*) into n from public.recs where split_part(id, '|', 1) = 'as-essai-liste';
  if n <> 0 then raise exception 'ECHEC 70 : une personne retiree voit encore la liste'; end if;

  -- Ancien format « items » : un appareil pas a jour envoie la liste entiere, le serveur en fait des entrees.
  li := jsonb_build_object('id', 'liste-essai-v', 'maj', t, 'nom', 'Ancienne', 'besoin', 'Ailier', 'echeance', 'Mercato', 'par', 'essai-recruteur',
    'items', jsonb_build_array(jsonb_build_object('joueur', 'm-un', 'note', 'a', 'statut', 'Contact pris'), jsonb_build_object('joueur', 'm-deux', 'note', '', 'statut', 'Identifié')));
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', li)));
  select count(*) into n from public.recs where split_part(id, '|', 1) = 'liste-essai-v' and (
    id = 'liste-essai-v' and data->'items' = '[]' and data->>'besoin' = 'Ailier · Mercato' and data->>'echeance' = ''
    or id = 'liste-essai-v|m-un' and data->>'interet' = 'in_contact' and data->>'note' = 'a' and data->>'ordre' = '0'
    or id = 'liste-essai-v|m-deux' and data->>'interet' = '' and data->>'statut' = 'Identifié' and data->>'ordre' = '1');
  if jsonb_array_length(x->'pris') <> 1 or n <> 3 then raise exception 'ECHEC 71 : l''ancien format n''est pas repris'; end if;
  -- Entre-temps, une note change et un joueur est retire ; l'ancien appareil renvoie tout avec un seul ajout.
  x := public.pousser(jsonb_build_array(
    jsonb_build_object('type', 'entree', 'data', (select data from public.recs where id = 'liste-essai-v|m-un') || jsonb_build_object('maj', t + 1, 'note', 'revue')),
    jsonb_build_object('type', 'entree', 'data', jsonb_build_object('id', 'liste-essai-v|m-deux', 'maj', t + 1, 'suppr', true))));
  li := li || jsonb_build_object('maj', t + 2, 'items', li->'items' || jsonb_build_array(jsonb_build_object('joueur', 'm-trois', 'note', 'c')));
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', li)));
  select count(*) into n from public.recs where split_part(id, '|', 1) = 'liste-essai-v' and (
    id = 'liste-essai-v|m-un' and data->>'note' = 'revue' or id = 'liste-essai-v|m-deux' and data->>'suppr' = 'true' or id = 'liste-essai-v|m-trois' and data->>'note' = 'c');
  if n <> 3 then raise exception 'ECHEC 72 : un ancien appareil ecrase une saisie plus recente ou fait revenir un joueur retire'; end if;
  -- La liste a change depuis : l'envoi est en retard, mais ce que l'appareil a ecrit n'est pas perdu.
  li := li || jsonb_build_object('maj', t + 3, 'items', jsonb_build_array(jsonb_build_object('joueur', 'm-un', 'note', 'du stade'), jsonb_build_object('joueur', 'm-quatre', 'note', 'd')));
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', jsonb_build_object('id', 'liste-essai-v', 'maj', t + 4, 'nom', 'Nouvelle'))));
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', li)));
  select count(*) into n from public.recs where split_part(id, '|', 1) = 'liste-essai-v' and (
    id = 'liste-essai-v' and data->>'nom' = 'Nouvelle' or id = 'liste-essai-v|m-un' and data->>'note' = 'du stade' or id = 'liste-essai-v|m-quatre');
  if jsonb_array_length(x->'refus') <> 1 or n <> 3 then raise exception 'ECHEC 73 : un envoi en retard perd les saisies de l''appareil'; end if;

  -- Effacement : les membres restent, pour le recevoir ; la liste ne revient pas.
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', jsonb_build_object('id', 'liste-essai-v', 'maj', t + 5, 'suppr', true))));
  select count(*) into n from public.recs where id = 'liste-essai-v' and data->>'suppr' = 'true';
  if jsonb_array_length(x->'pris') <> 1 or n <> 1 then raise exception 'ECHEC 74 : l''auteur n''efface pas sa liste, ou ne voit plus l''effacement'; end if;
  x := public.pousser(jsonb_build_array(
    jsonb_build_object('type', 'liste', 'data', li || jsonb_build_object('maj', t + 6)),
    jsonb_build_object('type', 'entree', 'data', jsonb_build_object('id', 'liste-essai-v|m-cinq', 'liste', 'liste-essai-v', 'joueur', 'm-cinq', 'maj', t + 6))));
  select count(*) into n from public.recs where id = 'liste-essai-v|m-cinq';
  if jsonb_array_length(x->'refus') <> 2 or n <> 0 then raise exception 'ECHEC 75 : une liste effacee revient ou se remplit'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', y, 'role', 'authenticated')::text, true);
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', jsonb_build_object('id', 'as-essai-liste', 'maj', t + 7, 'suppr', true))));
  select count(*) into n from public.recs where id = 'as-essai-liste' and data->>'suppr' = 'true' and data->'membres' = '{"u-essai": "edition"}' and data->>'par' = 'u-essai';
  if jsonb_array_length(x->'pris') <> 1 or n <> 1 then raise exception 'ECHEC 76 : la synchro n''efface pas une liste'; end if;

  -- Partage : le proprietaire et les administrateurs, jamais un simple editeur ; « lecteur » reste en lecture.
  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  li := jsonb_build_object('id', 'liste-essai-p', 'maj', t, 'nom', 'A partager', 'partage', jsonb_build_object('essai-lecteur', 'lecture'));
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', li)));
  select count(*) into n from public.recs where id = 'liste-essai-p' and not data ? 'partage' and data->'membres' = '{"essai-recruteur": "edition", "essai-lecteur": "lecture"}';
  if jsonb_array_length(x->'pris') <> 1 or n <> 1 then raise exception 'ECHEC 79 : le proprietaire ne partage pas sa liste'; end if;
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', li)));
  if jsonb_array_length(x->'pris') <> 1 then raise exception 'ECHEC 80 : un renvoi a l''identique d''un partage est refuse'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', l, 'role', 'authenticated')::text, true);
  select count(*) into n from public.recs where id = 'liste-essai-p'; if n <> 1 then raise exception 'ECHEC 81 : la personne ajoutee ne voit pas la liste'; end if;
  begin perform public.pousser('[]'); raise exception 'ECHEC 82 : un lecteur ecrit dans une liste partagee'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', li || jsonb_build_object('maj', t + 1, 'partage', '{"essai-lecteur": null}'::jsonb))));
  perform set_config('request.jwt.claims', json_build_object('sub', l, 'role', 'authenticated')::text, true);
  select count(*) into n from public.recs where id = 'liste-essai-p'; if n <> 0 then raise exception 'ECHEC 83 : un partage retire reste visible'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', li - 'partage' || jsonb_build_object('maj', t + 2, 'par', 'essai-admin', 'membres', jsonb_build_object('essai-lecteur', 'edition')))));
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', li || jsonb_build_object('maj', t + 3, 'partage',
    '{"inconnu": "edition", "essai-synchro": "edition", "essai-lecteur": "tout", "essai-recruteur": null}'::jsonb))));
  select count(*) into n from public.recs where id = 'liste-essai-p' and data->>'par' = 'essai-recruteur' and data->'membres' = '{"essai-recruteur": "edition"}';
  if n <> 1 then raise exception 'ECHEC 84 : une copie en retard ou un partage mal forme change les membres ou le proprietaire'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', li || jsonb_build_object('maj', t + 4, 'partage', '{"essai-lecteur": "lecture"}'::jsonb))));
  select count(*) into n from public.recs where id = 'liste-essai-p' and data->>'par' = 'essai-recruteur' and data->'membres' = '{"essai-recruteur": "edition", "essai-lecteur": "lecture"}';
  if n <> 1 then raise exception 'ECHEC 85 : un administrateur ne change pas le partage, ou devient proprietaire'; end if;

  -- Le proprietaire garde sa liste meme absent de « membres » ; archivage et desarchivage par la synchro.
  perform set_config('request.jwt.claims', json_build_object('sub', y, 'role', 'authenticated')::text, true);
  li := jsonb_build_object('id', 'as-essai-arch', 'maj', t, 'nom', 'Archive', 'par', 'essai-recruteur', 'membres', '{}'::jsonb);
  en := jsonb_build_object('id', 'as-essai-arch|' || e1, 'liste', 'as-essai-arch', 'joueur', e1, 'maj', t, 'note', '');
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', li), jsonb_build_object('type', 'entree', 'data', en)));
  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  select count(*) into n from public.recs where split_part(id, '|', 1) = 'as-essai-arch';
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'entree', 'data', en || jsonb_build_object('maj', t + 1, 'note', 'a moi'))));
  if n <> 2 or jsonb_array_length(x->'pris') <> 1 then raise exception 'ECHEC 86 : le proprietaire absent de « membres » perd sa liste'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', y, 'role', 'authenticated')::text, true);
  x := public.pousser(jsonb_build_array(jsonb_build_object('type', 'liste', 'data', jsonb_build_object('id', 'as-essai-arch', 'maj', t + 2, 'suppr', true))));
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.recs where id = 'as-essai-arch' and data->>'suppr' = 'true';
  x := public.pousser(jsonb_build_array(
    jsonb_build_object('type', 'liste', 'data', li || jsonb_build_object('maj', t + 3)),
    jsonb_build_object('type', 'entree', 'data', en || jsonb_build_object('maj', t + 3))));
  if n <> 1 or jsonb_array_length(x->'refus') <> 2 then raise exception 'ECHEC 87 : une liste archivee se rouvre ou se remplit depuis Kavout'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', y, 'role', 'authenticated')::text, true);
  x := public.pousser(jsonb_build_array(
    jsonb_build_object('type', 'liste', 'data', li || jsonb_build_object('maj', t + 4)),
    jsonb_build_object('type', 'entree', 'data', (select data from public.recs where id = en->>'id'))));
  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  select count(*) into n from public.recs where split_part(id, '|', 1) = 'as-essai-arch' and coalesce(data->>'suppr', '') <> 'true';
  if jsonb_array_length(x->'pris') <> 2 or n <> 2 then raise exception 'ECHEC 88 : le desarchivage ne rend pas la liste et ses entrees'; end if;

  -- Bouton « Synchroniser » : admin et recruteur demandent, seule la synchro lit et acquitte ; le reste est refuse.
  perform set_config('request.jwt.claims', json_build_object('sub', y, 'role', 'authenticated')::text, true);
  perform public.demande_synchro_faite(9223372036854775807);   -- repart de zero, meme si une vraie demande attendait
  if public.demande_synchro_en_attente() is not null then raise exception 'ECHEC 89 : une demande acquittee reste en attente'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  x := public.demander_synchro(); if (x->>'deja')::boolean then raise exception 'ECHEC 90 : une premiere demande est dite deja faite'; end if;
  x := public.demander_synchro(); if not (x->>'deja')::boolean then raise exception 'ECHEC 91 : une seconde demande n''est pas dite deja faite'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.demander_synchro();
  perform set_config('request.jwt.claims', json_build_object('sub', l, 'role', 'authenticated')::text, true);
  begin perform public.demander_synchro(); raise exception 'ECHEC 92 : un lecteur demande une synchro'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub', y, 'role', 'authenticated')::text, true);
  begin perform public.demander_synchro(); raise exception 'ECHEC 93 : la synchro se demande une synchro'; exception when insufficient_privilege then null; end;
  v1 := public.demande_synchro_en_attente(); if v1 is null then raise exception 'ECHEC 94 : la synchro ne voit pas la demande'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  begin perform public.demande_synchro_en_attente(); raise exception 'ECHEC 95 : un recruteur lit la demande'; exception when insufficient_privilege then null; end;
  begin perform public.demande_synchro_faite(v1); raise exception 'ECHEC 96 : un recruteur acquitte la demande'; exception when insufficient_privilege then null; end;
  begin perform 1 from prive.demande_synchro; raise exception 'ECHEC 97 : la table de demande est lisible'; exception when insufficient_privilege then null; end;
  perform public.demander_synchro();   -- clic arrive pendant l'envoi : l'acquittement de l'ancien numero ne doit pas l'avaler
  perform set_config('request.jwt.claims', json_build_object('sub', y, 'role', 'authenticated')::text, true);
  perform public.demande_synchro_faite(v1);
  if public.demande_synchro_en_attente() is distinct from v1 + 1 then raise exception 'ECHEC 98 : un clic arrive pendant l''envoi est perdu'; end if;
  perform public.demande_synchro_faite(v1 + 1);
  if public.demande_synchro_en_attente() is not null then raise exception 'ECHEC 99 : la demande acquittee reste en attente'; end if;
  perform public.demande_synchro_faite(9223372036854775807);   -- un numero trop grand ne depasse pas la demande : la suivante compte
  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  perform public.demander_synchro();
  perform set_config('request.jwt.claims', json_build_object('sub', y, 'role', 'authenticated')::text, true);
  if public.demande_synchro_en_attente() is null then raise exception 'ECHEC 100 : un acquittement trop grand avale la demande suivante'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  select count(*) into n from public.effectifs; if n <> 0 then raise exception 'ECHEC 40 : un compte coupe lit les effectifs'; end if;
  select count(*) into n from public.recs; if n <> 0 then raise exception 'ECHEC 7 : un compte coupe lit encore'; end if;
  begin perform public.pousser('[]'); raise exception 'ECHEC 8 : un compte coupe ecrit encore'; exception when insufficient_privilege then null; end;

  begin perform public.demander_synchro(); raise exception 'ECHEC 101 : un compte coupe demande une synchro'; exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
  begin perform public.demander_synchro(); raise exception 'ECHEC 102 : un inconnu connecte demande une synchro'; exception when insufficient_privilege then null; end;
  select count(*) into n from public.recs; if n <> 0 then raise exception 'ECHEC 9 : un inconnu connecte lit'; end if;
  select count(*) into n from public.membres; if n <> 0 then raise exception 'ECHEC 10 : un inconnu voit la liste des membres'; end if;
  select count(*) into n from public.effectifs; if n <> 0 then raise exception 'ECHEC 41 : un inconnu lit les effectifs'; end if;

  perform set_config('role', 'anon', true); perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin perform 1 from public.recs; raise exception 'ECHEC 11 : lecture sans compte'; exception when insufficient_privilege then null; end;
  begin perform public.pousser('[]'); raise exception 'ECHEC 12 : ecriture sans compte'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.effectifs; raise exception 'ECHEC 42 : effectifs lisibles sans compte'; exception when insufficient_privilege then null; end;
  if public.reveil() is null then raise exception 'ECHEC 13 : le reveil ne repond pas'; end if;
  begin perform public.demander_synchro(); raise exception 'ECHEC 103 : demande de synchro sans compte'; exception when insufficient_privilege then null; end;
  begin perform public.demande_synchro_en_attente(); raise exception 'ECHEC 104 : demande lisible sans compte'; exception when insufficient_privilege then null; end;
  begin perform public.demande_synchro_faite(1); raise exception 'ECHEC 105 : demande acquittee sans compte'; exception when insufficient_privilege then null; end;
  begin perform 1 from prive.eveil; raise exception 'ECHEC 14 : le coffre prive est lisible'; exception when insufficient_privilege then null; end;
  perform set_config('role', 'postgres', true);
end $$;
rollback;
select 'Protection verifiee : 112 controles reussis' as resultat;
