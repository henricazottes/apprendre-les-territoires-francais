# Fluidité de la carte interactive : état et pistes

Note de reprise, écrite le 20 décembre 2026. Sujet ouvert : la carte d'Explorer (et la carte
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

## Autres points en suspens

- `env(safe-area-inset-bottom)` vaut environ 60 px sur le S10e (Chrome y compte la barre de
  navigation Android). L'onglet « Territoires » d'Explorer a été corrigé ; six autres fichiers
  utilisent encore cette valeur comme marge basse (feuilles, boutons du bas, tiroir ouvert).
- L'onboarding se termine maintenant sur l'écran principal, et le premier lancement garde
  l'écran d'accueil avec un bouton « Démarrer » : deux écarts voulus par rapport à
  `docs/specification.md`, qui n'a pas été modifiée.
