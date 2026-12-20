# Apprendre les Territoires Français — dossier de reprise

Ce dossier contient tout ce qu'il faut pour implémenter l'application : la spécification et les maquettes validées. Il n'y a pas encore de code.

## Par où commencer

1. Lire `specification.md` en entier. Elle fixe la stack (SvelteKit statique, PWA hors ligne, IndexedDB, ts-fsrs), la structure du projet, le modèle de données, les règles d'apprentissage, les écrans et le format des liens de quizz.
2. Parcourir `maquettes/INDEX.md` : la liste des 64 écrans avec leur code (1b, 4c, 7b…) et les notes de comportement.
3. Copier `maquettes/theme.css` tel quel dans `src/lib/theme.css`. C'est le design system : variables et classes de composants.
4. Ouvrir les écrans de `maquettes/ecrans/` au fur et à mesure du développement.

## Qui fait foi

- **Comportement et règles métier** : `specification.md`.
- **Contenu, textes et mise en page des écrans** : les fichiers de `maquettes/ecrans/`.
- **Style** : `maquettes/theme.css`. Aucune couleur, taille, arrondi ou ombre ne s'écrit à la main dans un composant.
- En cas de contradiction entre un écran et la spécification, la spécification l'emporte, et la question est remontée à Henri.

Les choix listés à la fin de la spécification (« Choix validés ») ont été confirmés par Henri le 19 décembre 2026.

## Lire un écran de maquette

Chaque fichier `*.dc.html` est une planche de 390 px de large (sauf `DesignSystem` et `Icone`).

- Le contenu utile est entre `<x-dc>` et `</x-dc>`. Le reste (script `support.js`, bloc `text/x-dc`) vient de l'outil de maquettage et peut être ignoré : `support.js` n'est pas fourni, donc ces fichiers se lisent comme du code source et ne s'affichent pas tels quels dans un navigateur.
- Les classes (`btn btn-primary`, `card`, `choice-row`…) et les variables (`var(--accent)`, `var(--fs-md)`…) viennent de `theme.css`. Les styles en ligne ne portent que la mise en page.
- La classe `theme-quizz` sur la racine passe l'accent du rose au jaune.
- Les images `src="/_blob/<identifiant>"` sont les cartes et silhouettes des maquettes. Elles ne sont pas fournies : dans l'app, les cartes sont dessinées par le composant `MapView` à partir des tracés. Le texte `alt` décrit ce que chaque image montrait.
- Les liens `href="Autre.dc.html"` indiquent vers quel écran mène un bouton.
- Les données affichées sont des exemples (Héloïse, Bretagne, 35 Ille-et-Vilaine…).

## Cartes

`maquettes/cartes/` contient le travail fait pour les cartes des maquettes. C'est une base de départ pour `scripts/build-maps.ts`, pas du code à reprendre tel quel.

- `gen.py` : lit les tracés des départements du paquet npm `@svg-maps/france.departments` (CC BY 4.0), définit les régions, leurs couleurs, les contours de région par union, et génère des SVG. Lancer `npm install` dans ce dossier pour récupérer le paquet.
- `geo.py`, `world.py` : pays voisins et carte du monde, à partir de `eu.json`, `land.json` et `world50.json` (Natural Earth, domaine public).
- `om.json` : contours des territoires d'outre-mer (Natural Earth).
- `qmap.py`, `zoomq8.py` : cartes des questions « lieu » (zone en jeu grise, reste de la France en blanc, sélection en couleur d'accent).
- `exemples/` : quelques SVG produits, pour voir le rendu attendu de chaque type de carte, et les 11 tuiles d'outre-mer.

Les scripts Python demandent `shapely`. Les couleurs et épaisseurs de trait à jour sont celles de la section « Cartes » de la spécification et des variables `--map-*` de `theme.css`.

## Données Wikipédia et Wikidata

Le script `scripts/build-data.ts` (à écrire, voir la spécification) interroge Wikidata, Wikipédia et Wikimedia Commons. Il doit tourner sur une machine avec un accès normal à Internet : l'environnement isolé de Claude n'y a pas accès par défaut. Le développement peut commencer avec un `territoires.json` minimal (code, nom, chef-lieu, région), complété ensuite par le script.

## Informations pratiques

- Nom de l'app : « Apprendre les Territoires Français ».
- Production : `apprendre-les-territoires-francais.hcaz.fr`, hébergé sur GitHub Pages.
- Langue de l'interface : français. Écran de référence : 390 × 844.
