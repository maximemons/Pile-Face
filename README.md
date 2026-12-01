# Pile Ou Face

Le hasard au quotidien, sans triche : pile ou face, lancer de dés, équipes et tirages au sort. Pensé pour le téléphone, installable comme une appli (PWA). Fichiers statiques et service worker, sans serveur, sans compte, sans compilation : tout se passe dans le navigateur et fonctionne hors ligne.

## Ce qu’on peut tirer

- **Pile ou face** : on touche la pièce (ou le bouton), elle saute et retombe. Le compteur de la série (« Pile 4 / Face 6 ») se remet à zéro d’un bouton.
- **Dés** :
  - de **1 à 20 dés** à la fois ;
  - **6 faces ou plus** : raccourcis 6, 8, 10, 12, 20, 100, ou n’importe quel nombre entre 6 et 1000 ;
  - les dés à 6 faces s’affichent avec leurs points, les autres avec le chiffre ; total et détail (« 2d6 : 3 + 5 ») sous les dés ;
  - la valeur maximale du dé est cerclée de laiton, le 1 de bleu.
- **Équipes** : on colle une liste de noms, puis :
  - *par taille d’équipe* : 2 pour des paires, 3 pour des trios… S’il reste quelqu’un, il rejoint une équipe existante (7 personnes en paires = 2 paires et 1 trio), personne ne reste seul ;
  - *par nombre d’équipes* : exactement N équipes, tailles équilibrées (écart de 1 au plus) ;
  - l’aperçu annonce la répartition avant le tirage ; « Remélanger » refait un tirage, « Copier » met le résultat dans le presse-papiers.
- **Tirage au sort dans l’ordre** :
  - « Tirer une personne » : une à la fois, l’ordre de passage se construit au fur et à mesure ;
  - « Tout l’ordre d’un coup » : mélange complet de ceux qui restent ;
  - **Retirer la personne tirée** (activé par défaut) : chacun ne sort qu’une fois, les restants s’affichent « dans le chapeau ». Désactivé : tirage avec remise, une même personne peut ressortir ;
  - modifier la liste en cours de route relance le tirage à zéro.

La liste de participants est **commune** aux onglets Équipes et Tirage. Elle peut être **enregistrée** sous un nom (« Foot du jeudi », « Classe de CM2 »), rechargée, mise à jour ou supprimée.

## Un hasard honnête

- Tout passe par `crypto.getRandomValues`, le générateur cryptographique du navigateur, jamais par `Math.random`.
- Les entiers sont tirés **par rejet** : pas de biais du modulo, chaque face et chaque personne a exactement la même chance.
- Les mélanges utilisent l’algorithme de **Fisher-Yates**.
- Le résultat est tiré **avant** l’animation : la pièce et les dés ne font que montrer un résultat déjà décidé.

## Historique

Chaque tirage est noté (pièce, dés, équipes, personne tirée ou ordre complet), filtrable par type. On peut le couper dans **Réglages › Garder l’historique des tirages**, ou l’effacer d’un bouton.

Conservation : **90 jours** et 100 tirages au plus ; l’appli fait le ménage à chaque ouverture.

## Réglages

- **Garder l’historique des tirages** : activé par défaut.
- **Son et vibration** : désactivé par défaut.
- **Effacer les données de cet appareil** : listes, historique et réglages.

## Charte graphique

- **Logo** : une pièce coupée en diagonale. Bleu, le côté pile ; laiton, le côté face ; un anneau gravé au centre. Fichiers : `favicon.svg`, `favicon.ico`, `icons/`.
- **Couleurs** : les deux côtés de la pièce portent le sens partout (pièce, compteurs, dés extrêmes, équipes alternées) ; le reste reste neutre.

  | Rôle                      | Clair     | Sombre    |
  | ------------------------- | --------- | --------- |
  | Pile                      | `#2047B8` | `#8FA8FF` |
  | Face                      | `#B0700F` | `#F2B44A` |
  | Encre, boutons principaux | `#1A1F2E` | `#E9ECF4` |
  | Fond                      | `#ECEFF5` | `#0E1220` |
  | Surface                   | `#FFFFFF` | `#171C2C` |
  | Suppression               | `#C2372D` | `#FF7B70` |

- **Typographie** : *Unbounded* pour les titres et les résultats, *Figtree* pour le texte (Google Fonts).
- **Formes** : boutons et filtres en pilule, pièce en relief, dés à bord épais, équipes encadrées de bleu et de laiton en alternance.
- **Mouvement** : seules la pièce, les dés et la personne tirée bougent, en réponse à un geste. Tout est coupé si le système demande moins d’animations.

---

## Lancer et héberger

Aucune installation : ce sont des fichiers statiques.

- En local : `npx serve .` puis `http://localhost:3000` (ou `python3 -m http.server`).
- En ligne : n’importe quel hébergement statique (GitHub Pages, Netlify, un serveur web…). Le service worker et l’installation demandent du HTTPS (ou `localhost`).

Après une mise à jour des fichiers, changer `VERSION` dans `sw.js` pour que les appareils récupèrent la nouvelle version.

## Données personnelles

Les listes de participants et l’historique des équipes et tirages contiennent des **prénoms** : ce sont des données personnelles.

- Elles **ne quittent jamais le navigateur** (`localStorage`) : pas de serveur, pas de compte, pas de mesure d’audience. Seules les polices sont chargées depuis Google Fonts.
- L’historique est **limité à 90 jours** et peut être désactivé.
- « Effacer les données de cet appareil » supprime tout.
- Préviens les personnes concernées si tu enregistres une liste avec leur nom, et n’y mets que le nécessaire (un prénom ou un surnom suffit).

## Structure

```
index.html
css/style.css
js/app.js                navigation, vues, pièce, dés, équipes, tirage, listes, historique, réglages
js/random-core.js        hasard cryptographique : entiers sans biais, pièce, dés, mélange, équipes, tirage
js/effects.js            animations de la pièce et des dés, son, vibration
js/store.js              stockage dans le navigateur : listes, historique, préférences
sw.js                    service worker : hors ligne, cache des polices
manifest.webmanifest     installation sur l’écran d’accueil, raccourcis
icons/                   icônes de l’appli et badge
```

Données du navigateur (`localStorage`) :

```
pof:lists   [{ id, name, people: [prénoms, 300 au plus], updatedAt }]
pof:draws   [{ id, mode: "coin" | "dice" | "teams" | "order", params, result, summary, createdAt }]  (100 au plus, 90 jours)
pof:prefs   { keepHistory, sound, dice, teams, removeDrawn, people (liste en cours de saisie) }
```
