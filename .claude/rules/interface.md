---
paths:
  - "js/**"
  - "styles.css"
  - "index.html"
---

# Interface (`js/`, `styles.css`)

Application sans bibliothèque ni compilation : des modules ES chargés par `index.html` (`js/triskell.js` en script simple, puis `js/app.js` en module). Pas de test automatique pour `js/` : après un changement, ouvrir l'appli (`python3 -m http.server 8000`) et vérifier à l'écran, en largeur d'ordinateur **et** de téléphone, hors ligne aussi.

## Les fichiers

| Fichier | Rôle |
|---|---|
| `js/app.js` | Pages, rendu et actions. `rendre()` choisit la page dans la table `P` (accueil, matchs, match, joueurs, joueur, listes, liste, reglages) selon `location.hash` ; `coquille()` pose le menu et la barre latérale ; les clics passent par la table `A` (attribut `data-a`), les champs par la table `C` (`data-c`) ; panneau latéral `#panneau` |
| `js/store.js` | Le carnet de l'appareil (`localStorage`, clé `kavout.v1`) : `poser`, `retirer`, `lire`, `tous`, `brut`, `imposer`, `dater`, `fusionner`, `regrouper`, droits `peutEcrire` et `peutPartager` |
| `js/compte.js` | Connexion Supabase sans bibliothèque, `synchroniser()` (envoi par `pousser`, lecture par `seq`), listes visibles, gestion des comptes, `demanderSynchro()` |
| `js/effectifs.js` | Effectifs d'app_scout : cache de l'appareil, lecture incrémentale, alias, `reunir()` |
| `js/donnees.js`, `js/source.js`, `js/lecteur.js` | Calendriers de `data/`, relais BSD, lecture d'une feuille photographiée |
| `js/commun.js` | Référentiels (notes, statuts, critères, postes), `e()` (échappement), formats de date, photos |
| `js/config.js` | URL et clé **publiques** du serveur ; rien d'autre |

## Conventions

- **Le carnet ne s'écrit que par `S.poser` / `S.retirer`** : ils posent `maj` (au moins l'ancien + 1), l'auteur, et déclenchent l'envoi. Jamais d'écriture directe dans la clé `kavout.v1` ni dans l'objet du carnet. Tout enregistrement porte son `id`, `maj`, `par`, `parNom`. Les formats d'identifiants sont dans `contrat-synchro.md`.
- **Hors ligne d'abord** : toute nouvelle fonction écrit sur l'appareil, puis laisse partir l'envoi quand le réseau revient. Elle ne doit jamais attendre le réseau pour enregistrer.
- **HTML en chaînes** : tout texte venu des données ou d'une personne passe par `e()` ; une adresse d'image ou de lien par `urlSure()` (https seulement). La CSP (`default-src 'self'`) interdit les scripts et gestionnaires en ligne : utiliser `data-a` / `data-c`, jamais `onclick`.
- **Droits à l'écran** : `peutEcrire`, `peutPartager`, `K.admin()` masquent ce que le serveur refuserait ; le serveur tranche toujours. Le masquage n'est pas une protection.
- **Ne pas redessiner pendant une saisie** : passer par `rendreDoux()` (il attend la fin de la saisie).
- **Données privées sur l'appareil** : clés `localStorage` en `kavout.…` et caches sous `data/prive/` ou `data/bsd/`, pour que la déconnexion les efface (`effacerAppareil`, `oublierFeuilles`). Ne rien garder d'une personne ailleurs.
- **Nouveau fichier `js/`** : l'ajouter à `BASE` dans `sw.js`. **Nouvelle adresse externe** : la CSP de `index.html` et, pour des images gardées, la liste de `sw.js`.
- Textes en **français simple**, tutoiement comme le reste de l'appli. Pas de bibliothèque ajoutée sans accord.

## Barre latérale et téléphone

- La barre latérale `.rail` (marque, menu, `.rail-bas`) est une colonne au-dessus de 860 px. **À 860 px et moins**, `.rail-bas` est masquée (`display:none`) et le menu devient une barre fixe en bas de l'écran.
- Conséquence : le nom de l'utilisateur, l'état (« À jour avec la cellule », feuilles actualisées) et le bouton **Synchroniser** (`#demandeSynchro`, `K.peutDemanderSynchro()`) sont **masqués sur téléphone**. Toute information ou action essentielle doit aussi se trouver dans une page, pas seulement dans `.rail-bas`.
- Garder la place du menu du bas (`padding-bottom` de `#app`, zone `safe-area`) dans les changements de `styles.css`.
- `styles.css` est une seule feuille compacte : réutiliser ses variables (`--rouge`, `--noir`, `--a1`…) avant d'ajouter une couleur.
