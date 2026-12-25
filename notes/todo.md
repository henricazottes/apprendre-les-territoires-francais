# À faire

Points repris de la note sur la fluidité de la carte (`notes/closed/fluidite-carte.md`) :

- La carte des questions « Où est-il ? » est restée en SVG. À éprouver sur le S10e : si elle
  saccade encore, la passer elle aussi sur `MapGL`.
- `env(safe-area-inset-bottom)` vaut environ 60 px sur le S10e (Chrome y compte la barre de
  navigation Android). L'onglet « Territoires » d'Explorer a été corrigé ; six autres fichiers
  utilisent encore cette valeur comme marge basse (feuilles, boutons du bas, tiroir ouvert).
- L'onboarding se termine maintenant sur l'écran principal, et le premier lancement garde
  l'écran d'accueil avec un bouton « Démarrer » : deux écarts voulus par rapport à
  `docs/specification.md`, qui n'a pas été modifiée.


# À faire maintenant

- Dans un entrainement/quizz, ajouter les délimitations des départements qui ne font pas encore débloqués quand il faut choisir le lieu sur la carte. Actuellement seuls les départements débloqués sont détourés. Ajouter uniquement les contours, laisser blanc les départements pas encore débloqués
- Dans un entrainement/quizz, quand on valide une page de questions avec le bouton valider en bas, l'affichage des bonnes ou mauvaises réponses repasse les questions en pointillés au lieu de les garder dans leur état précédent (bleu pour les questions répondues notamment)
- Pendant un entrainement/quizz, ajouter la possibilité d'aggrandir la carte pour les questions qui demandent une information à partir du lieu. Le département et sa vue dézoomée ne suffit pas, c'est parfois encore trop petit Ajouter le bouton "agrandir" qui ferait comme pour les questions où on doit sélectionner un territoire, c'est à dire afficher la carte en plus grand et navigable
- Retirer le bouton "valider" à côté des inputs texte et chiffres. Pour passer à la question suivante on doit juste cliquer sur la question suivante. Le bouton "valider" ou "envoyer" du clavier fait passer automatiquement à la question suivante