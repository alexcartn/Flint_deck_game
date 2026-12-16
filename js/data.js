// Le Cœur de Flint : données du jeu (Acte I).
// Tout le contenu jouable vit ici : on peut l'équilibrer sans toucher au moteur.

export const STATS = {
  poigne: 'Poigne', reflexes: 'Réflexes', verve: 'Verve',
  malice: 'Malice', savoir: 'Savoir', flair: 'Flair',
};

// Les quatre pirates de la Veuve Rouge (pages 21-22 du guide).
export const PIRATES = {
  sunny: {
    id: 'sunny', name: 'Sunny Parma', short: 'Sunny', role: 'Capitaine',
    img: 'assets/img/sunny.jpg', hp: 30,
    stats: { poigne: 1, reflexes: 2, verve: 4, malice: 2, savoir: 0, flair: 1 },
    quote: '« Relax les gars, j\'ai un plan… En fait, c\'est juste une idée. »',
  },
  gorrath: {
    id: 'gorrath', name: 'Gorrath', short: 'Gorrath', role: 'Second',
    img: 'assets/img/gorrath.jpg', hp: 44,
    stats: { poigne: 3, reflexes: 2, verve: 1, malice: 0, savoir: 1, flair: 3 },
    quote: '« On juge un guerrier à ce qu\'il protège. »',
  },
  kirivex: {
    id: 'kirivex', name: 'Kiri\'Vex', short: 'Kiri\'Vex', role: 'Pilote',
    img: 'assets/img/kirivex.jpg', hp: 28,
    stats: { poigne: 1, reflexes: 3, verve: 2, malice: 3, savoir: 0, flair: 1 },
    quote: '« Le bruit trahit. Le silence, lui, ne ment jamais. »',
  },
  rosso: {
    id: 'rosso', name: 'Rosso', short: 'Rosso', role: 'Charpentier',
    img: 'assets/img/rosso.jpg', hp: 34,
    stats: { poigne: 3, reflexes: 2, verve: 1, malice: 3, savoir: 1, flair: 0 },
    quote: '« Mais j\'ai rien fait, je le jure ! »',
  },
};
export const CREW_ORDER = ['sunny', 'gorrath', 'kirivex', 'rosso'];

// Statuts. « exp » = expire d'une unité à la fin du tour de celui qui le porte.
export const STATUSES = {
  hardiesse: { name: 'Hardiesse', desc: '+X dégâts sur chaque coup.', good: true },
  ruse: { name: 'Ruse', desc: 'La prochaine attaque inflige +X dégâts, puis la Ruse est dépensée.', good: true },
  expose: { name: 'Exposé', desc: 'Subit 50 % de dégâts en plus. Diminue chaque tour.', exp: true },
  ebranle: { name: 'Ébranlé', desc: 'Inflige 25 % de dégâts en moins. Diminue chaque tour.', exp: true },
  feu: { name: 'Feu', desc: 'Perd X PV au début de son tour, puis X diminue de 1.' },
  peau: { name: 'Peau de roche', desc: 'Gagne X Garde au début de chaque tour.', good: true },
  provoc: { name: 'Provocation', desc: 'Gorrath attire toutes les attaques ce tour.', good: true },
};

