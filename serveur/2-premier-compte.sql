-- KAVOUT : ton compte administrateur. À lancer une seule fois, après l'avoir créé dans Authentication > Users > Add user.
-- Remplace les deux textes en majuscules, puis Run.
insert into public.membres (uid, id, nom, email, role)
select u.id, trim(both '-' from regexp_replace(lower('PRENOM NOM SANS ACCENT'), '[^a-z0-9]+', '-', 'g')), 'PRENOM NOM SANS ACCENT', u.email, 'admin'
from auth.users u where lower(u.email) = lower('TON-ADRESSE@EXEMPLE.FR')
on conflict (uid) do update set role = 'admin', actif = true
returning nom, role, actif;   -- une ligne doit s'afficher ; aucune ligne = adresse mal tapée
