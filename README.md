# Kavout, cellule recrutement d'En Avant Guingamp

« Kavout » veut dire « trouver » en breton. L'appli marche dans Safari, Chrome, Edge, Firefox et Samsung Internet, et s'installe comme une application.

## Mettre en ligne sur GitHub (une seule fois)

1. Sur github.com, crée un dépôt **public** nommé par exemple `kavout`, sans fichier de départ.
   (GitHub Pages gratuit demande un dépôt public. Aucun avis de recruteur n'y est jamais envoyé.)
2. Installe **GitHub Desktop** : File > Add local repository > ce dossier > « create a repository », puis **Publish repository** (décoche « Keep this code private »).
   Ne glisse pas les fichiers dans le site : le dossier caché `.github` serait oublié, et c'est lui qui contient le robot.
3. Dans le dépôt : Settings > Pages > Source : **GitHub Actions**.
4. Settings > Actions > General > Workflow permissions : **Read and write permissions**.
5. Onglet Actions > « Actualiser les feuilles et mettre en ligne » > **Run workflow** (coche « Relire tout le calendrier » la première fois).
   L'adresse s'affiche à la fin : `https://ton-compte.github.io/kavout/`.

## Comptes : réserver Kavout à la cellule (une seule fois, environ 20 minutes)

Une personne = un compte créé à l'avance. Sans compte actif : pas d'appli, pas d'avis, pas de feuilles automatiques.
La clé BSD est unique pour la cellule et reste dans le coffre du serveur : personne ne la voit, pas même les recruteurs.

1. Sur **supabase.com**, crée un compte puis un projet (région en Europe, par exemple Paris ou Francfort). Garde le mot de passe de base proposé.
2. **SQL Editor** : colle tout `serveur/1-base.sql`, Run.
3. **Authentication > Sign In / Providers** : décoche « Allow new users to sign up », laisse seulement Email.
4. **Authentication > Users > Add user** : ton adresse et ton mot de passe, coche « Auto Confirm User ».
5. **SQL Editor** : colle `serveur/2-premier-compte.sql`, remplace les deux textes en majuscules, Run. Une ligne doit s'afficher.
6. **SQL Editor** : colle `serveur/3-verifier.sql`, Run. Il doit répondre « Protection verifiee : 112 controles reussis ». Sinon, n'utilise pas les comptes et montre le message.
7. **Edge Functions > Deploy a new function > Via Editor** : nom `kavout`, remplace le code par tout `serveur/kavout.ts`, Deploy.
8. **Edge Functions > Secrets** : nom `BSD_KEY`, valeur : ta clé BSD. C'est le seul endroit où elle est écrite.
9. **Settings > API Keys** : recopie l'adresse du projet et la « Publishable key » dans `js/config.js` (ces deux-là sont publiques par nature). Jamais la clé `sb_secret_…`.
10. Envoie sur GitHub, ouvre Kavout, connecte-toi, puis Réglages > **Comptes de la cellule > Créer un compte** pour chaque personne.
    Transmets le mot de passe de départ : il est changé à la première connexion.

Réglages > Comptes de la cellule permet de couper un accès (l'appareil est effacé à sa prochaine connexion), de donner un nouveau mot de passe ou de nommer un second administrateur.

**Mot de passe oublié** : le lien « Mot de passe oublié ? » de l'écran de connexion envoie un courrier avec un lien à usage unique (il ouvre Kavout sur « Nouveau mot de passe »). Pour qu'il marche, dans Supabase :
- **Authentication > URL Configuration** : **Site URL** = l'adresse du site (`https://ton-compte.github.io/kavout/`) et la même dans **Redirect URLs**. Sans cela, le lien renvoie vers une mauvaise adresse.
- **Courriers** : l'envoi par défaut de Supabase est très limité et réservé aux adresses de l'équipe du projet. Pour toute la cellule, configurer un envoi propre (**Authentication > SMTP Settings**).
- Le courrier part de Supabase : vérifier le texte du modèle « Reset Password » (**Authentication > Email Templates**), il doit contenir `{{ .ConfirmationURL }}`.
Un recruteur ne peut ni modifier ni effacer l'avis d'un autre ; la base garde les versions remplacées (table `prive.historique`).

Compte « lecteur », pour qu'une autre application du club lise le carnet sans jamais pouvoir y écrire (il ne sert pas à ouvrir Kavout) :
**Authentication > Users > Add user** avec « Auto Confirm User », puis dans **SQL Editor**, en remplaçant l'adresse :
`insert into public.membres (uid, id, nom, role) select id, 'lecture-externe', 'Lecture externe', 'lecteur' from auth.users where email = 'ADRESSE_DU_COMPTE';`

Compte « synchro », pour la liaison avec app_scout (il ne sert pas à ouvrir Kavout) : même marche, avec son propre mot de passe long, puis
`insert into public.membres (uid, id, nom, role) select id, 'synchro', 'Synchronisation app_scout', 'synchro' from auth.users where email = 'ADRESSE_DU_COMPTE';`
Il lit le carnet et les membres, écrit la table privée `effectifs`, les fiches joueurs `as-…` (sans les effacer), les avis (création, correction, effacement, sans jamais changer leur auteur) et les listes avec leurs entrées. Il gère aussi les comptes des recruteurs et des lecteurs (voir ci-dessous). Rien d'autre : ni matchs, ni relais BSD.

Comptes gérés depuis app_scout (page **Comptes**, case « Accès terrain ») : app_scout crée, coupe et rend les comptes des recruteurs et des lecteurs, et fixe leur rôle ; jamais un administrateur, jamais un mot de passe.
Un compte créé ainsi n'a pas encore de mot de passe : donne-lui le premier avec Réglages > Comptes de la cellule > « Nouveau mot de passe ».
Pour couper une personne gérée là-bas, décoche-la dans app_scout : sinon la synchronisation rouvre son accès.

À savoir : l'offre gratuite de Supabase se met en pause si la base reçoit trop peu de demandes pendant 7 jours. Le robot GitHub la réveille tout seul
plusieurs fois par jour (`robot/reveil.py`), même pendant la trêve. Si une pause arrivait quand même : mail environ une semaine avant, données gardées,
« Resume project » dans les 12 mois ; pendant ce temps l'appli continue avec la copie de chaque appareil. Aucune pause possible avec l'offre payante.
L'offre gratuite n'a pas de sauvegarde :
Réglages > « Garder une copie » une fois par mois. Le code de l'appli et les calendriers restent publics sur GitHub ; les avis, les comptes et la clé, non.
Sur l'appareil, les notes ne sont pas chiffrées par Kavout : mets un code de verrouillage. Les avis concernent des personnes : préviens le club (données personnelles).

Sans `js/config.js` rempli, l'appli marche sans compte, accès non protégé, notes sur chaque appareil.

## Recevoir les feuilles automatiquement

Les feuilles viennent de Bzzoiro Sports Data (BSD) : numéros, dispositif, remplaçants, buts, cartons, changements, meilleurs joueurs.
Avec les comptes : une seule clé, sur le serveur (étape 8). Sans compte : Réglages > Feuilles de match automatiques, coller sa clé sur son appareil.
Ne mets jamais la clé dans un fichier du dépôt : il est public.
Limite gratuite : 7 500 demandes par jour. Championnats couverts : Ligue 1, 2 et 3, Belgique D1 et D2, Pays-Bas D1 et D2, Portugal D1, D2 et Liga 3, Suisse D1.
Licence BSD v4.0 (sports.bzzoiro.com/docs/api-license) : affichage et conservation permis dans un outil interne ; revente et redistribution des données interdites ;
photos et logos seulement pour identifier les joueurs dans l'outil. BSD n'est pas une source officielle des ligues.

National 1 : pas de composition publiée. Effectifs indicatifs tirés de la base de joueurs (ci-dessous), dispositif et onze choisis au stade.

## Base de joueurs

« Nouvelle fiche joueur » : on choisit le championnat (avec son logo), puis le club, puis le joueur, ou on tape un nom. La fiche se remplit toute seule.

Avec les comptes, les effectifs viennent d'app_scout (table privée `effectifs` du serveur). Chaque appareil en garde une copie pour le hors ligne, effacée à la
déconnexion. Ces données ne vont jamais sur GitHub. Un joueur du référentiel a un identifiant `as-…` ; ses anciennes fiches (`bsd-…`, `m-…`) le rejoignent
toutes seules à la synchronisation (celles d'un autre recruteur : quand un administrateur ouvre Kavout).

Pour les clubs pas encore repris, et sans compte : `data/joueurs.json`, que le robot refait chaque lundi matin (`python3 robot/joueurs.py` à la main).
Moins de 11 joueurs repris pour un club : ils s'ajoutent à cette liste au lieu de la remplacer.
- Effectifs : Wikipédia en anglais et en français (CC BY-SA 4.0), seulement s'ils sont de la saison en cours. Numéro, poste, nationalité.
- Année de naissance, taille, pied et photo : Wikidata et Wikimedia Commons, quand le joueur a sa page. Logos des championnats : TheSportsDB.
- Limite : pour une partie du National 1, aucun effectif public à jour n'existe en source libre. Ces clubs sont listés,
  avec « Créer une fiche dans ce club ». Les joueurs notés en match ou lus sur une feuille entrent dans la base de la cellule.
Ce sont des effectifs indicatifs : vérifier les transferts récents.

## Notes et statuts

Deux notes de A+ à D-, facultatives : **niveau** actuel et **potentiel**. Étiquettes : à suivre, bien, blessures, polyvalent, prioritaire, en plus des 27 critères.
Chaque joueur a un statut d'**observation** et un statut d'**intérêt** (remplaçable dans une liste), vides par défaut. Les anciens avis et qualités restent affichés, sans être convertis.

API-Football reste possible en secours : secret `API_FOOTBALL_KEY` dans Settings > Secrets and variables > Actions. Ses feuilles seraient alors écrites dans le dépôt : relire ses conditions avant.

## Listes

Chaque liste a un propriétaire, qui choisit avec qui la partager, en **lecture** ou en **édition** (bouton « Partager » sur la liste, ou dans app_scout).
Les administrateurs voient, modifient et partagent toutes les listes ; les autres comptes ne voient que les leurs et celles partagées avec eux.
Une liste créée dans Kavout n'a que son auteur. À chaque synchronisation, l'appareil efface les listes qu'il ne voit plus.
Les listes créées avant ces droits restent ouvertes à ceux qui les voyaient.

Bouton **Synchroniser** (barre latérale, administrateurs et recruteurs) : demande au service d'app_scout d'envoyer tout de suite au lieu
d'attendre le passage de l'heure. Il pose une demande (`public.demander_synchro()`) que le service lit toutes les 10 secondes et acquitte ;
il faut que `serveur/1-base.sql` soit à jour, sinon le bouton répond « Pas encore disponible ».

Mise à jour d'une base existante : **d'abord** `serveur/1-base.sql` puis `serveur/3-verifier.sql`, **ensuite** la publication de l'application
(dans l'autre sens, plus rien ne s'envoie tant que le serveur n'est pas à jour).

## Sans clé : lire une feuille au stade

Page d'un match > **Lire une feuille (photo ou texte)**. L'appareil reconnaît le texte de la photo (Texte en direct sur Apple, Lens sur Android,
« Copier le texte » sur Windows), le recruteur le colle, vérifie l'aperçu et valide. Une photo par équipe donne le meilleur résultat.
Dès qu'une équipe a été saisie une fois, son effectif est proposé aux matchs suivants, même hors ligne.

Site de la FFF : ses conditions (fff.fr/457-cgu.html) interdisent de reproduire son contenu pour un usage professionnel, même en interne, sans son accord.
Demande d'autorisation : support-digital@fff.fr. Sans accord écrit, ne colle pas le contenu de ce site.

## Installer sur les appareils

- **iPhone, iPad** : Safari > Partager > Sur l'écran d'accueil, puis ouvrir Kavout depuis l'icône (sinon Safari peut effacer les notes après 7 jours sans visite).
- **Android** : Chrome > Installer l'application.
- **Windows, Mac** : Edge ou Chrome > icône d'installation dans la barre d'adresse ; Safari sur Mac > Fichier > Ajouter au Dock.

## Où sont les données

- `data/` : calendriers et scores, écrits par le robot (toutes les 15 min entre 10 h et 23 h UTC, quand il y a des matchs ; GitHub peut prendre du retard).
- Avis, fiches, listes, photos ajoutées et corrections : sur l'appareil, et sur le serveur privé si les comptes sont en place. Jamais sur GitHub.
  Sans comptes : partage par Réglages > Exporter / Importer ; exporte régulièrement, effacer les données du navigateur efface le carnet.
- Une correction de recruteur passe toujours devant le robot ; on peut revenir à la version officielle à tout moment.

## Vérifier le robot

`python3 robot/test_robot.py` (sans réseau).
