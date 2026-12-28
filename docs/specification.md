# Apprendre les Territoires Français – spécification

Version du 19 décembre 2026 · Henri

## Présentation

« Apprendre les Territoires Français » est une application web installable (PWA) qui fait apprendre les 107 territoires français : les 96 départements de l’Hexagone et 11 territoires d’outre-mer (971 à 978, 986, 987, 988). Elle fonctionne entièrement hors ligne, sans compte ni serveur.

Pour chaque territoire, quatre caractéristiques s’apprennent : le **numéro**, le **nom**, la **préfecture** (ou chef-lieu) et le **lieu** sur la carte.

L’app propose trois modes :

- **Explorer** : une carte libre, avec une fiche par territoire.
- **Entraînement** (rose) : des sessions de questions avec répétition espacée, qui font progresser région après région.
- **Quizz** (jaune) : un défi sur des territoires choisis, partageable par lien, sans suivi d’apprentissage.

Principes à respecter partout :

- Aucune donnée ne quitte l’appareil. Pas de compte, pas de notification, pas de rappel.
- Tout le contenu (cartes, textes, photos) est embarqué au build. Aucun appel réseau à l’usage.
- L’interface est en français, pensée pour le téléphone (largeur de référence 390 px), sans mode sombre.
- Les maquettes font foi pour le contenu et la forme des écrans : le dossier `docs/maquettes/` (voir `INDEX.md`). Chaque écran y porte un code (1b, 4c, 7b…) repris dans ce document.
- Adresse de production : `apprendre-les-territoires-francais.hcaz.fr`.

## Stack technique

L’app est un site statique : tout le code tourne dans le navigateur, et le seul traitement « serveur » est un script lancé à la main avant le build.

| Besoin | Choix | Remarques |
| --- | --- | --- |
| Base | Vite + TypeScript | Sortie 100 % statique |
| Interface | SvelteKit avec `adapter-static` | Routage côté client, une route par écran |
| Styles | `theme.css` des maquettes, repris tel quel | Variables CSS et classes de composants ; pas de Tailwind |
| Hors ligne | `vite-plugin-pwa` (Workbox) | Précache de tous les fichiers, manifeste, mise à jour |
| Données utilisateur | IndexedDB via Dexie | Plus `navigator.storage.persist()` au premier lancement |
| Répétition espacée | `ts-fsrs` | Une carte FSRS par caractéristique apprise |
| Cartes | SVG générés au build pour les cartes de l’app ; MapLibre GL JS (WebGL) pour les cartes que l’on déplace : accueil, Explorer, questions « lieu » | Le SVG ne tenait pas la fluidité sur téléphone pour une carte du monde (voir `notes/closed/fluidite-carte.md`). Pas de tuiles à télécharger : tout reste hors ligne |
| Recherche et saisie | Fonction maison | Normalisation + distance de Levenshtein |
| Partage | Paramètres du quizz dans l’URL + Web Share API | Repli : copie du lien dans le presse-papiers |
| Tests | Vitest (logique) + Playwright (parcours) |  |
| Hébergement | GitHub Pages, domaine `apprendre-les-territoires-francais.hcaz.fr` | Déploiement par GitHub Actions |

La logique métier (apprentissage, tirage des questions, quizz, recherche) vit dans des modules TypeScript purs, sans dépendance à Svelte, pour être testée seule.

## Structure du projet

```
scripts/
  build-data.ts        Récupère Wikidata + Wikipédia, écrit territoires.json et les photos
  build-maps.ts        Génère les tracés SVG (départements, régions, outre-mer, monde)
src/
  lib/
    data/              territoires.json, regions.json, tracés (versionnés dans le dépôt)
    domain/            Logique pure : learning.ts, session.ts, quiz.ts, levels.ts, search.ts
    db/                Dexie : schéma, migrations, export / import
    components/        Button, IconButton, Card, Chip, Segmented, ChoiceRow, Modal, Sheet,
                       Toast, StatusInfo, MapView, TerritoryTile, QuestionCard…
    theme.css          Design system (repris des maquettes)
  routes/
    +layout.svelte     Thème, splash, redirection vers l'onboarding ; garde l'écran de la carte d'une page à l'autre
    +page.svelte       Accueil (1) : rendu par la mise en page (lib/components/Explorateur.svelte)
    bienvenue/         Onboarding (0c, 0d, 0e)
    explorer/          Carte, recherche, fiche (1b à 1e) : même écran que l'accueil
    profil/            Profil (6) et réglages (6c à 6g)
    entrainement/      Sélection, paramètres, session, résultats (2 à 5)
    quizz/             Sélection, paramètres, session, fin (7 à 9)
    q/[code]/          Arrivée par un lien de quizz (9b, 9d)
static/                Icônes, manifeste, photos WebP
tests/                 Vitest (domain/) et Playwright (parcours)
```

Règles de code :

- Un composant Svelte par composant du design system. Il applique les classes de `theme.css` et n’écrit aucune couleur, taille, arrondi ou ombre en dur.
- Le thème du Quizz se pose avec la classe `theme-quizz` sur la racine des routes `quizz/` et `q/`.
- Les écrans ne parlent qu’à `domain/` et `db/`. Aucun calcul métier dans les composants.
- Une session en cours (entraînement ou quizz) est enregistrée à chaque réponse, pour pouvoir reprendre après fermeture (écran 2 bis).

## Données des territoires et script de build

