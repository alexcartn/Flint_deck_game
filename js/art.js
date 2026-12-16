// Cadrages d'illustration pour chaque carte, pris dans les portraits et les scènes du guide.
// size : largeur de l'image en % de la fenêtre d'illustration ; pos : position CSS.
export const CARD_ART = {
  revolver: { img: 'sunny', size: 250, pos: '14% 80%' },
  plan: { img: 'sunny', size: 230, pos: '52% 9%' },
  baratin: { img: 'sunny', size: 330, pos: '50% 8%' },
  bordee: { img: 'couverture', size: 150, pos: '22% 46%' },
  partage: { img: 'cale', size: 175, pos: '62% 80%' },
  rallier: { img: 'cale', size: 118, pos: '30% 26%' },
  defi: { img: 'sunny', size: 260, pos: '88% 42%' },

  masse: { img: 'gorrath', size: 270, pos: '6% 74%' },
  bouclier: { img: 'gorrath', size: 270, pos: '96% 34%' },
  charge: { img: 'gorrath', size: 175, pos: '50% 22%' },
  inebranlable: { img: 'gorrath', size: 330, pos: '47% 4%' },
  peauderoche: { img: 'gorrath', size: 330, pos: '44% 28%' },
  fracas: { img: 'gorrath', size: 150, pos: '50% 50%' },

  dagues: { img: 'kirivex', size: 260, pos: '96% 58%' },
  ombre: { img: 'kirivex', size: 330, pos: '54% 5%' },
  lamenoir: { img: 'kirivex', size: 270, pos: '6% 60%' },
  grappin: { img: 'kirivex', size: 280, pos: '74% 12%' },
  pilotage: { img: 'phare', size: 230, pos: '6% 66%' },
  danse: { img: 'kirivex', size: 150, pos: '50% 42%' },

  sabres: { img: 'relais', size: 170, pos: '22% 70%' },
  rafistolage: { img: 'cale', size: 210, pos: '18% 92%' },
  klepto: { img: 'cale', size: 260, pos: '36% 62%' },
  impulsion: { img: 'rosso', size: 210, pos: '55% 78%' },
  charpentier: { img: 'rouille-basse', size: 210, pos: '88% 62%' },
  rancune: { img: 'rosso', size: 240, pos: '62% 22%' },
  sabresfous: { img: 'relais', size: 150, pos: '60% 55%' },

  dette: { img: 'rouille-basse', size: 280, pos: '4% 14%' },
};

export const artStyle = (id) => {
  const a = CARD_ART[id];
  if (!a) return '';
  return `background-image:url(assets/img/${a.img}.jpg);background-size:${a.size}% auto;background-position:${a.pos}`;
};