/*
  Cartes. Chaque carte appartient à un pirate et possède un effet « pont » et un effet « naval ».
  Si « naval » est absent, l'effet de pont s'applique aussi en mer.
  Opérations : dmg{n,hits,all}, block{n}, draw{n}, orders{n}, apply{s,n,to:'target'|'all'|'self'},
  heal{n,who:'owner'|'all'}, repair{n}, gold{n}, cohesion{n}, taunt, power{s,n},
  roll{stat,dc,ok,crit,fail,fumble}, dmgStanding{n}, dmgBlock, bonusHurt{n}, drawIfCohesion{min,n}.
*/
export const CARDS = {
  // ---- Sunny : la Verve, les ordres, l'équipage ----
  revolver: {
    name: 'Revolver du régiment', owner: 'sunny', cost: 1, type: 'Attaque', rarity: 'base',
    pont: { text: 'Inflige 6 dégâts.', fx: [{ op: 'dmg', n: 6 }] },
    naval: { text: 'Feu à volonté : 5 dégâts.', fx: [{ op: 'dmg', n: 5 }] },
  },
  plan: {
    name: 'J\'ai un plan', owner: 'sunny', cost: 1, type: 'Manœuvre', rarity: 'base',
    pont: { text: 'Gagne 4 Garde. Pioche 1 carte.', fx: [{ op: 'block', n: 4 }, { op: 'draw', n: 1 }] },
    naval: { text: 'Gagne 4 Bordage. Pioche 1 carte.', fx: [{ op: 'block', n: 4 }, { op: 'draw', n: 1 }] },
  },
  baratin: {
    name: 'Baratin', owner: 'sunny', cost: 0, type: 'Jet', rarity: 'base',
    pont: {
      text: 'Jet de Verve 12. Réussite : Ébranlé 2. Éclat : aussi Exposé 2. Catastrophe : équipage Exposé 1.',
      fx: [{ op: 'roll', stat: 'verve', dc: 12,
        ok: [{ op: 'apply', s: 'ebranle', n: 2, to: 'target' }],
        crit: [{ op: 'apply', s: 'expose', n: 2, to: 'target' }],
        fumble: [{ op: 'apply', s: 'expose', n: 1, to: 'self' }] }],
    },
  },
  bordee: {
    name: 'Ordre de bordée', owner: 'sunny', cost: 1, type: 'Attaque', rarity: 'commune',
    pont: { text: '3 dégâts par pirate encore debout.', fx: [{ op: 'dmgStanding', n: 3 }] },
    naval: { text: 'Bordée : 3 dégâts par pirate encore debout.', fx: [{ op: 'dmgStanding', n: 3 }] },
  },
  partage: {
    name: 'Partage équitable', owner: 'sunny', cost: 1, type: 'Manœuvre', rarity: 'commune',
    pont: { text: 'Gagne 7 Garde. Si la Cohésion est de 4 ou plus, pioche 2 cartes.', fx: [{ op: 'block', n: 7 }, { op: 'drawIfCohesion', min: 4, n: 2 }] },
    naval: { text: 'Gagne 7 Bordage. Si la Cohésion est de 4 ou plus, pioche 2 cartes.', fx: [{ op: 'block', n: 7 }, { op: 'drawIfCohesion', min: 4, n: 2 }] },
  },
  rallier: {
    name: 'Rallier les troupes', owner: 'sunny', cost: 2, type: 'Pouvoir', rarity: 'rare', exhaust: true,
    pont: { text: 'Hardiesse 2 pour tout le combat. Gagne 1 Ordre.', fx: [{ op: 'power', s: 'hardiesse', n: 2 }, { op: 'orders', n: 1 }] },
  },
  defi: {
    name: 'Défi au capitaine adverse', owner: 'sunny', cost: 1, type: 'Jet', rarity: 'commune',
    pont: {
      text: 'Jet de Verve 15. Réussite : 12 dégâts. Éclat : +2 Ordres. Échec : 4 dégâts.',
      fx: [{ op: 'roll', stat: 'verve', dc: 15,
        ok: [{ op: 'dmg', n: 12 }], crit: [{ op: 'orders', n: 2 }], fail: [{ op: 'dmg', n: 4 }] }],
    },
    naval: {
      text: 'Jet de Verve 15. Réussite : 12 dégâts. Éclat : +2 Ordres. Échec : 4 dégâts.',
      fx: [{ op: 'roll', stat: 'verve', dc: 15,
        ok: [{ op: 'dmg', n: 12 }], crit: [{ op: 'orders', n: 2 }], fail: [{ op: 'dmg', n: 4 }] }],
    },
  },

  // ---- Gorrath : la Poigne, protéger ----
  masse: {
    name: 'Masse magnétique', owner: 'gorrath', cost: 1, type: 'Attaque', rarity: 'base',
    pont: { text: 'Inflige 8 dégâts.', fx: [{ op: 'dmg', n: 8 }] },
    naval: { text: 'Coup de bélier : 7 dégâts.', fx: [{ op: 'dmg', n: 7 }] },
  },
  bouclier: {
    name: 'Bouclier d\'avant-bras', owner: 'gorrath', cost: 1, type: 'Parade', rarity: 'base',
    pont: { text: 'Gagne 6 Garde. Provocation : Gorrath attire les attaques.', fx: [{ op: 'block', n: 6 }, { op: 'taunt' }] },
    naval: { text: 'Renfort de coque : gagne 7 Bordage.', fx: [{ op: 'block', n: 7 }] },
  },
  charge: {
    name: 'Charge du Lithien', owner: 'gorrath', cost: 2, type: 'Attaque', rarity: 'commune',
    pont: { text: 'Inflige 14 dégâts. Exposé 1.', fx: [{ op: 'dmg', n: 14 }, { op: 'apply', s: 'expose', n: 1, to: 'target' }] },
    naval: { text: 'Éperonnage : 14 dégâts. Exposé 1.', fx: [{ op: 'dmg', n: 14 }, { op: 'apply', s: 'expose', n: 1, to: 'target' }] },
  },
  inebranlable: {
    name: 'Inébranlable', owner: 'gorrath', cost: 1, type: 'Parade', rarity: 'commune',
    pont: { text: 'Gagne 10 Garde. Provocation.', fx: [{ op: 'block', n: 10 }, { op: 'taunt' }] },
    naval: { text: 'Gagne 10 Bordage.', fx: [{ op: 'block', n: 10 }] },
  },
  peauderoche: {
    name: 'Peau de roche', owner: 'gorrath', cost: 1, type: 'Pouvoir', rarity: 'rare', exhaust: true,
    pont: { text: 'Au début de chaque tour, gagne 3 Garde.', fx: [{ op: 'power', s: 'peau', n: 3 }] },
    naval: { text: 'Au début de chaque tour, gagne 3 Bordage.', fx: [{ op: 'power', s: 'peau', n: 3 }] },
  },
  fracas: {
    name: 'Fracas', owner: 'gorrath', cost: 1, type: 'Attaque', rarity: 'commune',
    pont: { text: 'Inflige autant de dégâts que ta Garde actuelle.', fx: [{ op: 'dmgBlock' }] },
    naval: { text: 'Inflige autant de dégâts que ton Bordage actuel.', fx: [{ op: 'dmgBlock' }] },
  },

  // ---- Kiri'Vex : les Réflexes, la Malice, le pilotage ----
  dagues: {
    name: 'Dagues jumelles', owner: 'kirivex', cost: 1, type: 'Attaque', rarity: 'base',
    pont: { text: 'Inflige 3 dégâts deux fois.', fx: [{ op: 'dmg', n: 3, hits: 2 }] },
    naval: { text: 'Tir de la hune : 3 dégâts deux fois.', fx: [{ op: 'dmg', n: 3, hits: 2 }] },
  },
  ombre: {
    name: 'Dans l\'ombre', owner: 'kirivex', cost: 1, type: 'Parade', rarity: 'base',
    pont: { text: 'Gagne 5 Garde. Ruse 3.', fx: [{ op: 'block', n: 5 }, { op: 'apply', s: 'ruse', n: 3, to: 'self' }] },
    naval: { text: 'Virer de bord : gagne 6 Bordage. Pioche 1 carte.', fx: [{ op: 'block', n: 6 }, { op: 'draw', n: 1 }] },
  },
  lamenoir: {
    name: 'Lame dans le noir', owner: 'kirivex', cost: 0, type: 'Attaque', rarity: 'commune',
    pont: { text: 'Inflige 4 dégâts. Ruse 2.', fx: [{ op: 'dmg', n: 4 }, { op: 'apply', s: 'ruse', n: 2, to: 'self' }] },
    naval: { text: 'Inflige 4 dégâts. Ruse 2.', fx: [{ op: 'dmg', n: 4 }, { op: 'apply', s: 'ruse', n: 2, to: 'self' }] },
  },
  grappin: {
    name: 'Grappin magnétique', owner: 'kirivex', cost: 1, type: 'Attaque', rarity: 'commune',
    pont: { text: 'Inflige 5 dégâts. Exposé 2.', fx: [{ op: 'dmg', n: 5 }, { op: 'apply', s: 'expose', n: 2, to: 'target' }] },
    naval: { text: 'Inflige 5 dégâts. Exposé 2.', fx: [{ op: 'dmg', n: 5 }, { op: 'apply', s: 'expose', n: 2, to: 'target' }] },
  },
  pilotage: {
    name: 'Pilotage serré', owner: 'kirivex', cost: 1, type: 'Jet', rarity: 'commune',
    pont: {
      text: 'Jet de Réflexes 12. Réussite : 9 Garde, pioche 1. Échec : 4 Garde.',
      fx: [{ op: 'roll', stat: 'reflexes', dc: 12,
        ok: [{ op: 'block', n: 9 }, { op: 'draw', n: 1 }], crit: [{ op: 'orders', n: 1 }], fail: [{ op: 'block', n: 4 }] }],
    },
    naval: {
      text: 'Jet de Réflexes 12. Réussite : 12 Bordage, pioche 1. Échec : 5 Bordage.',
      fx: [{ op: 'roll', stat: 'reflexes', dc: 12,
        ok: [{ op: 'block', n: 12 }, { op: 'draw', n: 1 }], crit: [{ op: 'orders', n: 1 }], fail: [{ op: 'block', n: 5 }] }],
    },
  },
  danse: {
    name: 'Danse des dagues', owner: 'kirivex', cost: 2, type: 'Attaque', rarity: 'rare',
    pont: { text: 'Inflige 3 dégâts quatre fois.', fx: [{ op: 'dmg', n: 3, hits: 4 }] },
    naval: { text: 'Rafale de la hune : 3 dégâts quatre fois.', fx: [{ op: 'dmg', n: 3, hits: 4 }] },
  },

  // ---- Rosso : la Malice, le Savoir du charpentier ----
  sabres: {
    name: 'Sabres d\'abordage', owner: 'rosso', cost: 1, type: 'Attaque', rarity: 'base',
    pont: { text: 'Inflige 7 dégâts.', fx: [{ op: 'dmg', n: 7 }] },
    naval: { text: 'Lancer de grappin : 6 dégâts.', fx: [{ op: 'dmg', n: 6 }] },
  },
  rafistolage: {
    name: 'Rafistolage', owner: 'rosso', cost: 1, type: 'Parade', rarity: 'base',
    pont: { text: 'Gagne 5 Garde.', fx: [{ op: 'block', n: 5 }] },
    naval: { text: 'Colmater : gagne 4 Bordage, répare 3 Coque.', fx: [{ op: 'block', n: 4 }, { op: 'repair', n: 3 }] },
  },
  klepto: {
    name: 'Kleptomanie', owner: 'rosso', cost: 0, type: 'Jet', rarity: 'commune', exhaust: true,
    pont: {
      text: 'Jet de Malice 12. Réussite : +12 doublons. Éclat : +24. Catastrophe : pris la main dans le sac, Cohésion −1.',
      fx: [{ op: 'roll', stat: 'malice', dc: 12,
        ok: [{ op: 'gold', n: 12 }], crit: [{ op: 'gold', n: 12 }], fumble: [{ op: 'cohesion', n: -1 }] }],
    },
  },
  impulsion: {
    name: 'Pistolet à impulsions', owner: 'rosso', cost: 1, type: 'Attaque', rarity: 'commune',
    pont: { text: 'Inflige 9 dégâts.', fx: [{ op: 'dmg', n: 9 }] },
    naval: { text: 'Inflige 8 dégâts.', fx: [{ op: 'dmg', n: 8 }] },
  },
  charpentier: {
    name: 'Charpentier de bord', owner: 'rosso', cost: 1, type: 'Parade', rarity: 'commune',
    pont: { text: 'Gagne 8 Garde.', fx: [{ op: 'block', n: 8 }] },
    naval: { text: 'Répare 6 Coque. Gagne 4 Bordage.', fx: [{ op: 'repair', n: 6 }, { op: 'block', n: 4 }] },
  },
  rancune: {
    name: 'Rancune tenace', owner: 'rosso', cost: 1, type: 'Attaque', rarity: 'commune',
    pont: { text: 'Inflige 6 dégâts. +6 si Rosso est blessé.', fx: [{ op: 'bonusHurt', n: 6, base: 6 }] },
    naval: { text: 'Inflige 6 dégâts. +6 si la coque est entamée.', fx: [{ op: 'bonusHurt', n: 6, base: 6 }] },
  },
  sabresfous: {
    name: 'Escrime à deux sabres', owner: 'rosso', cost: 2, type: 'Attaque', rarity: 'rare',
    pont: { text: 'Inflige 8 dégâts à tous les ennemis.', fx: [{ op: 'dmg', n: 8, all: true }] },
    naval: { text: 'Bordée de mitraille : 7 dégâts à tous les ennemis.', fx: [{ op: 'dmg', n: 7, all: true }] },
  },

  // ---- Cartes de statut (sans propriétaire) ----
  dette: {
    name: 'Reconnaissance de dette', owner: null, cost: 1, type: 'Fardeau', rarity: 'statut', exhaust: true,
    pont: { text: 'Payer : −6 doublons. Gardée en main en fin de tour : 3 dégâts à l\'équipage.', fx: [{ op: 'gold', n: -6 }] },
  },
};