Toutes les données tiennent dans `territoires.json`, produit par `scripts/build-data.ts` et versionné dans le dépôt. Le script se lance à la main (`npm run data`), jamais pendant `vite build` : un build ne doit pas échouer parce qu’une page Wikipédia a changé.

```ts
type Territoire = {
  code: string;              // "01"…"95", "2A", "2B", "971"…"988"
  nom: string;               // "Ille-et-Vilaine"
  chefLieu: string;          // "Rennes"
  libelleChefLieu: "Préfecture" | "Chef-lieu";
  region: string;            // code de région ; "OM" pour l'outre-mer
  voisins: string[];         // codes des territoires limitrophes
  population: number;
  gentile: string;
  resume: string;            // extrait Wikipédia, 2 à 3 phrases
  photo: { fichier: string; auteur: string; licence: string; source: string };
  centre: [number, number];  // position du libellé sur la carte
};
```

Sources et traitement :

1. **Wikidata** (requête SPARQL) : chef-lieu, population, gentilé, région, territoires limitrophes.
2. **Wikipédia** (API REST `page/summary`, en français) : résumé et photo principale.
3. **Wikimedia Commons** (API `imageinfo`, `extmetadata`) : auteur et licence de chaque photo.
4. Photos réduites à 800 px de large et converties en WebP avec `sharp`, dans `static/photos/`. Budget : environ 3 Mo pour les 107.
5. Le script échoue si un territoire n’a pas de chef-lieu, de résumé ou de crédit photo. Un fichier `overrides.json` permet de corriger une valeur à la main.

Règles particulières :

- **Chef-lieu** : Saint-Barthélemy, Saint-Martin, Wallis-et-Futuna, la Polynésie française et la Nouvelle-Calédonie affichent « Chef-lieu » au lieu de « Préfecture », sur la fiche, dans les questions et dans la correction.
- **Corse** : les codes sont `2A` et `2B`. Ils se trient entre 19 et 21.
- **Crédits** : la page Crédits (6d) est générée à partir des champs `photo`. Les textes Wikipédia sont sous CC BY-SA 4.0, les données Wikidata sous CC0.

Les tracés des cartes sont produits par `scripts/build-maps.ts` à partir des contours de l’IGN (Admin Express, via le projet france-geojson, Licence Ouverte) pour les départements de l’Hexagone, et de Natural Earth (outre-mer et monde, domaine public). Le script calcule aussi les contours de région en fondant les départements, et la position réelle de chaque préfecture. Il produit deux niveaux de détail pour l’Hexagone : des tracés légers pour les cartes de l’app, et des tracés fins que seul Explorer charge.

## Stockage local

La progression vit dans une base IndexedDB (Dexie) nommée `territoires`, avec un numéro de version de schéma pour les migrations.

| Table | Clé | Contenu |
| --- | --- | --- |
| `profil` | `"moi"` | Prénom, date de création, onboarding terminé, région en cours du mode histoire, régions terminées |
| `reglages` | `"moi"` | Sons, vibrations, paramètres d’entraînement, derniers paramètres de quizz |
| `caracteristiques` | `[code, type]` | Une ligne par caractéristique vue : statut, série de bonnes réponses, carte FSRS, dates |
| `reponses` | auto | Journal : date, code, type, juste ou faux, mode de réponse, session |
| `sessions` | id | Sessions terminées : date, mode, score, territoires. Sert au calendrier « Progression » du profil |
| `enCours` | `"entrainement"` ou `"quizz"` | Session non terminée : questions tirées, réponses déjà données, position |

```ts
type TypeCarac = "numero" | "nom" | "chefLieu" | "lieu";
type Statut = "enCours" | "appris" | "oublie";   // pas de ligne = "pas commencé"

type Caracteristique = {
  code: string;
  type: TypeCarac;
  statut: Statut;
  serie: number;            // bonnes réponses d'affilée dans le statut courant
  derniereSession: string;  // pour espacer la 3e bonne réponse
  fsrs: Card | null;        // carte ts-fsrs, créée au passage à "appris"
  apprisLe: string | null;
};
```

Règles :

- **Persistance** : appeler `navigator.storage.persist()` à la fin de l’onboarding. Le résultat n’est pas affiché.
- **Export** (6g) : un fichier `progression-<prénom>-<date>.json` contenant toutes les tables et la version du schéma, proposé par la Web Share API ou en téléchargement. Un message « Progression exportée » confirme.
- **Import** (6f) : après choix du fichier, une popup montre son nom, sa date d’export et le nombre de territoires appris, puis demande confirmation. L’import remplace tout ; un fichier illisible ou d’une version plus récente est refusé avec un message.
- **Réinitialisation** (6e) : après confirmation, toutes les tables sont vidées et l’app revient à l’onboarding.
- Le Quizz n’écrit rien dans `caracteristiques` ni dans `reponses`.

## Règles d’apprentissage

L’unité suivie est la caractéristique : un couple territoire + type (numéro, nom, préfecture, lieu). Seul l’Entraînement fait évoluer les statuts.

### Statuts d’une caractéristique

| Statut | Couleur | Entrée | Sortie |
| --- | --- | --- | --- |
| Pas commencé | Gris | Jamais posée | Première question posée |
| En cours | Jaune | Première question posée | 3 bonnes réponses d’affilée |
| Appris | Turquoise | 3 bonnes réponses d’affilée, ou 2 depuis « Oublié » | Une erreur lors d’une révision |
| Oublié | Rose | Erreur sur une caractéristique apprise | 2 bonnes réponses d’affilée |

