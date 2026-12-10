# Kavout, cellule recrutement d'En Avant Guingamp

Application web installable, **statique** (JavaScript sans bibliothèque ni compilation), servie par GitHub Pages depuis ce dépôt **PUBLIC** (`Lisu27/kavout`).
Serveur privé : Supabase `fckmjtorggitmywicmfh` (tables `membres`, `recs`, `effectifs`, schéma `prive`, fonction `pousser(jsonb)`).
Le carnet vit sur l'appareil (hors ligne) puis part au serveur. Kavout est le satellite d'**app_scout** (dépôt privé, service `modules/synchro`) : le contrat de synchronisation est partagé.

## Commandes

```bash
python3 -m http.server 8000          # voir l'appli sur http://localhost:8000 (le service worker n'y est actif qu'avec ?sw)
python3 robot/test_robot.py          # robot, sans réseau
python3 .claude/hooks/test_guard.py  # garde-fous de Claude (base, publication)
```

Base : `serveur/1-base.sql` (relançable), puis `serveur/3-verifier.sql` (doit répondre « Protection verifiee : 105 controles reussis »). Installation complète : `README.md`.
Pas de CI de tests : seule `.github/workflows/actualiser.yml` existe (robot + mise en ligne).

## Règles de travail

- **Dépôt public** : jamais de donnée Transfermarkt, de secret, de mot de passe, de clé (hors `sb_publishable_…` de `js/config.js`), ni de `.mcp.json`. Jamais de nom, e-mail ou photo tirés des bases dans le code, les tests, les docs ou les messages de commit.
- **Commits** avec l'adresse noreply GitHub de l'auteur ; **aucune ligne d'attribution** dans les commits ni les PR.
- **Base = PRODUCTION, sans sauvegarde automatique** : lectures libres ; **aucune écriture ni migration** sans l'accord explicite de l'utilisateur, avec 5 lignes avant (code · données · cache · doc · retour arrière) **et** un export avant (`supabase db dump --linked`, Docker démarré, fichier hors du dépôt). Essayer d'abord sur une base locale jetable.
- **Fusionner dans `main` PUBLIE l'application** : jamais sans l'accord de l'utilisateur. Une PR, jamais de push sur `main`.
- **`serveur/kavout.ts`** (fonction Edge) est redéployée à la main par l'utilisateur, jamais par un agent.
- **Contrat avec app_scout** (identifiants, champs, rôles, fonctions SQL) : toute modification de format se décide avec l'utilisateur, jamais seul, et se livre des deux côtés (`.claude/rules/contrat-synchro.md`). Le reste de Kavout se travaille librement, en parallèle d'app_scout.
- **Pas de déploiement ni d'action sur le VPS** depuis ce dépôt.
- **Bug** : d'abord un test qui échoue, puis la correction.
- **Compte rendu** en français simple : constat → action → preuve → effet.
- Une règle ou une affirmation dans la doc se vérifie dans le code avant d'être écrite ; en cas de doute, la marquer « à confirmer ».
- Ne pas modifier `data/*.json` à la main : le robot les écrit et pousse sur `main` toutes les 15 minutes.

## Travailler à deux