export const STARTER_DECK = [
  'revolver', 'plan', 'baratin',
  'masse', 'masse', 'bouclier',
  'dagues', 'ombre', 'ombre',
  'sabres', 'rafistolage', 'rafistolage',
];

// Ennemis. Les coups s'enchaînent selon « pattern » (indices dans moves, en boucle).
export const ENEMIES = {
  garde_aurelia: {
    name: 'Garde de l\'Aurelia', title: 'Escorte de la Compagnie', emblem: 'compagnie', hp: [15, 17],
    moves: [
      { name: 'Coup de crosse', dmg: 5 },
      { name: 'Se retrancher', block: 5, dmg: 3 },
    ],
    pattern: [0, 1],
  },
  matelot: {
    name: 'Matelot de la Compagnie', title: 'Patrouille', emblem: 'compagnie', hp: [13, 16],
    moves: [
      { name: 'Coutelas', dmg: 6 },
      { name: 'Mise en joue', dmg: 4, apply: { s: 'expose', n: 1, to: 'crew' } },
      { name: 'Serrer les rangs', block: 6 },
    ],
    pattern: 'random',
  },
  pillard: {
    name: 'Pillard des épaves', title: 'Faux naufragé', emblem: 'crane', hp: [18, 22],
    moves: [
      { name: 'Hache rouillée', dmg: 8 },
      { name: 'Ricanement', dmg: 4, self: { s: 'hardiesse', n: 1 } },
    ],
    pattern: [0, 1],
  },
  tromblon: {
    name: 'Pillarde au tromblon', title: 'Faux naufragée', emblem: 'crane', hp: [14, 16],
    moves: [
      { name: 'Décharge de mitraille', dmg: 3, hits: 3 },
      { name: 'Recharger', block: 5 },
    ],
    pattern: [1, 0],
  },
  cotre: {
    name: 'Cotre de patrouille', title: 'Marine de la Compagnie', emblem: 'navire', hp: [34, 38],
    moves: [
      { name: 'Bordée', dmg: 9 },
      { name: 'Blindage', block: 8, dmg: 4 },
      { name: 'Boulets ramés', dmg: 4, hits: 2, apply: { s: 'ebranle', n: 1, to: 'crew' } },
    ],
    pattern: [0, 1, 2],
  },
  sloop: {
    name: 'Sloop de pillards', title: 'Pavillon inconnu', emblem: 'navire', hp: [19, 22],
    moves: [
      { name: 'Couleuvrines', dmg: 6 },
      { name: 'Brûlots', dmg: 2, apply: { s: 'feu', n: 3, to: 'crew' } },
    ],
    pattern: 'random',
  },
  sablerouge: {
    name: 'Sable-Rouge', title: 'Chasseuse de primes', emblem: 'prime', hp: [62, 66], elite: true,
    moves: [
      { name: 'Marquer la proie', block: 8, apply: { s: 'expose', n: 2, to: 'crew' } },
      { name: 'Sabre courbe', dmg: 12 },
      { name: 'Double détente', dmg: 6, hits: 2 },
      { name: 'Prime doublée', self: { s: 'hardiesse', n: 2 }, block: 6 },
    ],
    pattern: [0, 1, 2, 3],
  },
  creature: {
    name: 'Créature du vide', title: 'Entre deux nébuleuses', emblem: 'abysse', hp: [74, 78], elite: true,
    moves: [
      { name: 'Surgir du silence', block: 12, apply: { s: 'ebranle', n: 2, to: 'crew' } },
      { name: 'Étreinte', dmg: 7, hits: 2 },
      { name: 'Engloutir', dmg: 19 },
    ],
    pattern: [0, 1, 2],
  },
  garde_compagnie: {
    name: 'Garde de la Compagnie', title: 'Homme de main', emblem: 'compagnie', hp: [16, 18],
    moves: [
      { name: 'Hallebarde', dmg: 7 },
      { name: 'Bouclier levé', block: 7 },
    ],
    pattern: [0, 1],
  },
  corbel: {
    name: 'Maître Corbel', title: 'Recouvreur de la Compagnie', emblem: 'registre', hp: [104, 104], boss: true,
    moves: [
      { name: 'Inscrire au registre', block: 10, addCard: { id: 'dette', n: 2 } },
      { name: 'Saisie conservatoire', dmg: 11 },
      { name: 'Appel de la garde', summon: 'garde_compagnie', block: 6 },
      { name: 'Recouvrement forcé', dmg: 6, hits: 2, apply: { s: 'expose', n: 1, to: 'crew' } },
    ],
    pattern: [0, 1, 2, 3],
  },
};