- Les 3 bonnes réponses sont séparées par d’autres questions. La 3e est posée lors d’une session suivante quand c’est possible.
- Une erreur en cours d’apprentissage remet la série à zéro.
- Une question validée sans réponse compte comme « je ne sais pas », donc comme une erreur.
- Au passage à « Appris », une carte FSRS est créée. FSRS planifie ensuite les révisions à intervalles croissants : bonne réponse = note « Good », erreur = note « Again » et passage en « Oublié ».
- Une caractéristique oubliée est proposée plus souvent. Le bouton « Réviser mes oubliés (n) » de l’écran 2 lance une courte session qui ne contient qu’elles.

### Statut d’un territoire

Un territoire est **appris** quand ses quatre caractéristiques le sont. Il est **oublié** si au moins une est oubliée, **en cours** si au moins une a été posée, **pas commencé** sinon. Une région est **complète** quand tous ses territoires sont appris ; l’outre-mer l’est quand ses 11 territoires le sont.

Sur la fiche d’un territoire (1d), « Ma progression » affiche la probabilité de rappel à 7 jours calculée par FSRS.

### Niveaux

Le compteur de référence est le nombre de territoires appris au moins une fois. Il ne baisse jamais : un oubli ne retire ni niveau ni palier.

| Territoires appris | Niveau | Titre |
| --- | --- | --- |
| 0 à 9 | — | Débutant |
| 10 | 1 | Promeneur |
| 20 | 2 | Touriste |
| 30 | 3 | Randonneur |
| 40 | 4 | Voyageur |
| 50 | 5 | Explorateur |
| 60 | 6 | Aventurier |
| 70 | 7 | Navigateur |
| 80 | 8 | Géographe |
| 90 | 9 | Cartographe |
| 100 | 10 | Grand Cartographe |
| 107 | Max | Cartographe Légendaire : la France est complète (dernier palier du stepper). L’avatar porte une couronne et un reflet le traverse |

Il n’y a pas de succès ni de badges.

### Mode histoire

1. Au premier entraînement, l’utilisateur choisit une région de départ (2c).
2. Les territoires de la région arrivent par lots de 5 (réglable). Le lot suivant se débloque quand 80 % des caractéristiques du lot en cours sont apprises (réglable).
3. Quand la région est complète, l’utilisateur choisit la suivante (2d). Les régions voisines portent l’étiquette « voisine » et sont listées en premier.
4. Il est toujours possible de lancer une session : s’il n’y a rien à réviser, la session repose des caractéristiques déjà apprises.

### Composition d’une session

Une session pose au plus N questions (20 par défaut). Chaque question porte sur un territoire, avec un indice de départ et une ou plusieurs réponses attendues ; chaque réponse vaut 1 point. Ordre de priorité pour remplir la session :

1. Caractéristiques oubliées.
2. Révisions FSRS arrivées à échéance.
3. Caractéristiques en cours.
4. Nouvelles caractéristiques du lot débloqué.
5. S’il reste de la place : caractéristiques apprises, les plus proches de leur échéance d’abord.

Un même territoire ne revient pas deux fois de suite. Le mode custom (2e, 2f) applique les mêmes règles, limitées aux territoires cochés.

## Questions

L’Entraînement et le Quizz partagent le même écran de question et la même correction. Seuls la couleur d’accent et le suivi d’apprentissage changent.

### Anatomie de l’écran

1. **En-tête** : croix (quitter), barre de progression, compteur « 7/20 ».
2. **Indice de départ** : carte bleu nuit avec le type en petit (NUMÉRO, NOM, PRÉFECTURE) et la valeur en grand. Quand l’indice est le lieu, la carte montre le territoire en couleur (4d), ou sa tuile pour l’outre-mer (4d bis) ; un bouton « Agrandir » ouvre la carte en plein écran, zoomable, sans étiquette, cadrée sur le territoire et ses alentours.
3. **Réponses déjà données** sur cet écran : cartes bleu info (type + valeur retenue).
4. **Question active** : carte à bordure d’accent, avec QCM, champ de saisie ou carte.
5. **Questions à venir** : cartes en pointillés (« Lieu : à placer sur la carte »). Toucher une carte y passe : il n’y a pas de bouton « Valider » par question. En saisie libre, la touche « Suivant » du clavier retient la réponse et ouvre la question suivante.
6. **Bouton « Valider »** en bas d’écran.

Les réponses attendues d’un même territoire se posent l’une après l’autre sur le même écran, et sont notées séparément.

### Modes de réponse

| Réponse attendue | QCM | Saisie libre |
| --- | --- | --- |
| Numéro | 4 propositions | Champ avec clavier numérique ; deux puces « 2A » et « 2B » sous le champ pour la Corse |
| Nom | 4 propositions | Champ texte, comparaison approximative |
| Préfecture | 4 propositions | Champ texte, comparaison approximative |
| Lieu | Toujours sur la carte : on touche un territoire |  |

- **Mode Auto** : QCM tant que la caractéristique compte moins de 2 bonnes réponses d’affilée, saisie libre ensuite. Les modes « QCM » et « Saisie libre » forcent l’un ou l’autre.
- **Leurres du QCM** : trois mauvaises réponses de même type, prises d’abord parmi les territoires voisins ou de numéros proches, puis au hasard dans les territoires en jeu.
- **Carte** : seuls les territoires en jeu sont sélectionnables. Boutons + et −, et un bouton plein écran qui ouvre la carte zoomable (4b plein écran) avec la question rappelée en haut et « Choisir ce département ».

