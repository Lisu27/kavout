---
paths:
  - "serveur/**"
  - "js/compte.js"
  - "js/effectifs.js"
  - "js/store.js"
---

# Contrat de synchronisation avec app_scout

app_scout (dépôt privé, service `modules/synchro`) est la **référence** ; Kavout est l'app de terrain. Le service se connecte à Kavout avec un compte de rôle `synchro` et n'utilise que `pousser()`, `effectifs`, la lecture de `membres`, les fonctions du bouton et la fonction Edge pour les comptes (ci-dessous).
**Le format est partagé** : identifiants, champs des enregistrements, rôles et fonctions SQL ne se changent pas seul. Toute modification se décide avec l'utilisateur (l'autre côté en dépend), demande une PR dans chaque dépôt (côté app_scout : règle `contrat-synchro.md` et `docs/KAVOUT.md`), et se livre dans l'ordre : base d'abord, puis service, puis application (voir `base-et-securite.md`). Dire dans la PR ce qui change pour app_scout.

## Identifiants

| Objet | Forme dans Kavout |
|---|---|
| Joueur du référentiel (né dans app_scout) | `as-<uuid>` (contrainte sur `effectifs.id`) ; ses anciens `bsd-<n>` et `m-<nom>-<club>` sont ses `alias` |
| Liste née dans app_scout | `as-…` : Kavout ne peut pas en créer (`pousser` refuse `as-` à un non-`synchro`) |
| Liste née dans Kavout | `liste-<base36>` (`nouvelId('liste')`, `js/store.js`) |
| Entrée de liste | `<liste>\|<joueur>`, avec `liste` et `joueur` dans les données ; le `\|` ne se trouve jamais dans l'un des deux |
| Avis | `obs` : `<match>\|<joueur>\|<par>` ; `eval` : `<joueur>\|<par>` (l'id porte l'auteur) |
| Compte | `membres.id` = `data.par` (minuscules, chiffres, `-`, 60 au plus) |
| Championnat | `l1 l2 l3 n1a n1b n1c be1 be2 nl1 nl2 pt1 pt2 pt3 ch1 ch2` (les fichiers de `data/`) |

## Ce qui ne bouge pas

- **`par`** : le propriétaire d'une liste est posé par le serveur à la création (l'auteur) ; seule la synchro peut le changer. L'auteur d'un avis existant ne change jamais, même par la synchro (`3-verifier.sql`, contrôles 46, 47, 50).
- **Effacement = `{id, suppr: true}`** : une liste archivée dans app_scout arrive ainsi. Depuis Kavout, une liste effacée ne se rouvre pas et ne se remplit pas ; seule la synchro peut la rendre avec ses entrées (contrôles 87 et 88).
- **Partage** : l'appareil n'envoie jamais `membres` entier mais `partage` (`{id: 'lecture' | 'edition' | null}`) ; seuls le propriétaire et les administrateurs le changent. La synchro envoie `membres` complet.
- **Argent** : budgets, prix visés et salaires ne partent jamais vers Kavout. Aucun champ de ce genre dans le code ni le SQL : n'en créer aucun.
- **Vocabulaire commun** (`js/commun.js`) : notes `NOTES` de `A+` à `D-` (champs `niveau` et `potentiel`) ; statut d'observation `none identified to_observe seen to_review complete` ; statut d'intérêt `none validated in_contact confirmed rejected` ; 27 critères (`tags` : 1 fort, -1 faible) et 5 `ETIQUETTES`. Les clés restent : on ajoute, on ne renomme pas. Les anciens `avis`, `qualite` et statuts de liste restent lus (`ancienAvis`, `ancienStatut`).
- **Format d'une liste** : `liste.items` reste présent et vide (des appareils pas à jour planteraient sans lui) ; l'échéance est en `AAAA-MM-JJ` (`prive.liste_propre`).

## Ce que `synchro` peut écrire (et rien d'autre)

`effectifs` ; par `pousser()` : les fiches `joueur` en `as-…` (jamais effacées), les `obs` et `eval` (création, correction, effacement), les `liste` et `entree`. Jamais `match`, `feuille`, `suivi`, ni le relais BSD. Un élargissement passe par `3-verifier.sql` et par le contrat.

## Comptes (fonction Edge, `POST`)

app_scout appelle `serveur/kavout.ts` avec la session `synchro` ; il n'écrit jamais `membres` directement.

| Demande | Réponse |
|---|---|
| `{action: 'creer', id, nom, email, role}` | `{ok: true, uid}`. `id` = `profiles.kavout_id` d'app_scout. Compte **sans mot de passe**, `doit_changer` |
| `{action: 'actif', uid, valeur: 'oui' \| 'non'}` | coupe ou rend l'accès |
| `{action: 'role', uid, role}` | change le rôle |

`role` et le rôle de la cible : `recruteur` ou `lecteur` seulement. Tout le reste répond 403, le relais 401. Les erreurs sont dans `{erreur}`, app_scout les affiche à l'administrateur.

## Demande de rapport (champs d'une entrée de liste)

- Une entrée de la liste « Rapports demandés » peut porter `demande_a` (identifiants `membres.id` des destinataires ; vide = ouverte) et `pris_par` (ceux qui s'en occupent). `demande_a` vient de `synchro` seule ; un appareil ne l'écrit jamais.
- `pris_par` **ne fait que grandir** : un appareil envoie `prend: true` (jamais la liste), et `pousser` ajoute l'identifiant de l'appelant à celle du serveur, sans doublon (`prive.union_ids`) et sans toucher au reste de l'entrée. `synchro` envoie la liste entière, que le serveur réunit à la sienne : une prise faite sur un appareil ne se perd pas. Pas de retrait.
- Seuls `admin` et `recruteur` avec le droit `edition` sur la liste se positionnent, et sur une demande qui existe (contrôles 106 à 112).

## Effectifs (`public.effectifs`)

- Écrits par `synchro` seul, lus par tout membre actif. Données **privées** : jamais dans le dépôt, jamais dans `data/` ; l'appareil les garde dans le cache `kavout-donnees` (clé `data/prive/effectifs.json`) et les efface à la déconnexion.
- `ids` : identifiants du même joueur chez les fournisseurs, **objet de textes** (`{"transfermarkt": "…", "statsbomb": "…"}`, contrainte `effectifs_ids_check`). L'application ne les affiche pas ; ne jamais en tirer d'identifiant, de lien ni de donnée Transfermarkt dans le code, les tests ou la doc.
- Un joueur parti passe `retire = true`, il n'est pas effacé. `maj` est posé par la base ; les appareils lisent par `(maj, id)` (`js/effectifs.js`). `alias` sert à regrouper les anciennes fiches (`regrouper()`, `E.reunir`).

## Bouton « Synchroniser »

1. Un administrateur ou un recruteur clique : `public.demander_synchro()` (via `K.demanderSynchro()`) fait monter `prive.demande_synchro.demandee` et répond `{deja}`. Les autres rôles sont refusés.
2. Le service d'app_scout lit toutes les 10 secondes `public.demande_synchro_en_attente()` (réservée à `synchro` ; `null` s'il n'y a rien), envoie, puis acquitte **ce numéro** avec `public.demande_synchro_faite(n)` : un clic arrivé pendant l'envoi reste en attente.
3. La table n'a aucun droit direct. Changer ces trois fonctions change le contrat (contrôles 89 à 105).
4. Si la fonction manque (serveur pas à jour), l'application répond « Pas encore disponible » : c'est la mise à jour de la base qui manque.
