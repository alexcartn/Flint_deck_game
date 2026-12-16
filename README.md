# Le Cœur de Flint

Un roguelike de deck-building inspiré du scénario de jeu de rôle « Le Cœur de Flint » : une course au trésor à voiles solaires à travers la galaxie d'Andromède.

Prototype jouable : Acte I, de la cale de l'Aurelia jusqu'à Rouille-Basse.

## Jouer

Le jeu est en HTML, CSS et JavaScript pur, sans compilation. Il suffit de servir le dossier :

```bash
python3 -m http.server 8000
```

puis d'ouvrir http://localhost:8000. Sur GitHub Pages, il tourne tel quel depuis la racine de la branche `master`.

En combat, on fait glisser les cartes comme dans Slay the Spire : une attaque se tire vers l'ennemi visé (une flèche de visée apparaît), une parade ou une manœuvre se lâche au-dessus de la ligne de jeu. Le clic fonctionne aussi.

Sur téléphone, le jeu se joue à l'horizontale, comme Slay the Spire mobile : tout le combat tient sur un écran, on appuie sur une carte pour la lire en grand et on la fait glisser pour la jouer. En lançant une partie, le jeu passe en plein écran et se verrouille en paysage quand le navigateur l'accepte (Android) ; sinon un écran invite à tourner le téléphone.

Au bureau, survoler l'intention d'un ennemi (au-dessus de son avis de recherche) détaille son prochain coup.

Raccourcis : touches 1 à 9 pour jouer une carte, E pour finir le tour, Échap pour annuler une cible.

Le son est entièrement synthétisé dans le navigateur (aucun fichier audio) : ambiance de vide et de coque qui grince, coups, parades, dés, pièces, cartes. Le bouton haut-parleur le coupe.

## Les règles en bref

- Le deck, c'est l'équipage. Chaque carte appartient à un pirate de la Veuve Rouge (Sunny, Gorrath, Kiri'Vex, Rosso). Si un pirate tombe, ses cartes deviennent injouables jusqu'à la fin du combat. Après le combat, on ne laisse personne derrière : il se relève avec 20 % de ses PV.
- Deux types de combat. Sur le pont, les ennemis visent un pirate précis (marqué « visé ») et la Garde protège tout l'équipage. En combat naval, tout frappe la Coque de la Veuve Rouge, et la Garde la protège aussi. Quelques cartes changent d'effet en mer (réparer la Coque, par exemple) : elles l'indiquent.
- 3 Ordres par tour pour jouer ses cartes.
- Les Jets : certaines cartes et rencontres lancent 1d20 + la statistique du pirate. Atteindre le chiffre indiqué, c'est réussi. Un 20 réussit toujours, un 1 rate toujours.
- La Cohésion (5 points) : partages injustes et trahisons la font baisser, les bonnes décisions la remontent. À 4 ou plus, une carte de plus au premier tour. À 1 ou moins, un Ordre de moins au premier tour. À 0, mutinerie.
- Le fragment du Cœur : une fois par combat, le Saut pioche 2 cartes et donne 1 Ordre. Mais chaque Saut agrandit la Cicatrice, et tous les 2 points de Cicatrice, les ennemis gagnent 1 Hardiesse.

## Équilibrage

Les chiffres sont réglés par simulation : un bot joue des centaines de combats et de courses complètes (deck de départ, puis une récompense par victoire, un mouillage avant la fin). Cibles actuelles, pour ce bot qui lit parfaitement les intentions ennemies :

- combats normaux : 4 à 16 PV d'équipage perdus, ou 5 à 13 de Coque ;
- élites : environ un tiers des PV de l'équipage, ou 30 de Coque ;
- boss Corbel avec le seul deck de départ : environ une chance sur deux ;
- course complète : environ 70 % de victoires pour le bot, donc moins pour un joueur qui découvre le jeu.

## Organisation du code

- `js/data.js` : pirates, cartes, ennemis, rencontres, trésors. On équilibre ici.
- `js/events.js` : les événements narratifs et leurs choix.
- `js/engine.js` : le moteur de combat (aucun accès au DOM).
- `js/main.js` : la boucle de partie, la carte, les écrans, le glisser-déposer et l'interface.
- `js/morph.js` : le rendu incrémental. Chaque action ne met à jour que ce qui change dans la page, sans redessiner les fonds ni les portraits.
- `js/audio.js` : les sons synthétisés (Web Audio) et l'ambiance.
- `js/art.js` : le cadrage de l'illustration de chaque carte dans les images du guide.
- `js/sky.js` : le ciel étoilé animé.
- `css/style.css` : la direction visuelle (livre de bord, parchemin, registre de la Compagnie).
- `assets/img/` : illustrations extraites du guide du scénario. `assets/img/foes/` contient les portraits des ennemis, recadrés dans ces mêmes scènes.

Ajouter une carte : une entrée dans `CARDS` avec un `owner`, un `cost`, une `rarity` et ses effets `pont` et `naval`. Elle apparaît automatiquement dans les récompenses et chez les marchands.

Pour tester une graine précise : `?seed=42` dans l'URL. La console expose `window.flint` (état de la partie, `flint.fight('boss')`, `flint.event('tempete')`, `flint.shop()`).

## Suite prévue

- Acte II : Phare de Kareth, Relais des Pendus, Gueule d'Ébène, Bazar des Mille Voiles (deuxième fragment, Barbara).
- Acte III : Brume des Murmures ou Éruption du pulsar, puis le Cimetière et la Grande Marée.
- Les cinq fins du scénario selon la Cicatrice et la Cohésion.