### Validation

- « Valider » valide toutes les questions de l’écran d’un coup. Les corrections se dévoilent l’une après l’autre ; en attendant la sienne, une réponse donnée garde sa carte bleue (seule une question sans réponse est en pointillés).
- S’il reste une question sans réponse, une popup « Une question est sans réponse » propose « Répondre » ou « Valider quand même » (4e). Dans le second cas, la question compte comme « je ne sais pas ».
- La croix ouvre une popup de confirmation (4a bis). La session interrompue est conservée et se reprend depuis l’écran 2 bis.

### Correction

- Après validation, les réponses sont verrouillées. La correction s’affiche question après question, avec une courte animation pour chacune, jamais toutes en même temps.
- Juste : carte verte avec ✓. Faux : carte rouge avec ✕.
- QCM faux (4b ter) : la bonne réponse en vert, la réponse choisie en rouge, texte blanc.
- Saisie fausse (4b quater) : la réponse donnée barrée en rouge avec le territoire qu’elle désigne, puis la bonne réponse en vert. Sans libellé.
- Lieu (4b bis) : le bon territoire en vert ; en cas d’erreur, le territoire touché en rouge. Si les deux sont trop éloignés, la carte zoome sur le bon.
- Le bouton devient « Suivant », puis « Terminer » à la dernière question. « Terminer » mène à l’écran de chargement (4f, une seule animation d’environ 1,8 s) puis aux résultats.
- Sons et vibrations accompagnent la correction, selon les réglages.

### Pastille de statut

Dans l’Entraînement uniquement, un rond coloré marqué « i » figure en haut à droite de l’indice : turquoise pour appris, jaune pour en cours, rose pour oublié. Il reflète le statut de la caractéristique demandée. Un appui ouvre une bulle qui nomme le statut, l’explique en une phrase et rappelle les deux autres (4c bis). Pas de pastille pour une caractéristique jamais posée.

## Écrans et parcours

Les codes renvoient aux planches des maquettes. Les en-têtes suivent une règle unique : la croix quitte un mode (Entraînement, Quizz, une session), la flèche revient d’une sous-page (Profil, Réglages, Paramètres).

### Lancement

| Code | Écran | Contenu et règles |
| --- | --- | --- |
| 0 | Splash | Fond rose, carte de France pleine sans contours, titre « Apprendre les Territoires Français ». Affiché pendant le chargement |
| 0b | Icône | Icône d’application et favicon, sans bulles |
| 0c | Prénom | « Bienvenue ! », champ prénom, « Continuer ». Premier lancement seulement |
| 0d | Les modes | « Enchantée, \<prénom> ! », trois cartes (Explorer, Entraînement, Quizz), « Continuer » |
| 0e | Installer l’app | Étapes pour iPhone (Safari) et Android (Chrome), « C’est parti ! » et « Plus tard ». Affiché seulement si l’app tourne dans le navigateur (`display-mode` différent de `standalone`). Aucun bandeau d’installation ailleurs |

Après l’onboarding, l’utilisateur arrive sur le choix de sa première région (2c). Aux lancements suivants, l’app ouvre l’accueil.

### Accueil et Explorer

| Code | Écran | Contenu et règles |
| --- | --- | --- |
| 1 | Accueil | La carte du monde défile lentement en fond, d’ouest en est, un tour en deux minutes (immobile si le système demande moins de mouvement). Par-dessus : le titre centré et l’avatar (vers le Profil) dans une carte, puis les boutons « Explorer » (bleu), « Entraînement » et « Quizz ». « Explorer », ou un geste sur la carte (zoomer, glisser, toucher un territoire), retire le titre et les boutons : on est dans l’Explorer, sur la même carte, sans rechargement. Le bouton d’accueil ou le retour du téléphone les ramène et relance le défilé |
| 1b | Explorer zoomé | Carte zoomable de l’Hexagone : numéro au-dessus du nom, couleurs par région, pays voisins en blanc, mer en bleu. En-tête : accueil, recherche, paramètres d’affichage ; pas de titre. Sélecteur de territoire dans le tiroir du bas |
| 1b bis | Explorer dézoomé | Numéros seuls quand le zoom est faible |
| 1b ter | Monde | Dézoom maximal : le monde entier tient en hauteur, bouton − grisé. La carte se déplace au doigt, centrée sur la France ; les territoires d’outre-mer sont entourés et numérotés |
| 1c | Outre-mer | Carte zoomée d’un territoire d’outre-mer |
| 1c bis | Sélecteur de territoire | Tiroir du bas avec les tuiles ; un appui ferme le tiroir et centre la carte, sans couleur de sélection |
| 1d | Fiche | Popup sur la carte : numéro, nom, préfecture ou chef-lieu, région, population, gentilé, résumé, photo avec crédit, « Ma progression ». Le territoire est entouré de rose foncé |
| 1e | Recherche | Champ de recherche par nom, numéro ou préfecture ; un résultat ouvre la fiche sur la carte |

### Profil et réglages

