---
paths:
  - "serveur/**"
---

# Base, sécurité et fonction Edge

- **Production, sans sauvegarde automatique** (offre gratuite) : lectures libres ; toute écriture, migration ou « Run » d'un SQL qui modifie demande l'accord explicite de l'utilisateur, les 5 lignes (code · données · cache · doc · retour arrière) et un export avant : `supabase db dump --linked` (Docker démarré), fichier **hors du dépôt** (il contient des données personnelles).
- **Ordre d'une mise à jour** : `serveur/1-base.sql`, puis `serveur/3-verifier.sql`, **ensuite** la publication de l'application (dans l'autre sens, plus rien ne s'envoie tant que le serveur n'est pas à jour). Le hook `.claude/hooks/guard.py` demande confirmation avant toute écriture.
- **Essayer sur une base locale jetable** (Supabase local, Docker), jamais d'abord sur la production. Après application, la production doit répondre « Protection verifiee : 105 controles reussis ».

## Règles du SQL

- **Pas de compte actif, pas d'accès** : `prive.role_actif()` lit `membres` (`actif`) ; sans rôle, ni lecture ni écriture.
- **RLS partout** : toute table (`membres`, `recs`, `effectifs`, `prive.historique`, `prive.eveil`, `prive.demande_synchro`) a `enable row level security` et un `revoke all … from public, anon, authenticated`, **dans le même fichier** que sa création. Les droits donnés ensuite sont ciblés (`grant select …`, jamais `all`).
- **`anon` n'a aucun droit** : ni tables, ni schéma `prive`. Seule `public.reveil()` lui est ouverte, voulu : elle note l'heure, rien d'autre. Ne jamais lui rendre un droit, jamais de politique « tout autoriser ».
- **Fonctions** : `set search_path = ''`, noms qualifiés (`public.…`, `prive.…`), `revoke … from public` puis `grant execute` au seul rôle voulu. Une fonction appelée par l'API va dans `public` (l'API ne publie que ce schéma) et vérifie son rôle elle-même.
- **Rôles** (`membres.role`) : `admin` (tout, y compris les listes des autres), `recruteur` (lit le carnet, écrit ses avis, ses listes et celles partagées en `edition`), `lecteur` (lit, n'écrit jamais, ne voit que sa ligne de `membres`), `synchro` (le service d'app_scout : lit le carnet, écrit `effectifs`, les fiches `as-…`, les avis et les listes, gère les comptes `recruteur` et `lecteur` par la fonction Edge ; rien d'autre). Les listes ne se lisent que par leur propriétaire, leurs membres, les administrateurs et `synchro`. Un nouveau rôle = changer `membres_role_check`, `pousser`, `3-verifier.sql` **et** le contrat (voir `contrat-synchro.md`).
- **Une seule porte d'écriture** sur `recs` : `public.pousser(jsonb)` (≤ 300 éléments, un envoi à la fois grâce au verrou, `maj` bornée à l'heure du serveur + 5 minutes). Aucun `insert`/`update` direct pour `authenticated`. La version la plus récente gagne ; la version remplacée va dans `prive.historique` : ne jamais vider cette table.
- **Effacer = marquer** `suppr: true` (jamais de `delete` sur `recs`). Un effacement de liste garde `membres` et `par` pour que les appareils le reçoivent.
- **`seq`** (séquence `prive.suite`) donne l'ordre de lecture des appareils : ne jamais le réécrire à la main ni le faire redescendre.
- **`effectifs.maj`** est posé par le déclencheur `dater_effectif` ; un renvoi identique ne change pas `maj`. Un seul import à la fois (le curseur des appareils porte sur cette date).

## `1-base.sql` : relançable sans dégât

Chaque instruction doit pouvoir être rejouée : `create … if not exists`, `drop policy/trigger/constraint if exists` puis création, `create or replace function`, `alter table … add column if not exists`. Pas de `drop table`, pas de `truncate`, pas de `delete` sans condition. Une migration de données (comme le bloc `do $$` des listes d'avant les droits) ne fait rien au second passage. Finir par `notify pgrst, 'reload schema';`.

## `3-verifier.sql` : les 105 contrôles

- Il tourne dans une transaction annulée (`begin … rollback`) : rien ne reste. Chaque contrôle lève `ECHEC n : …` ; le dernier message annonce le total.
- **Toute nouvelle règle** (droit, rôle, fonction, politique) ajoute son contrôle **à la suite** (numéro suivant, pas de renumérotation) et met à jour le nombre dans le message final **et** dans `README.md` (étape 6 de « Comptes »). Les contrôles existants ne se suppriment ni ne s'assouplissent pour faire passer un changement.
- Un contrôle se rédige des deux côtés : ce qui doit passer **et** ce qui doit être refusé, pour chaque rôle concerné (`admin`, `recruteur`, `lecteur`, `synchro`, compte coupé, inconnu connecté, sans compte).
- `2-premier-compte.sql` : modèle avec deux textes à remplacer ; ne jamais y mettre un vrai nom ou une vraie adresse.

## Fonction Edge `serveur/kavout.ts`

- Relais BSD (secret `BSD_KEY` côté Supabase), pour `admin` et `recruteur` seulement. Gestion des comptes : `admin` fait tout (création, coupure, rôle, mot de passe) ; `synchro` crée, coupe, rend et change le rôle d'un `recruteur` ou d'un `lecteur`, **jamais** un `admin` (ni en cible, ni en rôle donné), jamais un mot de passe (`permisSynchro`, liste fermée). `lecteur` n'a ni relais ni comptes. Ne pas élargir ce périmètre sans passer par le contrat.
- **Redéployée à la main par l'utilisateur** (Supabase > Edge Functions > Via Editor), jamais par un agent : ni `supabase functions deploy`, ni `deploy_edge_function`. Le hook le refuse. Modifier le fichier est permis ; dire dans la PR que l'utilisateur doit redéployer.
- Le relais n'autorise que les chemins de `PERMIS` et les paramètres de `PARAMS` : une route de plus est une décision de sécurité (et pèse sur la limite BSD de 7 500 demandes par jour).
- La clé maître vient de l'environnement de la fonction (`SUPABASE_SECRET_KEYS`) : jamais dans un fichier.