Deux personnes, chacune avec son Claude, sur Kavout et app_scout (l'autre dépôt). Pour ne pas s'écraser :

1. **Avant de coder** : `git fetch`, partir d'`origin/main` (le robot y pousse toutes les 15 minutes), regarder les PR ouvertes (`gh pr list`). Si l'une touche les mêmes fichiers, le dire avant de commencer.
2. **Une tâche = une branche = une petite PR**, fusionnée vite. Jamais de `push --force` ; ne pas toucher à la branche ou à la PR de l'autre sans son accord.
3. **Avant de fusionner** : intégrer `origin/main` dans sa branche et revérifier. En cas de conflit, garder les deux apports ; dans le doute, demander.
4. **La base de production est la même pour les deux** : avant d'écrire, rappeler à l'utilisateur de prévenir l'autre. **N'appliquer `serveur/1-base.sql` que depuis une branche qui contient `origin/main`** : il est rejoué en entier, une version en retard remet les anciennes fonctions et les anciens droits.
5. **`serveur/3-verifier.sql`** : si les deux ajoutent des contrôles, renuméroter à la fusion et mettre le total à jour.
6. **Fonction Edge** : redéployée à la main, depuis `main` à jour seulement.
7. **Partagé avec app_scout** : lire `.claude/rules/contrat-synchro.md` avant d'y toucher. Le reste se travaille librement.

## Invariants

| Domaine | Règle |
|---|---|
| Accès | La clé publique `anon` n'a aucun droit sur les tables ; elle n'appelle que `reveil()`. Sans ligne `membres` active : rien ne se lit, rien ne s'écrit |
| Rôles | `membres.role` ∈ `admin`, `recruteur`, `lecteur`, `synchro` (contrainte `membres_role_check`) |
| Tables | Une table et sa RLS (`enable row level security` + `revoke … from public, anon, authenticated` + règles) dans le **même** fichier SQL |
| Fonctions | `set search_path = ''`, `revoke … from public`, puis `grant` ciblé ; schéma `prive` fermé à `anon` |
| Écriture du carnet | Seule porte : `public.pousser(jsonb)` (300 éléments au plus) ; la plus récente `maj` gagne, l'ancienne va dans `prive.historique` |
| Effacement | Jamais de suppression réelle d'un enregistrement : `{id, suppr: true}` (liste archivée comprise) |
| `1-base.sql` | Relançable sans rien effacer (`if not exists`, `drop … if exists`, `create or replace`) |
| `3-verifier.sql` | 105 contrôles `ECHEC n`, tous verts ; toute nouvelle règle y ajoute le sien et met à jour le nombre (fichier + `README.md`) |
| Identifiants | `as-<uuid>` : né dans app_scout ; `liste-…` : liste née dans Kavout ; entrée de liste : `<liste>\|<joueur>` ; avis : `<match>\|<joueur>\|<par>` ou `<joueur>\|<par>` |
| Propriétaire (`par`) | Posé par le serveur ; changé par la seule synchro (listes) ; jamais changé sur un avis existant |
| Argent | Budget, prix visés et salaires ne partent jamais vers Kavout |
| Clés | `js/config.js` : URL + clé `sb_publishable_…` seulement ; `robot/reveil.py` refuse toute autre clé. Clé BSD : secret de la fonction Edge, jamais dans un fichier |
| Cache | `sw.js` garde `kavout-appli-dev` tel quel (remplacé à la mise en ligne) ; tout nouveau fichier de `js/` s'ajoute à `BASE` ; le workflow ne publie que `index.html styles.css sw.js manifest.webmanifest js assets fonts icons data` |
| Appareil | Données privées : clés `kavout.…` du `localStorage`, caches sous `data/prive/` ou `data/bsd/` : effacées à la déconnexion |
| Interface | Pas de script ni gestionnaire en ligne (CSP `default-src 'self'`) ; tout texte venu des données passe par `e()` ; écritures du carnet par `S.poser` / `S.retirer` |

## Règles par domaine

`.claude/rules/` est chargé selon les fichiers touchés :

- `base-et-securite.md` : RLS, rôles, fonctions, `1-base.sql`, `3-verifier.sql`, fonction Edge.
- `contrat-synchro.md` : le contrat avec app_scout (identifiants, entrées, `par`, effectifs, bouton Synchroniser).
- `publication-et-donnees.md` : mise en ligne, service worker, robot, dossiers `data/`.
- `interface.md` : `js/*`, `styles.css`, conventions et pièges.

Garde-fous : `.claude/settings.json` + `.claude/hooks/guard.py` (confirmation avant écriture en base, fusion, mise en ligne ; refus du déploiement de la fonction Edge). C'est une aide, pas une barrière : la vraie protection reste les droits Supabase et ces règles.