| Code | Écran | Contenu et règles |
| --- | --- | --- |
| 6 | Profil | Avatar centré, prénom en dessous (il se modifie dans les réglages) ; toucher l’avatar ouvre la popup du niveau en cours ; à 107 territoires appris, l’avatar porte une couronne et un reflet le traverse (sur l’accueil aussi) ; carte du niveau : son nom en grand (« Niveau 1 · Promeneur »), un palier tous les 10, puis « 19 / 107 territoires appris » ; « Ma carte » (Hexagone puis Outre-mer) colorée par statut, avec légende et régions complètes entourées de turquoise avec une coche ; « Progression » : calendrier du mois avec flèches |
| 6 bis | Profil vide | 0 / 107, Débutant, carte grise, message à la place du calendrier |
| 6 ter | Outre-mer complet | Pastille turquoise avec coche à droite du titre « Outre-mer » |
| 6c | Réglages | Prénom ; Sons ; Vibrations ; Exporter ; Importer ; À propos (mise à jour, crédits) ; Réinitialiser la progression, en rouge danger |
| 6d | Crédits et licences | Textes et données, cartes, photos (les 107) |
| 6e | Tout effacer | Popup avec icône attention rose, bouton rouge « Tout effacer », « Annuler » |
| 6f | Confirmer l’import | Popup avec le fichier choisi, « Remplacer », « Annuler » |
| 6g | Export réussi | Message temporaire « Progression exportée » |

### Entraînement

| Code | Écran | Contenu et règles |
| --- | --- | --- |
| 2 | Mode histoire | Onglets « Mode histoire » et « Mode custom », carte de la région en cours, avancement, « Réviser mes oubliés (n) » si n > 0, « Démarrer ». Bouton réglages vers les paramètres (3) |
| 2 bis | Partie en cours | Même écran quand une session est interrompue : « Reprendre » |
| 2b | Popup « i » | Explication du mode histoire |
| 2c | Première région | Liste de régions en radios, une seule sélection |
| 2d | Région suivante | Même liste après une région complète, régions voisines étiquetées |
| 2e | Mode custom | Carte et tuiles à cocher, raccourcis « Tous », « Hexagone » (Corse comprise) et « Outre-mer ». Les tuiles non cochées sont atténuées |
| 2f | Départements d’une région | Popup à cases à cocher pour affiner une région |
| 3 | Paramètres | Indice de départ (radios : Numéro, Nom, Préfecture, Lieu, Aléatoire) ; Réponses attendues (cases : Numéro, Nom, Préfecture, Lieu, Toutes les autres) ; Mode de réponse (Auto, QCM, Saisie libre) ; Questions par session ; Réglages avancés (taille des lots, seuil de déblocage) |
| 4a à 4f | Session | Voir « Questions » |
| 5 | Résultats | Dans l’ordre : anneau du score et décor ; carte « Niveau atteint » si un palier est franchi ; « Région complète » si la région est finie ; « Nouveaux départements » si un lot se débloque (ces événements s’annoncent d’abord chacun dans une popup, l’une après l’autre, à la première ouverture des résultats ; leurs cartes restent dans la page) ; au 107e territoire appris, carte et popup « France complète » : médaille d’or « NIV. MAX » couronnée, rayons, étincelles et confettis, « Vous êtes maintenant : Cartographe Légendaire ! » (sans animation si le système demande moins de mouvement) ; « Caractéristiques apprises » avec leur liste si au moins une ; « Progression par département », toujours affichée ; « Nouvelle session » |
| 5 ter | Résultats sans nouveauté | Score et tableau de progression seulement |

Le tableau « Progression par département » a une ligne par territoire de la session et une colonne par caractéristique posée : ▲ en progrès, = inchangé. Les régressions ne sont pas mises en avant. La première colonne reste fixe et le tableau défile horizontalement.

« Aléatoire » change l’indice de départ à chaque question. « Toutes les autres » demande toutes les caractéristiques sauf l’indice. Le maximum de questions vaut le nombre de territoires multiplié par le nombre de réponses attendues.

## Quizz et partage

Le Quizz reprend le parcours de l’Entraînement en jaune, sans mode histoire, sans déblocage et sans effet sur la progression. Tous les territoires sont disponibles.

| Code | Écran | Contenu et règles |
| --- | --- | --- |
| 7 | Choix des territoires | Carte et tuiles à cocher, raccourcis, bouton « Créer ». Bouton réglages vers les paramètres |
| 7b | Départements d’une région | Popup à cases à cocher |
| 7c | Paramètres | Comme l’Entraînement, sans réglages avancés ; 10 questions par défaut ; bouton « Créer » |
| 7b bis | Quizz prêt | Popup avec « Démarrer » et « Partager » (« Copier le lien » sur ordinateur) |
| 8a à 8f | Session | Voir « Questions ». Pas de pastille de statut |
| 9 | Fin de quizz | Score, décor, récapitulatif des paramètres, « À revoir » (les erreurs), « Partager ce quizz », « Nouveau quizz » |
| 9b | Arrivée par un lien | « \<Prénom> vous défie ! », bloc « Au programme » (carte, tuiles, liste des territoires, nombre de questions, indice, durée estimée), « Relever le défi », « Découvrir l’application » |
| 9c | Fin pour la personne invitée | Son propre score, « À revoir », « Partager ce quizz », « Découvrir l’application » |
| 9d | Lien invalide | « Ce lien ne fonctionne pas », « Créer mon propre quizz », « Découvrir l’application » |

### Lien de partage

Il n’y a pas de serveur : le lien contient tout ce qu’il faut pour rejouer exactement les mêmes questions.

```
https://apprendre-les-territoires-francais.hcaz.fr/q/<code>?de=<prénom>
```

