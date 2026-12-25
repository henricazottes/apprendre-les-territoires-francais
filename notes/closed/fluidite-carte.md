# Fluidité de la carte interactive

**Sujet clos le 25 décembre 2026.** La carte d'Explorer saccadait sur téléphone (Samsung S10e,
Chrome). Elle est maintenant dessinée par MapLibre GL JS et reste fluide sur cet appareil.

## Solution retenue

- **Le diagnostic.** Le blocage venait du passage du SVG en pixels par le navigateur, à chaque
  redessin et quelle que soit la quantité de détail : alléger les tracés ne suffisait pas.
- **Le remède.** La carte de l'accueil et d'Explorer est dessinée en WebGL par MapLibre GL JS
  (`src/lib/components/MapGL.svelte`). La carte graphique redessine les tracés à chaque image :
  plus d'étape « redessin net », donc plus de blocage. Les autres cartes de l'app, petites ou peu
  manipulées, restent en SVG (`MapView.svelte`).
- **Sans serveur ni téléchargement.** Les contours sont donnés à MapLibre en GeoJSON
  (`src/lib/data/geojson.ts`), dans le repère des tracés posé tel quel dans le carré Mercator.
  Les étiquettes sont des images dessinées avec la police de l'app. Tout marche hors ligne.
- **Deux niveaux de détail.** Explorer charge des tracés fins de l'Hexagone
  (`traces-fines.json`, contours de l'IGN) ; les cartes SVG gardent des tracés légers.
- **Une seule carte pour l'accueil et Explorer**, gardée en mémoire par `+layout.svelte`
  (42 Mo environ) : elle réapparaît aussitôt au retour d'une autre page.
- **La carte des questions « Où est-il ? »** est passée à son tour sur `MapGL`, avec son plein
  écran. Elle n'a pas été remesurée sur le téléphone. Les cartes fixes (profil, sélection,
  vignette de l'indice) restent en SVG.
- **Le prix.** 416 Ko de plus à télécharger (compressés), et les territoires de cette carte ne
  sont plus atteignables au clavier ni par un lecteur d'écran (la recherche les donne tous).

Réglages utiles si le sujet revient : la part de détail des tracés fins (`alleger('30%')` dans
`scripts/build-maps.ts`, puis `npm run maps`), `/explorer?perf` pour les mesures à l'écran et
`&dpr=2` pour dessiner avec moins de pixels.

La suite est l'historique : l'état du 20 décembre, les mesures, les pistes étudiées et le détail
de l'adoption.

---

Note de reprise, écrite le 20 décembre 2026. Sujet alors ouvert : la carte d'Explorer (et la carte
des questions « Où est-il ? ») saccade sur téléphone. Appareil de test : Samsung S10e, Chrome.

## Où on en est

La carte est un SVG (`src/lib/components/MapView.svelte`), un `<path>` par territoire.
Ce qui a déjà été fait :

1. **Geste sans redessin.** Pendant un glissé ou un pincement, le SVG déjà dessiné est déplacé
   et mis à l'échelle par une transformation CSS. Il n'est redessiné net qu'à la fin du geste
   (après 90 ms de répit), ou en cours de geste si un bord se découvre ou si l'image devient
   trop floue, au plus une fois toutes les 0,7 s. Le dessin déborde du cadre de 30 % de chaque côté.
2. **Tracés allégés** (`src/lib/data/detail.ts`). Seuls les contours visibles sont dessinés,
   simplifiés selon l'échelle (Douglas-Peucker, 0,7 px d'écart au plus), les grands contours
   sont rognés à la vue, les îlots de moins de 1,2 px sont écartés.
3. **Mesures à l'écran.** `/explorer?perf` affiche un encadré : images par seconde pendant le
   geste, pire intervalle entre deux images, nombre de redessins, quantité de tracés.
   C'est du code de diagnostic (prop `mesure` de `MapView`), à retirer une fois le sujet clos.

## Ce que disent les mesures sur le S10e

| Vue | Tracés dessinés | Images/s | Pire image |
|---|---|---|---|
| France entière (k 0,68) | 163 k caractères | 24 | 263 ms |
| Zoom sur une région (k 4,2) | 43 k caractères | 38 | 144 ms |
| Monde (k 0,09), version précédente | 149 k caractères | 10 | 218 ms |

- Le ressenti : fluide une fois zoomé, saccadé en vue large.
- **Le blocage a lieu à chaque redessin, quelle que soit la quantité de détail** : avec quatre
  fois moins de tracés, il reste de 144 ms. Alléger encore les contours ne suffira pas.
