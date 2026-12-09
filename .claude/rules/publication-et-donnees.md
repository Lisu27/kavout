---
paths:
  - "sw.js"
  - ".github/**"
  - "robot/**"
  - "data/**"
  - "index.html"
  - "manifest.webmanifest"
  - "js/config.js"
---

# Publication, service worker, robot et données

## Ce que fait une fusion dans `main`

- Le workflow `.github/workflows/actualiser.yml` se lance à **chaque push sur `main`**, à la demande, toutes les 15 minutes de 10 h à 22 h UTC et le lundi à 3 h 20 UTC. **Fusionner une PR = publier l'application** : jamais sans l'accord de l'utilisateur. `.claude/settings.json` demande confirmation avant `gh pr merge` et `gh workflow run`.
- Le robot commit lui-même sur `main` (« Feuilles actualisées », auteur `robot-kavout`) : une branche se met à jour par `git pull --rebase origin main`. Ne jamais modifier `data/*.json` à la main ; le robot n'écrit que dans `data/`.
- **Ce qui est publié** : seulement `index.html styles.css sw.js manifest.webmanifest js assets fonts icons data` (étape « Préparer le site »). Un nouveau fichier ou dossier à la racine n'est **pas** publié tant que cette étape ne le copie pas.
- Le dépôt est **public** : `data/` et tout le reste sont lisibles par tous. Seules des sources publiques y entrent (Wikipédia, Wikidata, TheSportsDB ; API-Football seulement après relecture de ses conditions, voir `README.md`). Jamais de donnée BSD (licence : pas de redistribution), Transfermarkt, effectifs d'app_scout, avis ou photo de personne.
- Secrets du workflow (`API_FOOTBALL_KEY`, `TSDB_KEY`) : jamais écrits dans un fichier. `robot/reveil.py` ne lit que `js/config.js` et refuse toute clé autre que `sb_publishable_…`.

## Service worker `sw.js` : l'application est servie depuis l'appareil

- Le code (`BASE`) est installé dans le cache `kavout-appli-<empreinte>` et servi **depuis ce cache**, même hors ligne. À la mise en ligne, le workflow calcule l'empreinte de `index.html`, `styles.css`, `sw.js`, `manifest.webmanifest` et des dossiers `js assets fonts icons`, puis remplace `kavout-appli-dev` dans la copie publiée de `sw.js`. Donc : **garder la chaîne `kavout-appli-dev` exacte** dans `sw.js` (sinon le cache ne change plus et les appareils restent sur l'ancienne version).
- **Tout nouveau fichier de code ou de décor** (`js/…`, police, image) s'ajoute à `BASE` ; sinon il manque hors ligne. Les données (`data/`) ne sont pas dans `BASE`.
- **Ce que voit l'utilisateur** : la nouvelle version s'installe en arrière-plan (`skipWaiting`, `clients.claim`), mais une page déjà ouverte garde son code et aucun rechargement automatique n'existe : la nouvelle version s'affiche **au chargement suivant**, pas pendant que l'appli est ouverte. Prévenir qu'il faut la fermer et la rouvrir. Sur `localhost` le service worker n'est enregistré qu'avec `?sw` dans l'adresse.
- `data/` : réseau d'abord, mais 5 secondes au plus, sinon la dernière copie reçue (réponse marquée `x-kavout: garde`). Une réponse qui n'est pas du JSON (portail Wi-Fi) n'est jamais gardée.
- Images (joueurs, logos) : seulement depuis les hôtes listés dans `sw.js`, 1 500 au plus. Un nouvel hôte d'images s'ajoute à cette liste ; une nouvelle API appelée par `fetch` demande aussi `connect-src` dans la CSP de `index.html`.
- Données privées sur l'appareil : les caches `data/bsd/…` et `data/prive/…` (clés fictives du cache `kavout-donnees`) sont effacés à la déconnexion (`oublierFeuilles` dans `js/compte.js`) : ne rien mettre de privé ailleurs.

## Le robot (`robot/`)

- `actualiser.py` : calendriers et scores (TheSportsDB), feuilles (API-Football si la clé existe) ; écrit `data/<championnat>.json` et `data/index.json`. `joueurs.py` : `data/joueurs.json` (Wikipédia CC BY-SA, Wikidata CC0), le lundi. `reveil.py` : appelle `reveil()` pour que l'offre gratuite ne se mette pas en pause.
- Les étapes du robot ont `continue-on-error` : une panne n'arrête pas la mise en ligne, elle fait virer le passage au rouge en dernier. Garder cet ordre (site publié, puis signalement).
- Vérifier : `python3 robot/test_robot.py` (sans réseau). Un bug du robot : d'abord un cas qui échoue dans ce fichier, puis la correction.
- `data/index.json` porte la date `maj` : l'application ne revient jamais à une version plus ancienne.
- L'identifiant d'un match (`<championnat>-<domicile>-<extérieur>`, sans saison) est cité par les avis et par app_scout : `id_match` garde l'identifiant déjà connu ; ne jamais en changer le format.