- `<code>` est une chaîne de chiffres hexadécimaux (0-9, a-f), par exemple `39f2c41d71c00a`. De gauche à droite :

  | Chiffres | Contenu | Valeurs |
  | --- | --- | --- |
  | 1 | Version du format | `3` |
  | 8 | Graine du tirage | 32 bits, au hasard |
  | 1 | Forme de la sélection | 0 tous les territoires, 1 tout l’Hexagone (Corse comprise), 2 tout l’outre-mer, 3 des régions entières, 4 à la carte |
  | 0, 4 ou 27 | Territoires | Rien pour les formes 0 à 2. Forme 3 : 4 chiffres, un bit par région, la première à gauche, dans l’ordre ARA, BFC, BRE, CVL, COR, GES, HDF, IDF, NOR, NAQ, OCC, PDL, PAC, puis l’outre-mer (les deux derniers bits à 0). Forme 4 : 27 chiffres, un bit par territoire dans l’ordre canonique des 107 codes (01, 02… 95, puis l’outre-mer), le premier à gauche (le dernier bit à 0) |
  | 1 | Indice de départ et mode de réponse | indice × 3 + mode, de `0` à `e`. Indice : 0 numéro, 1 nom, 2 préfecture, 3 lieu, 4 aléatoire. Mode : 0 auto, 1 QCM, 2 saisie libre. `1` = numéro en QCM, `c` = aléatoire en auto |
  | 1 | Réponses attendues | 0 pour « toutes les autres » ; sinon la somme de 1 (numéro), 2 (nom), 4 (préfecture), 8 (lieu) |
  | 2 | Nombre de questions | `01` à `ff` |

- Le lien écrit toujours la forme la plus courte qui dit exactement la sélection : 14 chiffres (tous, Hexagone, outre-mer), 18 (régions entières) ou 41 (à la carte). Exemples : `39f2c41d7` `1` `c00a` (tout l’Hexagone, indice aléatoire, auto, toutes les réponses, 10 questions) ; `39f2c41d7` `3` `2004` `100a` (Bretagne et outre-mer, indice numéro, QCM).

- Les anciens liens se lisent toujours : version 1 (tout en base64url) et version 2 (la graine en deux mots, `renard-malicieux`, puis le reste en base64url ; listes figées de `src/lib/domain/mots.ts`).
- `de` porte le prénom de la personne qui partage. Il est facultatif : sans lui, l’écran 9b affiche « On vous défie ! ».
- Le tirage des questions est déterministe : un générateur pseudo-aléatoire initialisé avec la graine (mulberry32) choisit territoires, indices et leurres. Toute évolution de l’algorithme incrémente la version de format, et l’app garde le code des anciennes versions.
- Un code illisible, d’une version inconnue ou sans territoire mène à l’écran 9d.
- **Le score n’est jamais partagé.** Le lien ne contient aucun résultat, et chacun ne voit que le sien.
- Le lien n’est pas affiché. Sur téléphone, « Partager » utilise la Web Share API ; à défaut, le lien est copié et un message le confirme. Sur ordinateur (pointeur précis qui survole : `(hover: hover) and (pointer: fine)`), le bouton s’appelle « Copier le lien » et copie directement.
- La durée estimée de l’écran 9b compte environ 18 secondes par question, arrondie à la minute.

Une personne qui arrive par un lien joue sans onboarding. « Découvrir l’application » la mène ensuite à l’onboarding (0c).

GitHub Pages ne connaît pas les routes dynamiques : la route `/q/<code>` est servie par la page de repli `404.html` de SvelteKit, puis par le service worker une fois l’app en cache.

## Cartes

Les cartes fixes (profil, sélection, vignette de l’indice) sont dessinées par le composant `MapView`, à partir des tracés SVG embarqués : chaque territoire est un `<path>` avec son code. Les cartes que l’on déplace (accueil, Explorer, question « lieu » et ses plein écran) sont dessinées par `MapGL` (MapLibre GL JS).

| Carte | Remplissage des territoires | Contours | Étiquettes |
| --- | --- | --- | --- |
| Accueil | Celle de l’Explorer (même carte) | Comme l’Explorer | Comme l’Explorer |
| Explorer | Couleur de la région ; pays voisins blancs ; mer `--sea` | Départements en blanc, régions en gris ; territoire sélectionné en `--map-selected` | Numéro au-dessus du nom en zoom fort, numéro seul en zoom faible |
| Profil | Couleur du statut (appris, en cours, oublié, pas commencé) | Régions en gris ; région complète en turquoise avec une coche | Aucune |
| Sélection (entraînement, quizz) | Couleur d’accent si coché, gris sinon | Départements en blanc, régions en gris | Aucune |
| Question | En jeu : `--map-land` ; hors jeu : blanc ; sélection : couleur d’accent | Départements en jeu en blanc (0,7) ; départements hors jeu en gris clair (0,7), pour situer la zone dans la France entière ; sélection en accent fort | Aucune : la carte ne donne aucun indice |
| Correction | Bon territoire en vert, territoire touché par erreur en rouge | Comme la question | Aucune |

Comportements :

