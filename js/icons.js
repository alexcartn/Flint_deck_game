// Glyphes gravés, dessinés au trait (viewBox 24).
const s = (body, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" ${extra}><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;

export const ICONS = {
  // Nœuds de carte
  pont: s('<path d="M5 19 17 5M17 5h2v2M7 17l-2 2M19 19 7 5M7 5H5v2M17 17l2 2"/><path d="M9 13l-2 2M15 13l2 2"/>'),
  naval: s('<path d="M3 16h18l-2.5 4h-13z"/><path d="M12 3v13M12 4l6 9h-6M12 6l-5 7h5"/>'),
  event: s('<circle cx="12" cy="12" r="8.5"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.3 2.4c-.6.3-.8.7-.8 1.3v.8"/><circle cx="12" cy="16.8" r=".4" fill="currentColor"/>'),
  elite: s('<path d="M6 11a6 6 0 1 1 12 0c0 2-1 3-2 3.6V17H8v-2.4C7 14 6 13 6 11z"/><circle cx="9.6" cy="11" r="1.3"/><circle cx="14.4" cy="11" r="1.3"/><path d="M10 17v2.5M12 17v2.5M14 17v2.5"/>'),
  repos: s('<circle cx="12" cy="5" r="2"/><path d="M12 7v13M8 10h8M4.5 13.5A7.5 7.5 0 0 0 12 20a7.5 7.5 0 0 0 7.5-6.5"/><path d="M3 15l1.5-1.5L6 15M18 15l1.5-1.5L21 15"/>'),
  marchand: s('<path d="M12 4v16M6 20h12M5 8h14M5 8l-2.5 6a3 3 0 0 0 5 0zM19 8l-2.5 6a3 3 0 0 0 5 0z"/>'),
  port: s('<path d="M4 20c2-6 14-6 16 0M7 15.5a5 5 0 0 1 10 0"/><path d="M12 10.5V4M9 6.5h6"/><circle cx="12" cy="3.5" r=".6" fill="currentColor"/>'),
  start: s('<path d="M6 21V4M6 4c4-2 6 2 12 0v8c-6 2-8-2-12 0"/>'),
  // Ennemis
  compagnie: s('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="6.5"/><path d="M8.5 13.5 10 9l2 2.5L14 9l1.5 4.5zM9 15h6"/>'),
  crane: s('<path d="M6 11a6 6 0 1 1 12 0c0 2-1 3-2 3.6V17H8v-2.4C7 14 6 13 6 11z"/><circle cx="9.6" cy="11" r="1.3"/><circle cx="14.4" cy="11" r="1.3"/><path d="M4 21 20 18M4 18l16 3"/>'),
  navire: s('<path d="M2.5 15.5h19l-3 4.5h-13z"/><path d="M8 15.5V4M16 15.5V6M8 5l-4 8h4M8 5l5 8H8M16 7l4 7h-4M16 7l-3.5 7H16"/>'),
  prime: s('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>'),
  abysse: s('<path d="M3 11c3-5 15-5 18 0-3 5-15 5-18 0z"/><circle cx="12" cy="11" r="2.6"/><path d="M6 15c-1 3 0 5 2 6M10 16c0 2 .5 4 2 5M14 16c0 2-.5 4-2 5M18 15c1 3 0 5-2 6"/>'),
  registre: s('<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11M9 8h6M9 10.5h4"/>'),
  // Trésors
  coeur: s('<path d="M12 2.5 17 8l-2.5 13.5h-5L7 8z"/><path d="M7 8h10M12 2.5 10 8l2 13.5L14 8z"/>'),
  longuevue: s('<path d="M3 15 15.5 7.5M4.5 17.5 17 10M17 6l3 5M3 15l1.5 2.5M8.5 11.7l1.5 2.6M12.5 9.3l1.5 2.6"/>'),
  rhum: s('<path d="M10 2.5h4v4l1.5 2.5V21h-7V9L10 6.5z"/><path d="M8.5 13h7M8.5 17h7"/>'),
  pavillon: s('<path d="M5 21V3M5 4h14l-3 4.5 3 4.5H5"/><circle cx="11" cy="8.5" r="1.6"/>'),
  carnet: s('<path d="M6 3h12v18H6zM9 3v18M12 8h4M12 11h4"/>'),
  des: s('<path d="M12 2.5 20.5 7.5v9L12 21.5 3.5 16.5v-9z"/><path d="M12 2.5 7.5 15h9zM3.5 7.5 7.5 15M20.5 7.5 16.5 15M7.5 15 12 21.5 16.5 15"/>'),
  bras: s('<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>'),
  // Interface
  coque: s('<path d="M3 13h18l-2.5 6h-13z"/><path d="M7 13V9h10v4M12 9V4"/>'),
  doublon: s('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="5"/><path d="M12 9v6"/>'),
  cicatrice: s('<path d="M4 18C8 12 10 14 13 8s5-4 7-5"/><path d="M7 13.5l1.5 2M10.5 10.5l1.8 1.6M14 6.5l1.8 1.4"/>'),
  deck: s('<path d="M8 4h11v15H8z"/><path d="M5 7v14h11"/>'),
  attaque: s('<path d="M5 19 19 5M15 5h4v4M8 13l3 3M4 20l2-2"/>'),
  garde: s('<path d="M12 3 19.5 6v6c0 4.5-3.5 7.5-7.5 9-4-1.5-7.5-4.5-7.5-9V6z"/>'),
  buff: s('<path d="M12 20V5M6 11l6-6 6 6"/>'),
  debuff: s('<path d="M12 4v15M6 13l6 6 6-6"/>'),
  invoc: s('<circle cx="9" cy="8" r="3"/><path d="M3.5 20a5.5 5.5 0 0 1 11 0M18 8v6M15 11h6"/>'),
  carte: s('<path d="M4 6h16v12H4z"/><path d="M8 10h8M8 13h5"/>'),
  son: s('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
  muet: s('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
};

export const icon = (name, cls = '') => `<span class="ico ${cls}">${ICONS[name] || ''}</span>`;
