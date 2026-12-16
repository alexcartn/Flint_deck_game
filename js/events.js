// Le Cœur de Flint : événements de l'Acte I.
// Chaque choix reçoit « g », l'API du jeu : g.run, g.roll(stat, dc, pirate), g.gold(n), g.cohesion(n),
// g.hull(n), g.healAll(n), g.addCard(id), g.relic(id), g.randomCard(), et renvoie { text, next }.
// next : 'map' | 'shop' | 'boss' | { combat } | { event } | { ending }.

import { ENCOUNTERS, RUMEURS } from './data.js';

export const EVENTS = {
  prologue: {
    kicker: 'Acte I · Prologue', title: 'La cale de la Veuve Rouge', img: 'cale',
    body: [
      'La cale de la Veuve Rouge sent le fer, l\'huile chaude et la poussière de comètes. Au-dessus de vos têtes, la coque craque doucement, comme un vieux navire qui se remet d\'une longue nuit.',
      'Il y a trois jours, vous avez abordé l\'Aurelia, un cargo marchand trop lourd et trop fier. Lingots, bobines de soie stellaire, pièces de la Compagnie qui tintent entre vos doigts.',
      'Vous êtes en train de tout compter, à la lueur d\'une lanterne qui grésille. C\'est le moment de partager le butin.',
    ],
    choices: [
      {
        label: 'Parts égales pour tous', detail: 'Le Code des pirates. +40 doublons, Cohésion +1.',
        act: (g) => { g.gold(40); g.cohesion(1); return { text: 'Sunny compte quatre piles égales. Rosso hoche la tête, Gorrath ne dit rien, mais il sourit. Kiri\'Vex range sa part sans un mot.', next: { event: 'fragment' } }; },
      },
      {
        label: 'Double part au capitaine', detail: '+90 doublons, Cohésion −1.',
        act: (g) => { g.gold(90); g.cohesion(-1); return { text: '« C\'est mon navire, mes risques. » Rosso grince des dents. Le silence qui suit pèse plus lourd que l\'or.', next: { event: 'fragment' } }; },
      },
    ],
  },

  fragment: {
    kicker: 'Acte I · Prologue', title: 'Quelque chose de tiède', img: 'cale',
    body: [
      'Au fond d\'une caisse scellée de papiers de douane, vos doigts se referment sur quelque chose de tiède.',
      'Un éclat de cristal rouge, qui pulse faiblement. Tourné dans la main, il luit plus fort dans une direction précise. Les papiers indiquent qu\'il était expédié discrètement vers un acheteur de la Compagnie.',
      'Là-haut, des pas. Les gardes de l\'Aurelia, enfermés dans la soute arrière, ont forcé leur porte.',
    ],
    choices: [
      {
        label: 'Examiner l\'éclat avant tout', detail: 'Jet de Savoir de Rosso, seuil 15. Puis combat.',
        act: (g) => {
          const r = g.roll('savoir', 15, 'rosso');
          g.relic('fragment');
          if (r.outcome === 'ok' || r.outcome === 'crit') {
            g.cohesion(1);
            return { text: 'Rosso siffle. « C\'est pas un caillou, ça. C\'est un morceau de quelque chose de bien plus gros. » Tout l\'équipage se penche sur l\'éclat. Puis la porte de la cale vole en éclats.', next: { combat: ENCOUNTERS.prologue } };
          }
          return { text: 'Rosso le tourne, le retourne, le mord. « Du verre chaud ? » Pas le temps d\'en savoir plus : la porte de la cale vole en éclats.', next: { combat: ENCOUNTERS.prologue } };
        },
      },
      {
        label: 'Empocher l\'éclat et prendre les armes', detail: 'Combat contre les gardes de l\'Aurelia.',
        act: (g) => { g.relic('fragment'); return { text: 'Sunny glisse l\'éclat dans sa poche, dégaine le revolver de son ancien régiment. « Relax les gars. J\'ai un plan. »', next: { combat: ENCOUNTERS.prologue } }; },
      },
    ],
  },

  detresse: {
    kicker: 'Rencontre en route', title: 'Un navire en détresse', img: 'cimetiere',
    body: [
      'Un galion à la dérive, voiles solaires en lambeaux, lanternes de détresse allumées. Sur le pont, personne. Ou personne qu\'on voie.',
      'Un vrai naufrage, ou un piège de pilleurs ?',
    ],
    choices: [
      {
        label: 'Observer avant d\'aborder', detail: 'Jet de Flair de Gorrath, seuil 12.',
        act: (g) => {
          const r = g.roll('flair', 12, 'gorrath');
          if (r.outcome === 'ok' || r.outcome === 'crit') {
            g.gold(35);
            return { text: 'Gorrath repère les reflets de lames derrière le bastingage. Vous abordez par la poupe et surprenez les pillards endormis sur leur butin. +35 doublons, sans un coup de feu.', next: 'map' };
          }
          return { text: 'Rien ne bouge. Vous abordez. Puis le bastingage se hérisse de haches.', next: { combat: ENCOUNTERS.pont[1] } };
        },
      },
      {
        label: 'Aborder sans attendre', detail: 'Peut-être du butin. Peut-être un combat.',
        act: (g) => {
          if (g.chance(0.5)) { g.gold(55); g.cohesion(1); return { text: 'Un vrai naufrage. Trois survivants vous remercient en vous laissant ce qui reste de leur cargaison. +55 doublons. L\'équipage se sent du bon côté de l\'histoire.', next: 'map' }; }
          return { text: 'Les « naufragés » sortent les tromblons.', next: { combat: ENCOUNTERS.pont[1] } };
        },
      },
      { label: 'Passer son chemin', detail: 'Rien ne se passe.', act: () => ({ text: 'Le galion s\'éloigne dans votre sillage, lanternes toujours allumées.', next: 'map' }) },
    ],
  },

  tempete: {
    kicker: 'Rencontre en route', title: 'Tempête magnétique', img: 'phare',
    body: [
      'Les instruments deviennent fous. Des éclairs violets zèbrent le vide et les voiles solaires claquent comme des fouets.',
      'Kiri\'Vex serre la barre. « Je peux passer. Ou on fait le tour, et on perd deux jours. »',
    ],
    choices: [
      {
        label: 'Passer en force', detail: 'Jet de Réflexes de Kiri\'Vex, seuil 15. Échec : −10 Coque.',
        act: (g) => {
          const r = g.roll('reflexes', 15, 'kirivex');
          if (r.outcome === 'crit') { g.addCard('pilotage'); return { text: 'Kiri\'Vex trouve l\'œil de la tempête et vous y glisse comme une aiguille. L\'équipage en parlera longtemps. Nouvelle carte : Pilotage serré.', next: 'map' }; }
          if (r.outcome === 'ok') { g.gold(20); return { text: 'Vous ressortez de l\'autre côté, roussis mais entiers. Un cargo moins chanceux a semé sa cargaison derrière lui. +20 doublons.', next: 'map' }; }
          g.hull(-10);
          return { text: 'Un éclair arrache une vergue. La Veuve Rouge passe, en boitant. −10 Coque.', next: 'map' };
        },
      },
      {
        label: 'Réparer les voiles à l\'abri', detail: 'Jet de Savoir de Rosso, seuil 12. Réussite : +12 Coque.',
        act: (g) => {
          const r = g.roll('savoir', 12, 'rosso');
          if (r.outcome === 'ok' || r.outcome === 'crit') { g.hull(12); return { text: 'Rosso profite de l\'attente pour reprendre tout le bordage. « Elle n\'a jamais été aussi belle. » +12 Coque.', next: 'map' }; }
          g.cohesion(-1);
          return { text: 'Deux jours à tourner en rond. Les esprits s\'échauffent. Cohésion −1.', next: 'map' };
        },
      },
    ],
  },

  rumeurs: {
    kicker: 'Rencontre en route', title: 'Le marchand de rumeurs', img: 'relais',
    body: [
      'Une chaloupe chargée de bric-à-brac se cale contre votre coque. Son propriétaire, un vieil homme aux yeux de verre, vend des rumeurs sur Flint. Vraies ou fausses, à vous de voir.',
    ],
    choices: [
      {
        label: 'Acheter une rumeur', detail: '−15 doublons. Cohésion +1 : l\'équipage adore les histoires.', req: (run) => run.gold >= 15,
        act: (g) => { g.gold(-15); g.cohesion(1); return { text: `Il se penche et murmure : ${g.rumeur()} Toute la soirée, l'équipage en débat autour du rhum.`, next: 'map' }; },
      },
      {
        label: 'Le faire parler gratuitement', detail: 'Jet de Verve de Sunny, seuil 12.',
        act: (g) => {
          const r = g.roll('verve', 12, 'sunny');
          if (r.outcome === 'ok' || r.outcome === 'crit') { const id = g.randomCard(); return { text: `Sunny le fait rire, puis boire, puis parler. ${g.rumeur()} Il repart en laissant une babiole qui donne une idée à l'équipage. Nouvelle carte : ${g.cardName(id)}.`, next: 'map' }; }
          return { text: 'Le vieil homme ne mord pas. « Les rumeurs, ça se paie, capitaine. » Il repart.', next: 'map' };
        },
      },
      { label: 'Le renvoyer', detail: 'Rien ne se passe.', act: () => ({ text: 'La chaloupe s\'éloigne, lanterne oscillante.', next: 'map' }) },
    ],
  },

  clandestin: {
    kicker: 'Rencontre en route', title: 'Un passager clandestin', img: 'cale',
    body: [
      'Kiri\'Vex le traîne hors de la cale par le col : un gamin maigre, couvert de poussière de comète, qui jure qu\'il sait tout faire.',
      'Les papiers de l\'Aurelia parlaient d\'une prime pour tout témoin. La Compagnie paierait bien.',
    ],
    choices: [
      { label: 'L\'engager comme mousse', detail: 'Nouvelle carte au hasard. Cohésion +1.', act: (g) => { const id = g.randomCard(); g.cohesion(1); return { text: `Il s'appelle Tibbs, et il sait effectivement faire beaucoup de choses. Nouvelle carte : ${g.cardName(id)}.`, next: 'map' }; } },
      { label: 'Le livrer à la Compagnie', detail: '+60 doublons. Cohésion −2.', act: (g) => { g.gold(60); g.cohesion(-2); return { text: 'La prime tombe. Rosso ne vous adresse plus la parole jusqu\'au soir. « On ne vend pas les gens, capitaine. »', next: 'map' }; } },
      { label: 'Le débarquer au prochain port', detail: 'Rien ne se passe.', act: () => ({ text: 'Il descend sans un merci, et vous vole une pomme au passage.', next: 'map' }) },
    ],
  },

  dispute: {
    kicker: 'Rencontre en route', title: 'Dispute à bord', img: 'cale',
    body: [
      'Rosso accuse Gorrath d\'avoir déplacé ses outils. Gorrath accuse Rosso d\'avoir « emprunté » sa ration de rhum. Puis tout le monde parle du Cœur, et de qui devrait le garder.',
      'Tout l\'équipage se tourne vers son capitaine.',
    ],
    choices: [
      {
        label: 'Trancher avec un discours', detail: 'Jet de Verve de Sunny, seuil 15. Réussite : Cohésion +1. Échec : Cohésion −1.',
        act: (g) => {
          const r = g.roll('verve', 15, 'sunny');
          if (r.outcome === 'ok' || r.outcome === 'crit') { g.cohesion(1); return { text: '« On ne trahit pas, on ne laisse personne derrière, on partage. C\'est tout. » Les deux finissent par trinquer.', next: 'map' }; }
          g.cohesion(-1);
          return { text: 'Le discours tombe à plat. Gorrath retourne à son quart sans un mot.', next: 'map' };
        },
      },
      { label: 'Racheter la paix', detail: '−25 doublons. Cohésion +1.', req: (run) => run.gold >= 25, act: (g) => { g.gold(-25); g.cohesion(1); return { text: 'Une tournée de rhum de Plutonium pour tout le monde. Les rancunes fondent.', next: 'map' }; } },
      { label: 'Les laisser régler ça', detail: 'Cohésion −1. Rosso et Gorrath perdent 4 PV.', act: (g) => { g.cohesion(-1); g.hurt('rosso', 4); g.hurt('gorrath', 4); return { text: 'Ça se règle au poing, sur le pont. Personne ne gagne vraiment.', next: 'map' }; } },
    ],
  },

  rouillebasse: {
    kicker: 'Acte I · Le port de départ', title: 'Rouille-Basse', img: 'rouille-basse',
    body: [
      'Un astéroïde mort, évidé de l\'intérieur par des générations de mineurs, puis colonisé par ceux qui n\'avaient plus de place ailleurs. Ses ruelles sont coiffées de cloches de verre pressurisées où l\'air sent le fer chaud, l\'huile et le rhum bon marché.',
      'Ici, personne ne pose de question sur la provenance de votre butin. Mais des regards se tournent vers l\'équipage : quelqu\'un a vu le fragment luire.',
    ],
    choices: [
      { label: 'Aller au marché', detail: 'Cartes, trésors et réparations.', act: () => ({ text: null, next: 'shop' }) },
      { label: 'Accepter le rendez-vous de Barbara', detail: 'Une capitaine veut vous parler.', req: (run) => !run.flags.barbara, act: () => ({ text: null, next: { event: 'barbara' } }) },
      { label: 'Lever l\'ancre', detail: 'Quitter Rouille-Basse par les ruelles du port.', act: () => ({ text: 'Vous coupez par les ruelles pour rejoindre la Veuve Rouge. Trop calme. Beaucoup trop calme.', next: 'boss' }) },
    ],
  },

  barbara: {
    kicker: 'Acte I · Rouille-Basse', title: 'La Capitaine Barbara', img: 'relais',
    body: [
      'Grande, élégante, une longue cicatrice qui lui barre la gorge et un rire qu\'on entend d\'un bout à l\'autre du Singe Étoilé. La capitaine de la Vipère d\'Ambre pose une bourse lourde sur la table.',
      '« Je ne vais pas vous mentir : je veux ce petit caillou tiède. Trois cents doublons. C\'est plus que ce que vous verrez dans toute votre vie. »',
    ],
    choices: [
      {
        label: 'Vendre le fragment', detail: '+300 doublons. Ta course s\'arrête ici.',
        act: (g) => { g.run.flags.barbara = 'vendu'; return { text: 'Barbara sourit, empoche l\'éclat, et disparaît dans la foule. Le fragment ne vous brûle plus la poche. Il ne vous mènera plus nulle part non plus.', next: { ending: 'vendu' } }; },
      },
      {
        label: 'Refuser poliment', detail: 'Barbara devient ta rivale.',
        act: (g) => { g.run.flags.barbara = 'rivale'; g.cohesion(1); return { text: '« Dommage. » Elle se lève, sans colère. « Alors on se reverra au bout de la carte. » L\'équipage serre les rangs derrière son capitaine.', next: { event: 'rouillebasse' } }; },
      },
      {
        label: 'Faire monter les enchères', detail: 'Jet de Verve de Sunny, seuil 15.',
        act: (g) => {
          const r = g.roll('verve', 15, 'sunny');
          g.run.flags.barbara = 'rivale';
          if (r.outcome === 'ok' || r.outcome === 'crit') { g.gold(50); return { text: 'Sunny fait durer, bluffe, rit plus fort qu\'elle. Barbara finit par payer cinquante doublons « juste pour le spectacle », sans obtenir l\'éclat. +50 doublons. Elle ne l\'oubliera pas.', next: { event: 'rouillebasse' } }; }
          return { text: 'Barbara éclate de rire et ramasse sa bourse. « Vous ne savez pas ce que vous avez entre les mains. Moi si. »', next: { event: 'rouillebasse' } };
        },
      },
    ],
  },
};

export const ROAD_EVENTS = ['detresse', 'tempete', 'rumeurs', 'clandestin', 'dispute'];
export { RUMEURS };