- **Zoom et déplacement** : pincement, glissement, boutons + et −. Dans l’Explorer, le dézoom s’arrête quand le monde tient en hauteur ; d’est en ouest la carte fait le tour du globe, sans fin. Choisir un territoire dans le tiroir fait sauter la carte à la vue du globe, puis zoomer sur lui, toujours en 2,5 s.
- **Outre-mer** : chaque territoire a sa propre vue à son échelle et une tuile (silhouette, numéro, nom sur bandeau bleu océan). Sur la carte du monde, ils sont entourés et numérotés.
- **Paris et petite couronne** : l’accueil et le profil affichent un encart agrandi (75, 92, 93, 94). Dans une question « lieu » qui les concerne, la carte s’ouvre zoomée sur la zone en jeu.
- **Cadrage d’une question** : la carte s’ouvre cadrée sur l’ensemble des territoires en jeu, avec une marge. Si cet ensemble mêle Hexagone et outre-mer, les tuiles d’outre-mer en jeu s’affichent sous la carte.
- **Cibles tactiles** : un territoire trop petit à l’écran (moins de 24 px) n’est sélectionnable qu’après zoom ; le bouton plein écran reste toujours disponible.
- **Accessibilité** : sur les cartes SVG, chaque `<path>` cliquable porte le nom du territoire. Les cartes `MapGL` sont des canvas : leurs territoires ne sont pas atteignables au clavier, la recherche les donne tous. Dans une question, il porte seulement « territoire », pour ne pas donner la réponse.

## Design system

Le fichier `theme.css` des maquettes est la source unique du style. Il se copie tel quel dans `src/lib/theme.css` ; la planche « Design system » des maquettes le documente.

### Règles