export const ENCOUNTERS = {
  prologue: { mode: 'pont', enemies: ['garde_aurelia', 'garde_aurelia'], bg: 'cale', title: 'Les gardes de l\'Aurelia' },
  pont: [
    { mode: 'pont', enemies: ['matelot', 'matelot'], bg: 'rouille-basse', title: 'Patrouille d\'abordage' },
    { mode: 'pont', enemies: ['pillard', 'tromblon'], bg: 'cale', title: 'Le piège des pillards' },
  ],
  naval: [
    { mode: 'naval', enemies: ['cotre'], bg: 'couverture', title: 'Cotre de la Compagnie' },
    { mode: 'naval', enemies: ['sloop', 'sloop'], bg: 'phare', title: 'Sloops sans pavillon' },
  ],
  elite: [
    { mode: 'pont', enemies: ['sablerouge'], bg: 'relais', title: 'Sable-Rouge' },
    { mode: 'naval', enemies: ['creature'], bg: 'brume', title: 'La créature du vide' },
  ],
  boss: { mode: 'pont', enemies: ['corbel', 'garde_compagnie'], bg: 'rouille-basse', title: 'Embuscade dans les ruelles' },
};

// Trésors (reliques).
export const RELICS = {
  fragment: { name: 'Premier fragment du Cœur', desc: 'Un éclat de cristal rouge, tiède. Saut : une fois par combat, pioche 2 cartes et gagne 1 Ordre. Chaque Saut agrandit la Cicatrice.', glyph: 'coeur' },
  longuevue: { name: 'Longue-vue de laiton', desc: 'Pioche 1 carte de plus au premier tour de chaque combat.', glyph: 'longuevue', price: 140 },
  rhum: { name: 'Rhum de Plutonium', desc: 'Après chaque combat, chaque pirate debout récupère 4 PV.', glyph: 'rhum', price: 130 },
  pavillon: { name: 'Pavillon noir rapiécé', desc: 'Commence chaque combat avec 6 Garde.', glyph: 'pavillon', price: 120 },
  carnet: { name: 'Carnet de quarante ports', desc: 'Les marchands te font 25 % de rabais.', glyph: 'carnet', price: 110 },
  des: { name: 'Dés pipés de Jory', desc: 'Les jets naturels de 1 sont relancés une fois.', glyph: 'des', price: 120 },
  bras: { name: 'Bras mécanique d\'occasion', desc: 'Le premier Jet de chaque combat gagne +3.', glyph: 'bras', price: 120 },
};

export const RUMEURS = [
  '« Flint n\'est pas mort. On l\'a vu, vieux comme le monde, dans un port du sud. »',
  '« Le Cœur rend fou ceux qui le touchent trop longtemps. »',
  '« Barbara a juré de tuer quiconque trouverait le Cœur avant elle. »',
  '« La Compagnie paie une fortune pour le moindre éclat de cristal rouge. »',
  '« Au Cimetière, les épaves bougent quand personne ne regarde. »',
  '« Flint a lui-même brisé le Cœur. Pourquoi aurait-il fait ça ? »',
];