- Le coût est le passage du SVG en pixels par le navigateur. Tant qu'il dure, le geste se fige.
- Le temps mesuré côté page après un redessin (deux `requestAnimationFrame`, ligne « image » de
  l'encadré) ne voit pas ce blocage : ne pas s'y fier pour régler le rythme des redessins.
- Réduire le débord (essai à 20 %) a aggravé les choses : plus de redessins en cours de geste.
- Sur ordinateur (Chromium sans écran, processeur ralenti 6 fois), tout est à 60 images/s :
  ce banc d'essai ne reproduit pas le problème. Seul le téléphone fait foi.

## Pistes

### 1. MapLibre GL JS (recommandée)

Bibliothèque libre de cartes vectorielles en WebGL. La carte graphique redessine les vecteurs à
chaque image : il n'y a plus d'étape « redessin net », donc plus de blocage, et le tracé reste
net à tout zoom.

- Données : nos contours en GeoJSON, chargés directement (pas de serveur de tuiles).
- Couleurs par territoire : `feature-state` ou expressions de style.
- Coût : environ 230 Ko de plus à télécharger (compressé) ; réécriture du mode interactif de
  `MapView` ; les polices des étiquettes doivent être converties à l'avance (glyphes PBF) pour
  fonctionner hors ligne, ou bien les étiquettes restent dans une couche à part.
- Risques : fidélité aux maquettes (aplats, style des étiquettes, bordure de la zone en jeu) ;
  accès clavier et lecteur d'écran, que le SVG donnait d'office ; projection Web Mercator
  imposée (nos tracés sont dans un repère projeté maison, voir `TRACES.projection`).
- Les petites cartes non interactives (profil, résultats) resteraient en SVG.

**Première étape proposée :** un essai sur `/explorer?gl` avec les vraies données, à éprouver
sur le S10e avant toute réécriture.

**Adoptée le 21 décembre 2026.** L'essai sur le S10e a été concluant (carte fluide) : Explorer
n'utilise plus que la carte MapLibre. `/explorer?perf` affiche l'encadré de mesures, `&dpr=2`
dessine avec moins de pixels. `MapView` (SVG) reste pour toutes les autres cartes, dont celle des
questions « Où est-il ? » ; ce qui ne servait qu'à Explorer en a été retiré (étiquettes, repères,
mesures). L'accueil utilise la même carte, en fond : elle y défile seule (`defile`), et l'écran est
gardé en mémoire par `+layout.svelte` (42 Mo environ sur ordinateur) pour réapparaître aussitôt.

- Code : `src/lib/components/MapGL.svelte` et `src/lib/data/geojson.ts` (tracés en GeoJSON).
- Projection : le repère des tracés est posé tel quel dans le carré Mercator, la carte est donc
  la même qu'en SVG, au pixel près.
- Étiquettes : des images dessinées avec Nunito puis posées par MapLibre. Pas de glyphes PBF,
  tout reste hors ligne (vérifié).
- La carte GL fait le tour du globe : elle se répète d'est en ouest (pas du nord au sud). Les
  tracés à cheval sur l'antiméridien (pointe est de la Russie, Fidji) dépassent du bord est du
  monde dans `traces.json` ; MapLibre reporte ce qui dépasse à l'ouest.
- Poids réel : 262 Ko (bibliothèque) + 144 Ko (fil de calcul) + 10 Ko (CSS), compressés.
- Tracés fins : Explorer charge `traces-fines.json` (départements et régions de l'Hexagone à
  30 % des points de l'IGN, 818 Ko, 218 Ko compressés), en plus de `traces.json` qui sert les
  cartes SVG (6 %). MapLibre allège lui-même les tracés selon le zoom, tuile par tuile : la vue
  d'ensemble ne dessine pas plus de points qu'avant. Si le téléphone peine, baisser la part
  dans `scripts/build-maps.ts` (`alleger('30%')`) puis `npm run maps`.
- Sur ordinateur, 60 images/s des deux côtés : comme prévu, seul le téléphone départagera.
- Écarts connus avec l'ancienne carte SVG d'Explorer : le nom d'une préfecture disparaît s'il chevauche une
  étiquette (en SVG il se déplace, et l'étiquette s'écarte du point) ; les seuils d'apparition
  des étiquettes sont arrondis au quart de niveau de zoom ; en vue monde, les plus petites îles
  ne sont pas dessinées dans leur cercle ; les territoires ne sont pas atteignables au clavier
  ni par un lecteur d'écran (la recherche le reste).

### 2. Rendu maison sur canvas, dans un fil d'exécution à part

`OffscreenCanvas` dans un Worker : le dessin ne peut plus figer le geste, l'image nette arrive
un instant après. Pas de dépendance, aspect actuel conservé. Mais c'est encore du développement
maison, sans garantie sur le téléphone ; il faut refaire la détection du territoire touché
(point dans un polygone, les points sont déjà disponibles dans `detail.ts`) et l'accessibilité.

### 3. Images (tuiles pré-rendues)

Très léger à déplacer. Mais les couleurs des territoires changent (régions, statut
d'apprentissage, sélection) : seul le fond (monde, pays voisins) pourrait être en images.
Flou en gros plan, et beaucoup de fichiers à stocker hors ligne. Peu adapté.

### 4. Petits réglages restants sur le SVG (gain incertain)

- Ne redessiner en cours de geste que lorsque le doigt marque une pause.
- En vue monde, ne pas dessiner les 107 départements (quelques pixels chacun), seulement les régions.
- Mettre le fond (monde, voisins) dans une couche séparée des territoires.