- Aucune couleur, taille de texte, arrondi ou ombre écrit à la main dans un composant : uniquement les variables et les classes du thème.
- **Accent** : rose (`--accent` #FF5D8F) pour l’Entraînement et le reste de l’app, jaune (#FFD166) pour le Quizz via la classe `theme-quizz`. Les composants sont les mêmes dans les deux cas.
- **Fond et cartes** : fond de page `--bg` (#F5F4FA), cartes blanches sans bordure ni ombre. Les éléments de formulaire posés sur une carte prennent la teinte `--field`.
- **Ombres** : réservées aux boutons (principaux, secondaires, icônes, raccourcis). Jamais sur un élément de formulaire. Exceptions : la carte du titre de l’accueil, les tuiles du sélecteur de l’Explorer, et l’ombre de profondeur des popups, tiroirs et messages.
- **Danger** : `--danger` est le rouge des erreurs (#FF5470), identique sur les textes et les boutons. L’icône d’une popup de confirmation garde le rose habituel.
- **Couleurs fonctionnelles** : bleu info pour une réponse déjà donnée ; vert et rouge réservés à la correction ; turquoise, jaune, rose et gris pour les statuts ; bleu océan pour l’outre-mer.
- **Choix exclusif** : sélecteur segmenté jusqu’à 3 options (option active en blanc), liste de radios au-delà. Cases et radios non cochées : fond blanc, contour gris ; cochées : couleur d’accent avec ✓.
- **Champs texte** : fond blanc, bordure d’accent.
- **Typographie** : Nunito, 8 tailles (`--fs-xs` 11 px à `--fs-display` 56 px). La police est embarquée dans l’app, pas chargée depuis Google Fonts.
- **Mise en page** : marge de page de 16 px, espacements de 4, 8, 12, 16 et 24 px, arrondis de 6, 12, 16, 22 et 28 px.

### Composants

| Classe | Composant Svelte | Usage |
| --- | --- | --- |
| `screen`, `header`, `page-title` | `Screen`, `Header` | Cadre d’écran et en-tête (croix ou flèche, titre, action) |
| `btn` + `btn-primary`, `btn-secondary`, `btn-dark`, `btn-danger`, `btn-link` | `Button` | Boutons de 56 px de haut |
| `btn-training`, `btn-quizz` | `Button` | Les deux boutons de mode de l’accueil |
| `btn-icon` (+ `is-sm`, `is-xs`) | `IconButton` | Boutons carrés des en-têtes et des cartes |
| `chip` | `Chip` | Raccourcis (« Tous ») |
| `card`, `card-title`, `section-label`, `hint` | `Card` | Blocs d’information |
| `option` | `Option` | Réponse de QCM |
| `choice-row`, `checkbox`, `radio` | `ChoiceRow` | Ligne à cocher, case ou radio |
| `segmented` | `Segmented` | Choix parmi 2 ou 3 options |
| `input`, `suggest` | `TextInput` | Champ de saisie et puces 2A / 2B |
| `modal`, `sheet`, `scrim`, `toast` | `Modal`, `Sheet`, `Toast` | Popup, tiroir du bas, message temporaire |
| `status-dot`, `status-info`, `status-popover`, `tag` | `StatusInfo`, `Tag` | Statuts et pastille de question |
| `decor` | `Decor` | Formes et confettis des écrans de fin et du défi |

Les mouvements restent discrets : apparition des popups, animation de la correction, remplissage de l’anneau du score. Ils sont coupés quand le système demande de réduire les animations.

## PWA et hors ligne

Après la première visite, l’app fonctionne sans aucune connexion : le service worker met en cache tous les fichiers dès l’installation.

- **Précache** : HTML, JS, CSS, police, `territoires.json`, tracés et les 107 photos. Budget total visé : moins de 6 Mo.
- **Stratégie** : tout est servi depuis le cache. Le réseau ne sert qu’à détecter une nouvelle version.
- **Navigation** : toute URL de l’app, y compris `/q/<code>`, retombe sur la page d’entrée quand elle n’est pas en cache.
- **Manifeste** : nom « Apprendre les Territoires Français », nom court « Territoires », affichage `standalone`, orientation portrait, couleur de thème rose (#FF5D8F), fond #F5F4FA, icônes 192 et 512 px plus une version masquable, d’après la planche 0b.
- **iOS** : icône `apple-touch-icon` et balises de barre d’état. L’écran 0e explique l’ajout à l’écran d’accueil, car Safari ne propose pas d’invite d’installation et peut effacer les données d’un site non installé après quelques jours sans visite.
- **Android** : l’événement `beforeinstallprompt` est capturé ; sur l’écran 0e, « C’est parti ! » déclenche alors l’invite d’installation native avant de continuer.
- **Mise à jour** : `registerType: "prompt"`. Quand une nouvelle version est prête, la ligne « Nouvelle version disponible · Mettre à jour » apparaît dans Réglages, rubrique « À propos », et nulle part ailleurs. Sans action, la nouvelle version s’applique au prochain lancement complet.
- **Aucune notification** : l’app ne demande jamais la permission de notifier.
- **Numéro de version** : affiché en bas des Réglages, injecté au build depuis `package.json`.

## Recherche et saisie approximative

Une même fonction `compare(saisie, attendu)` de `domain/search.ts` sert à la recherche de l’Explorer et à la saisie libre.

1. **Normalisation** : minuscules, suppression des accents, tirets et apostrophes remplacés par des espaces, espaces multiples réduits, « saint » et « st » confondus.
2. **Tolérance** : distance de Levenshtein d’au plus 1 jusqu’à 8 lettres, d’au plus 2 au-delà. Aucune tolérance pour les numéros.
3. **Ambiguïté** : si la saisie est aussi proche d’un autre territoire que du bon, la réponse est fausse.

Saisie libre :

- La réponse acceptée s’affiche sous sa forme correcte, sans signaler la faute de frappe.
- Numéro : `1` vaut `01` ; `2a` vaut `2A`.
- Nom ou préfecture : le clavier texte s’ouvre, sans correction automatique ni majuscule forcée.

Recherche (1e) :

- Elle porte sur le numéro, le nom et le chef-lieu, dès le premier caractère.
- Ordre des résultats : numéro exact, puis début du nom, début du chef-lieu, texte contenu, enfin correspondances approximatives. Huit résultats au plus.
- Exemple des maquettes : « Rh » propose 69 Rhône, 13 Bouches-du-Rhône, 67 Bas-Rhin, 68 Haut-Rhin.

## Tests et déploiement

Tests unitaires (Vitest), sur `domain/` :

- Transitions de statut : 3 bonnes réponses, erreur en cours, oubli, retour à « appris » après 2 bonnes réponses.
- Niveaux : chaque palier de 10, et le compteur qui ne baisse pas après un oubli.
- Composition d’une session : priorités, lots, seuil de déblocage, pas deux fois le même territoire de suite.
- Quizz : un même code produit exactement les mêmes questions ; encodage puis décodage sans perte ; codes invalides rejetés.
- Recherche et saisie : accents, tirets, fautes tolérées, ambiguïtés, 2A et 2B.
- Données : 107 territoires, tous les champs remplis, chaque code présent dans les tracés.

Tests de parcours (Playwright, téléphone 390 × 844) :

- Onboarding complet, puis première session jusqu’aux résultats.
- Session interrompue puis reprise.
- Création d’un quizz, ouverture du lien dans un contexte vierge, fin du quizz.
- Export, réinitialisation, import : la progression est retrouvée.
- Hors ligne : après une première visite, toute l’app fonctionne réseau coupé, lien de quizz compris.

Déploiement :

- Un workflow GitHub Actions lance, à chaque push sur `main`, la vérification des types, les tests, le build, puis la publication sur GitHub Pages.
- Le fichier `static/CNAME` contient `apprendre-les-territoires-francais.hcaz.fr` ; un enregistrement DNS CNAME pointe ce sous-domaine vers GitHub Pages, avec HTTPS forcé.
- Le site est servi à la racine du domaine : pas de chemin de base à configurer.
- `npm run data` et `npm run maps` se lancent à la main ; leurs sorties sont relues puis versionnées.

## Hors périmètre et choix validés

Hors périmètre de cette version :

- Mode sombre.
- Rappel quotidien et notifications.
- Succès et badges.
- Partage ou comparaison des scores.
- Compte utilisateur et synchronisation entre appareils (l’export et l’import en tiennent lieu).
- Autres langues que le français.

Choix faits dans ce document et validés par Henri le 19 décembre 2026 :

- **Longueur du lien de quizz.** Le code des maquettes (`7F3K9A`) est illustratif : sans serveur, le lien doit contenir la sélection, les paramètres et la graine, soit 14 à 41 chiffres hexadécimaux selon la sélection.
- **Liste « Chef-lieu ».** Cinq territoires ici. La note des maquettes y ajoute Saint-Pierre-et-Miquelon, qui a pourtant une préfecture à Saint-Pierre.
- **Mode Auto.** Passage du QCM à la saisie libre après 2 bonnes réponses d’affilée.
- **Erreur en cours d’apprentissage.** Elle remet la série à zéro.
- **Priorités d’une session.** Oubliés, révisions dues, en cours, nouveaux, puis déjà appris.
- **Compteur du profil.** « 19 / 107 » compte les territoires appris au moins une fois, même si l’un d’eux est passé en « oublié » depuis.
- **Cartes bleues d’une question.** Elles montrent les réponses déjà données sur l’écran, en attente de correction.
- **Gris des cartes de question.** `--map-land` vaut #E6E3EF ; à comparer à l’œil avec la planche 4d.
- **Prénom absent du lien.** Titre de repli « On vous défie ! ».
