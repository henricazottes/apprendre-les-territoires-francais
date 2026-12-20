# Apprendre les Territoires Français

Application web installable (PWA) pour apprendre les 107 territoires français : numéro, nom, préfecture et lieu sur la carte. Elle fonctionne hors ligne, sans compte ; la progression reste sur l'appareil.

La spécification, les maquettes et le thème sont dans [`docs/`](docs/LISEZMOI.md).

## Lancer le projet

Node 24 (voir `.nvmrc`).

```sh
npm install
npm run dev          # serveur de développement
npm run check        # types (svelte-check)
npm test             # tests unitaires (Vitest)
npm run build        # site statique dans build/
npm run preview      # sert build/ comme GitHub Pages, sur http://localhost:4173
npm run test:e2e     # parcours Playwright sur le site construit
```

Avant le premier `npm run test:e2e` : `npx playwright install chromium`.

## Données, cartes et icônes

Ces fichiers sont versionnés ; les scripts ne tournent qu'à la main, jamais pendant le build.

```sh
npm run data    # Wikidata + Wikipédia → src/lib/data/territoires.json et static/photos/
npm run maps    # tracés → src/lib/data/traces.json et regions.json
npm run icons   # icônes de l'app → static/
```

`npm run maps` lit `territoires.json` : lancer `data` avant `maps`, puis `icons`. Une valeur se corrige à la main dans `scripts/overrides.json`.

## Organisation

```
scripts/            Génération des données, des cartes et des icônes
src/lib/domain/     Règles métier, sans interface (apprentissage, sessions, quizz, recherche)
src/lib/db/         Stockage local (IndexedDB, via Dexie)
src/lib/components/ Composants, dont MapView (toutes les cartes) et Session (une partie)
src/routes/         Écrans
tests/unit/         Tests des règles métier
tests/e2e/          Parcours de bout en bout
```

Les imports internes passent par l'alias `#lib/…`, avec l'extension du fichier.

## Déploiement

Chaque push sur `main` lance `.github/workflows/deploiement.yml` : types, tests, build, parcours, puis publication de `build/` sur GitHub Pages (source « GitHub Actions » dans les réglages du dépôt). Le domaine est déclaré dans `static/CNAME`.

Les liens de quizz (`/q/<code>`) n'existent pas en tant que fichiers : GitHub Pages renvoie `404.html`, copie de la page de repli de l'app, qui affiche alors le quizz.
