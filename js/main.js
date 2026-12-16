// Le Cœur de Flint : boucle de partie et interface.
import { CARDS, PIRATES, CREW_ORDER, STARTER_DECK, ENCOUNTERS, RELICS, STATUSES, STATS, RUMEURS } from './data.js';
import { EVENTS, ROAD_EVENTS } from './events.js';
import {
  rng, rint, pick, shuffle, newUid, cardFace, cardNeedsTarget, startCombat, isPlayable, playCard, useSaut,
  endPlayerTurn, enemyAct, endEnemyTurn, intentDamage, rollD20, changeCohesion,
} from './engine.js';
import { icon } from './icons.js';
import { artStyle } from './art.js';
import { startSky } from './sky.js';
import { morph } from './morph.js';
import { sfx, unlock, toggle as toggleSound, isEnabled as soundOn } from './audio.js';

const SAVE_KEY = 'flint-run-v1';
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || (Date.now() % 2147483647);
const R = rng(seed);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((res) => setTimeout(res, reduceMotion ? Math.min(ms, 60) : ms));
const app = document.getElementById('app');

let run = null;
const ui = { screen: 'title', lastScreen: null, selected: null, busy: false, overlay: null, returnTo: null, bars: {}, stage: null, seen: new Set(), intro: false, stamped: new Set() };

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const img = (name) => `assets/img/${name}.jpg`;
const hash = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };

// ------------------------------------------------------------------ Glossaire

const GLOSSARY = {
  Garde: 'Bloque les dégâts du prochain tour ennemi. Protège tout l\'équipage, ou la Coque en mer.',
  Exposé: 'Subit 50 % de dégâts en plus. Diminue de 1 chaque tour.',
  Ébranlé: 'Inflige 25 % de dégâts en moins. Diminue de 1 chaque tour.',
  Hardiesse: 'Chaque coup inflige autant de dégâts en plus, tout le combat.',
  Provocation: 'Tous les ennemis frappent Gorrath ce tour-ci.',
  Ordre: 'Chaque tour, 3 Ordres pour jouer tes cartes.',
  Cohésion: 'La loyauté de l\'équipage. À 0, mutinerie.',
  Coque: 'Les points de vie du navire en combat naval.',
  Jet: 'On lance 1d20 + la statistique du pirate. Atteindre le chiffre indiqué : réussi.',
  Feu: 'Perd X points au début de son tour, puis X diminue.',
};
const KW_RE = /(?<![\p{L}])(Garde|Exposé|Ébranlé|Hardiesse|Provocation|Ordres?|Cohésion|Coque|Jet|Feu)(?![\p{L}])/gu;
const kwKey = (k) => (k === 'Ordres' ? 'Ordre' : k);

function fmt(text) {
  return esc(text).replace(/ ([:;!?])/g, '\u00a0$1')
    .replace(/(?<![\p{L}\d])([+−-]?\d+)(?![\p{L}\d])/gu, '<b class="n">$1</b>')
    .replace(KW_RE, '<b class="kw">$1</b>');
}
const keywordsOf = (text) => [...new Set([...text.matchAll(KW_RE)].map((m) => kwKey(m[1])))];

// ------------------------------------------------------------------ Partie

function newRun() {
  run = {
    seed,
    crew: CREW_ORDER.map((id) => ({ id, hp: PIRATES[id].hp, max: PIRATES[id].hp })),
    hull: 70, maxHull: 70, cohesion: 4, gold: 30, cicatrice: 0,
    relics: [], deck: STARTER_DECK.map((id) => ({ uid: newUid(), id })),
    map: buildMap(), pos: 'n0-0', flags: {}, stats: { fights: 0, cards: 0 },
    combat: null,
  };
  ui.bars = {};
  showEvent('prologue');
}

function save() {
  if (!run) return;
  const { combat, ...rest } = run;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(rest)); } catch { /* stockage indisponible */ }
}
function loadSave() {
  try { const s = localStorage.getItem(SAVE_KEY); return s ? JSON.parse(s) : null; } catch { return null; }
}
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch { /* rien */ } }

// ------------------------------------------------------------------ Carte d'Andromède

const NODE_LABEL = {
  pont: 'Combat sur le pont', naval: 'Combat naval', event: 'Rencontre', elite: 'Élite',
  repos: 'Mouillage', marchand: 'Marchand', port: 'Rouille-Basse', start: 'La Veuve Rouge',
};
const NODE_SHORT = { pont: 'Abordage', naval: 'Bataille navale', event: 'Rencontre', elite: 'Élite', repos: 'Mouillage', marchand: 'Marchand', port: 'Rouille-Basse' };
const NODE_DESC = {
  pont: 'Abordage : les ennemis visent un pirate précis.',
  naval: 'Bataille de bordées : la coque encaisse les coups.',
  event: 'Une rencontre de la route. Un choix, parfois un jet.',
  elite: 'Un adversaire redoutable. Il garde un trésor.',
  repos: 'Une nuit à l\'abri : réparer, soigner ou raconter.',
  marchand: 'Cartes, trésors et services contre doublons.',
  port: 'Le port franc. Barbara y attend, et pas qu\'elle.',
};

function buildMap() {
  const cols = [
    ['start'],
    ['pont', 'naval', 'pont'],
    ['naval', 'event', 'pont', 'event'],
    ['event', 'marchand', 'naval', 'pont'],
    ['elite', 'event', 'naval'],
    ['repos', 'marchand', 'repos'],
    ['port'],
  ];
  const nodes = [];
  cols.forEach((types, c) => {
    const list = c === 0 || c === 6 ? types : shuffle(R, [...types]);
    const n = list.length;
    list.forEach((type, i) => {
      const y = n === 1 ? 0.5 : 0.16 + (0.68 * i) / (n - 1) + (R() - 0.5) * 0.07;
      const x = 0.08 + (0.84 * c) / (cols.length - 1) + (c > 0 && c < 6 ? (R() - 0.5) * 0.04 : 0);
      nodes.push({ id: `n${c}-${i}`, c, i, type, x, y, next: [], done: c === 0 });
    });
  });
  const byCol = (c) => nodes.filter((n) => n.c === c);
  for (let c = 0; c < cols.length - 1; c++) {
    const a = byCol(c); const b = byCol(c + 1);
    const nearest = (n, list) => [...list].sort((p, q) => Math.abs(p.y - n.y) - Math.abs(q.y - n.y));
    a.forEach((n) => {
      const sorted = nearest(n, b);
      n.next.push(sorted[0].id);
      if (sorted[1] && R() < 0.4) n.next.push(sorted[1].id);
      if (n.type === 'start') b.forEach((m) => { if (!n.next.includes(m.id)) n.next.push(m.id); });
    });
    b.forEach((m) => { if (!a.some((n) => n.next.includes(m.id))) nearest(m, a)[0].next.push(m.id); });
  }
  return nodes;
}

const nodeById = (id) => run.map.find((n) => n.id === id);

async function enterNode(id) {
  const n = nodeById(id);
  // Le navire glisse jusqu'au nœud choisi.
  const token = app.querySelector('.token');
  const target = app.querySelector(`.node[data-node="${id}"]`);
  sfx('sail');
  if (token && target && !reduceMotion) {
    ui.busy = true;
    token.style.left = target.style.left;
    token.style.top = target.style.top;
    await wait(650);
    ui.busy = false;
  }
  run.pos = id;
  n.done = true;
  save();
  switch (n.type) {
    case 'pont': return beginCombat({ ...pick(R, ENCOUNTERS.pont), kind: 'combat' });
    case 'naval': return beginCombat({ ...pick(R, ENCOUNTERS.naval), kind: 'combat' });
    case 'elite': return beginCombat({ ...pick(R, ENCOUNTERS.elite), kind: 'elite' });
    case 'event': {
      const pool = ROAD_EVENTS.filter((e) => !run.flags[`seen_${e}`]);
      const ev = pick(R, pool.length ? pool : ROAD_EVENTS);
      run.flags[`seen_${ev}`] = true;
      return showEvent(ev);
    }
    case 'repos': return showRest();
    case 'marchand': ui.returnTo = 'map'; return showShop();
    case 'port': return showEvent('rouillebasse');
    default: return showMap();
  }
}

// ------------------------------------------------------------------ Éléments communs

function bar(key, cur, max, cls = '') {
  const pct = Math.max(0, Math.min(100, (cur / max) * 100));
  const prev = ui.bars[key] ?? pct;
  return `<span class="bar ${cls}" data-bar="${key}" data-pct="${pct}"><i class="ghost" style="width:${Math.max(prev, pct)}%"></i><i class="fill" style="width:${pct}%"></i></span>`;
}

function settleBars() {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    app.querySelectorAll('[data-bar]').forEach((b) => {
      const pct = Number(b.dataset.pct);
      b.querySelector('.ghost').style.width = `${pct}%`;
      ui.bars[b.dataset.bar] = pct;
    });
  }));
}

function hud() {
  const pips = Array.from({ length: 5 }, (_, i) => `<i class="pip ${i < run.cohesion ? 'on' : ''}"></i>`).join('');
  const relics = run.relics.map((id) => `<button class="relic ${id === 'fragment' ? 'heart' : ''}" data-relic="${id}" aria-label="${esc(RELICS[id].name)}">${icon(RELICS[id].glyph)}<span class="tip"><b>${esc(RELICS[id].name)}</b>${esc(RELICS[id].desc)}</span></button>`).join('');
  return `
  <header class="hud">
    <div class="hud-brand"><span class="mark">Le Cœur de Flint</span><span class="act">Acte I, vers Rouille-Basse</span></div>
    <dl class="hud-stats">
      <div class="stat ${run.hull <= run.maxHull * 0.3 ? 'low' : ''}" tabindex="0">${icon('coque')}<dt>Coque</dt><dd>${run.hull}<small>/${run.maxHull}</small></dd><span class="tip"><b>Coque</b>Les points de vie de la Veuve Rouge. À 0, le navire sombre.</span></div>
      <div class="stat cohesion ${run.cohesion <= 1 ? 'low' : ''}" tabindex="0">${icon('pavillon')}<dt>Cohésion</dt><dd>${pips}</dd><span class="tip"><b>Cohésion ${run.cohesion}/5</b>À 4 ou plus : une carte de plus au premier tour. À 1 ou moins : un Ordre de moins. À 0 : mutinerie.</span></div>
      <div class="stat" tabindex="0">${icon('doublon')}<dt>Doublons</dt><dd>${run.gold}</dd><span class="tip"><b>Doublons</b>Pour les marchands, les services et quelques bonnes causes.</span></div>
      <div class="stat scar" tabindex="0">${icon('cicatrice')}<dt>Cicatrice</dt><dd>${run.cicatrice}</dd><span class="tip"><b>Cicatrice ${run.cicatrice}</b>Chaque Saut du Cœur fend un peu le ciel. Tous les 2 points, les ennemis gagnent 1 Hardiesse.</span></div>
    </dl>
    <div class="hud-right">
      <div class="relics">${relics}</div>
      <button class="btn-ghost deck-btn" data-action="deck">${icon('deck')}<span>Deck</span><b>${run.deck.length}</b></button>
      ${muteBtn()}
    </div>
  </header>`;
}

function cardHTML(card, { mode = 'pont', both = false, playable = true, idx = null, selected = false, price = null, attr = '', style = '', tip = true } = {}) {
  const id = card.id || card;
  const def = CARDS[id];
  const owner = def.owner ? PIRATES[def.owner] : null;
  const faceP = def.pont; const faceN = def.naval;
  let text; let raw;
  if (both && faceN && faceN.text !== faceP.text) {
    text = `<span class="mode-line"><em>Sur le pont</em>${fmt(faceP.text)}</span><span class="mode-line"><em>En mer</em>${fmt(faceN.text)}</span>`;
    raw = `${faceP.text} ${faceN.text}`;
  } else {
    raw = cardFace(id, mode).text;
    text = fmt(raw);
  }
  const kws = keywordsOf(raw);
  const tipHTML = tip && kws.length ? `<span class="card-tip">${kws.map((k) => `<span><b>${esc(k)}</b>${esc(GLOSSARY[k])}</span>`).join('')}</span>` : '';
  return `
  <button class="card owner-${def.owner || 'none'} r-${def.rarity} ${both ? 'both' : ''} ${playable ? '' : 'unplayable'} ${selected ? 'selected' : ''}"
    ${idx !== null ? `data-hand="${idx}"` : ''} data-card="${id}" ${card.uid ? `data-uid="${card.uid}"` : ''} ${attr} style="${style}">
    <span class="c-frame">
      <span class="c-name">${esc(def.name)}</span>
      <span class="c-art" style="${artStyle(id)}"></span>
      <span class="c-owner">${owner ? esc(owner.short) : 'Compagnie'}</span>
      <span class="c-text"><span class="c-body">${text}</span></span>
      ${def.exhaust ? '<span class="c-foot">Épuisée après usage</span>' : ''}
    </span>
    <span class="seal" aria-label="Coût ${def.cost} Ordre">${def.cost}</span>
    ${price !== null ? `<span class="price">${icon('doublon')}${price}</span>` : ''}
    ${tipHTML}
  </button>`;
}

function statusChips(st) {
  return Object.entries(st).filter(([k, v]) => v && STATUSES[k] && k !== 'provoc')
    .map(([k, v]) => `<span class="chip ${STATUSES[k].good ? 'good' : 'bad'}" title="${esc(STATUSES[k].name)} : ${esc(STATUSES[k].desc)}">${esc(STATUSES[k].name)} <b>${v}</b></span>`).join('');
}

function render() {
  const fn = { title: renderTitle, map: renderMap, combat: renderCombat, event: renderEvent, reward: renderReward, shop: renderShop, rest: renderRest, ending: renderEnding }[ui.screen];
  const changed = ui.lastScreen !== ui.screen || ui.forceEnter;
  ui.forceEnter = false;
  ui.lastScreen = ui.screen;
  app.dataset.screen = ui.screen;
  morph(app, fn() + renderOverlay());
  if (ui.selected === null && !dragState.active) aim.classList.remove('on', 'lock');
  if (changed && !reduceMotion) { app.classList.remove('enter'); void app.offsetWidth; app.classList.add('enter'); }
  settleBars();
}

function muteBtn() {
  return `<button class="btn-ghost mute ${soundOn() ? '' : 'off'}" data-action="mute" aria-label="${soundOn() ? 'Couper le son' : 'Activer le son'}" title="${soundOn() ? 'Couper le son' : 'Activer le son'}">${icon(soundOn() ? 'son' : 'muet')}</button>`;
}

// ------------------------------------------------------------------ Titre

function renderTitle() {
  const saved = loadSave();
  return `
  <section class="title-screen">
    ${muteBtn()}
    <div class="title-art"><div class="title-art-img" style="background-image:url(${img('couverture')})"></div></div>
    <div class="title-copy">
      <p class="kicker">Un deck-building de piraterie spatiale</p>
      <h1><span>Le Cœur</span><span class="title-heart" aria-hidden="true">${icon('coeur')}</span><span>de Flint</span></h1>
      <p class="lede">Un équipage, un deck. Quatre pirates de la Veuve Rouge, un éclat de cristal rouge qui pulse au fond d'une caisse, et toute la Compagnie à vos trousses.</p>
      <div class="title-actions">
        <button class="btn-primary big" data-action="new">Hisser les voiles</button>
        ${saved ? '<button class="btn-ghost" data-action="resume">Reprendre la course</button>' : ''}
        <button class="btn-link" data-action="code">Le Code des pirates</button>
      </div>
      <ul class="title-crew">${CREW_ORDER.map((id) => `<li><span class="face" style="background-image:url(${PIRATES[id].img})"></span><span><b>${esc(PIRATES[id].short)}</b>${esc(PIRATES[id].role)}</span></li>`).join('')}</ul>
      <p class="fine">Prototype de l'Acte I : de la cale de l'Aurelia à Rouille-Basse</p>
    </div>
  </section>`;
}

// ------------------------------------------------------------------ Carte

const ANNOTATIONS = [
  { x: 0.08, y: 0.93, t: 'La cale de l\'Aurelia', r: -3 },
  { x: 0.33, y: 0.05, t: 'Patrouilles de la Compagnie', r: -2 },
  { x: 0.6, y: 0.97, t: 'Ici, une créature fut aperçue', r: 2 },
  { x: 0.9, y: 0.78, t: 'Port franc : la loi n\'est qu\'une rumeur', r: -4 },
];

function renderMap() {
  const cur = nodeById(run.pos);
  const reachable = new Set(cur ? cur.next : []);
  const paths = run.map.flatMap((n) => n.next.map((t) => {
    const m = nodeById(t);
    const x1 = n.x * 1000; const y1 = n.y * 560; const x2 = m.x * 1000; const y2 = m.y * 560;
    const bend = (hash(n.id + t) - 0.5) * 60;
    const cx = (x1 + x2) / 2 - (y2 - y1) * 0.15 + bend * 0.3; const cy = (y1 + y2) / 2 + bend;
    const walked = n.done && m.done && (n.id === run.pos || m.c <= (cur?.c ?? 0));
    const open = n.id === run.pos && reachable.has(t);
    return `<path d="M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}" class="route ${walked && !open ? 'walked' : ''} ${open ? 'open' : ''}"/>`;
  })).join('');
  const nodes = run.map.map((n) => {
    const can = reachable.has(n.id);
    const isCur = n.id === run.pos;
    const far = cur && n.c > cur.c + 1;
    const cls = `node t-${n.type} ${n.done ? 'done' : ''} ${can ? 'reach' : ''} ${isCur ? 'here' : ''} ${far ? 'far' : ''}`;
    const style = `left:${(n.x * 100).toFixed(2)}%;top:${(n.y * 100).toFixed(2)}%`;
    const label = NODE_LABEL[n.type];
    const tip = n.type !== 'start' && !can ? `<span class="n-tip"><b>${label}</b>${NODE_DESC[n.type]}</span>` : '';
    const name = can && n.type !== 'port' ? `<span class="n-label">${NODE_SHORT[n.type]}</span>` : '';
    if (n.type === 'port') {
      return `<button class="${cls} port" style="${style}" data-key="${n.id}" ${can ? `data-node="${n.id}"` : 'disabled'} aria-label="${label}"><span class="vignette" style="background-image:url(${img('rouille-basse')})"></span><span class="n-label">Rouille-Basse</span>${tip}</button>`;
    }
    return `<button class="${cls}" style="${style}" data-key="${n.id}" ${can ? `data-node="${n.id}"` : 'disabled'} aria-label="${label}">${icon(n.type)}${name}${tip}</button>`;
  }).join('');
  const notes = ANNOTATIONS.map((a) => `<span class="annot" style="left:${a.x * 100}%;top:${a.y * 100}%;rotate:${a.r}deg">${esc(a.t)}</span>`).join('');
  const token = cur ? `<span class="token" style="left:${(cur.x * 100).toFixed(2)}%;top:${(cur.y * 100).toFixed(2)}%" aria-hidden="true">${icon('naval')}</span>` : '';
  const crew = run.crew.map((p) => `<li class="${p.hp <= 0 ? 'ko' : ''}"><span class="face" style="background-image:url(${PIRATES[p.id].img})"></span><span class="who">${esc(PIRATES[p.id].short)}<small>${esc(PIRATES[p.id].role)}</small></span><span class="hp">${p.hp}<small>/${p.max}</small></span>${bar(`m:${p.id}`, p.hp, p.max)}</li>`).join('');
  const nexts = cur ? cur.next.map((id) => nodeById(id)).sort((a, b) => a.y - b.y) : [];
  const where = (i) => (nexts.length === 1 ? 'Droit devant' : i === 0 ? 'Route du nord' : i === nexts.length - 1 ? 'Route du sud' : 'Route du centre');
  const choices = nexts.map((m, i) => `
    <li><button class="way t-${m.type}" data-node="${m.id}">${icon(m.type)}<span><i>${where(i)}</i><b>${NODE_LABEL[m.type]}</b><small>${esc(NODE_DESC[m.type])}</small></span></button></li>`).join('');
  const step = cur ? cur.c : 0;
  return `
  ${hud()}
  <main class="map-screen">
    <section class="chart" aria-label="Les routes d'Andromède">
      <span class="chart-img" style="background-image:url(${img('carte')})" aria-hidden="true"></span>
      <header class="chart-head">
        <h2>Les Routes d'Andromède</h2>
        <p>Étape ${step + 1} sur 7, Rouille-Basse au bout de la route</p>
      </header>
      <div class="chart-field">
        <svg class="routes" viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>
        ${notes}${nodes}${token}
        <svg class="rose" viewBox="0 0 100 100" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width=".7"><circle cx="50" cy="50" r="34"/><circle cx="50" cy="50" r="26"/><circle cx="50" cy="50" r="6"/><path d="M50 6 56 44 94 50 56 56 50 94 44 56 6 50 44 44z"/><path d="M50 22 53 47 78 50 53 53 50 78 47 53 22 50 47 47z" fill="currentColor" fill-opacity=".25"/></g><text x="50" y="4.5" text-anchor="middle">N</text></svg>
      </div>
    </section>
    <aside class="roster">
      <section><h3>Où aller ?</h3><ul class="ways">${choices}</ul></section>
      <section><h3>L'équipage</h3><ul class="crew-list">${crew}</ul></section>
    </aside>
  </main>`;
}

function showMap() {
  ui.screen = 'map';
  ui.selected = null;
  save();
  render();
}

// ------------------------------------------------------------------ Événements

function makeG(log) {
  return {
    run,
    chance: (p) => R() < p,
    roll: (stat, dc, who) => { const r = rollD20(run, R, stat, dc, who); log.rolls.push(r); return r; },
    gold: (n) => { run.gold = Math.max(0, run.gold + n); log.notes.push(`${n > 0 ? '+' : '−'}${Math.abs(n)} doublons`); },
    cohesion: (n) => { changeCohesion(run, n); log.notes.push(`Cohésion ${n > 0 ? '+' : '−'}${Math.abs(n)}`); },
    hull: (n) => { run.hull = Math.max(0, Math.min(run.maxHull, run.hull + n)); log.notes.push(`Coque ${n > 0 ? '+' : '−'}${Math.abs(n)}`); },
    hurt: (id, n) => { const p = run.crew.find((x) => x.id === id); p.hp = Math.max(1, p.hp - n); log.notes.push(`${PIRATES[id].short} −${n} PV`); },
    healAll: (n) => { run.crew.forEach((p) => { p.hp = Math.min(p.max, Math.max(p.hp, 0) + n); }); },
    addCard: (id) => { run.deck.push({ uid: newUid(), id }); log.cards.push(id); },
    randomCard: () => { const id = pick(R, rewardPool()); run.deck.push({ uid: newUid(), id }); log.cards.push(id); return id; },
    relic: (id) => { if (!run.relics.includes(id)) { run.relics.push(id); log.relics.push(id); } },
    rumeur: () => pick(R, RUMEURS),
    cardName: (id) => CARDS[id].name,
  };
}

function showEvent(id) {
  sfx('page');
  ui.screen = 'event';
  ui.event = { id, result: null };
  ui.forceEnter = true;
  render();
}

async function chooseEvent(i) {
  const ev = EVENTS[ui.event.id];
  const ch = ev.choices[i];
  if (!ch || (ch.req && !ch.req(run))) return;
  const log = { rolls: [], notes: [], cards: [], relics: [] };
  const out = ch.act(makeG(log));
  if (!out.text) return follow(out.next);
  ui.event.result = { ...out, log, label: ch.label };
  render();
  const dice = app.querySelectorAll('.outcome .roll');
  for (const d of dice) await spinDice(d, Number(d.dataset.nat));
  app.querySelector('.outcome')?.classList.add('revealed');
}

function follow(next) {
  if (run.cohesion <= 0) return showEnding('mutinerie');
  if (run.hull <= 0) return showEnding('naufrage');
  if (next === 'map') return showMap();
  if (next === 'shop') { ui.returnTo = 'port'; return showShop(); }
  if (next === 'boss') return beginCombat({ ...ENCOUNTERS.boss, kind: 'boss' });
  if (next.combat) return beginCombat({ ...next.combat, kind: next.combat === ENCOUNTERS.prologue ? 'prologue' : 'combat' });
  if (next.event) return showEvent(next.event);
  if (next.ending) return showEnding(next.ending);
  return showMap();
}

const VERDICT = { crit: 'Réussi, et avec panache !', ok: 'Réussi', fail: 'Raté', fumble: 'Raté, et de belle manière' };

function diceHTML(r) {
  return `
  <div class="roll o-${r.outcome}" data-nat="${r.nat}">
    <span class="d20"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5 21.5 7v10L12 22.5 2.5 17V7z" class="d20-body"/><path d="M12 1.5 6.5 15h11zM2.5 7l4 8M21.5 7l-4 8M6.5 15 12 22.5 17.5 15" class="d20-facets"/></svg><b>${r.nat}</b></span>
    <span class="roll-math"><small>${esc(r.who)}, ${esc(STATS[r.stat])}</small><span class="eq">${r.nat} + ${r.bonus} = <b>${r.total}</b> <small>seuil ${r.dc}</small></span></span>
    <span class="roll-verdict">${VERDICT[r.outcome]}${r.rerolled ? ' <small>dé relancé</small>' : ''}</span>
  </div>`;
}

// Le d20 roule quelques faces avant de se poser.
async function spinDice(el, nat) {
  if (!el) return;
  const b = el.querySelector('.d20 b');
  el.classList.add('spinning');
  sfx('dice');
  if (!reduceMotion) {
    for (let i = 0; i < 9; i++) { b.textContent = 1 + Math.floor(Math.random() * 20); await wait(45 + i * 9); }
  }
  b.textContent = nat;
  el.classList.remove('spinning');
  el.classList.add('settled');
  const o = [...el.classList].find((c) => c.startsWith('o-'))?.slice(2);
  sfx({ crit: 'crit', ok: 'success', fail: 'fail', fumble: 'fumble' }[o] || 'success');
}

function choiceDecor(c) {
  const who = CREW_ORDER.find((id) => c.detail.includes(PIRATES[id].short) || c.detail.includes(PIRATES[id].name));
  const jet = /Jet de/.test(c.detail);
  if (!who && !jet) return '';
  return `<span class="c-who">${who ? `<span class="face" style="background-image:url(${PIRATES[who].img})"></span>` : ''}${jet ? `<span class="c-d20">${icon('des')}</span>` : ''}</span>`;
}

function renderEvent() {
  const ev = EVENTS[ui.event.id];
  const res = ui.event.result;
  const body = ev.body.map((p) => `<p>${esc(p)}</p>`).join('');
  let lower;
  if (!res) {
    lower = `<ol class="choices">${ev.choices.map((c, i) => {
      const ok = !c.req || c.req(run);
      return `<li><button class="choice" data-choice="${i}" ${ok ? '' : 'disabled'}><span class="c-label">${esc(c.label)}</span><span class="c-detail">${esc(c.detail)}</span>${choiceDecor(c)}</button></li>`;
    }).join('')}</ol>`;
  } else {
    const l = res.log;
    const gains = [...l.notes, ...l.cards.map((id) => `Carte : ${CARDS[id].name}`), ...l.relics.map((id) => `Trésor : ${RELICS[id].name}`)];
    lower = `
      <div class="outcome ${l.rolls.length ? '' : 'revealed'}">
        <p class="chosen">${esc(res.label)}</p>
        ${l.rolls.map((r) => diceHTML(r)).join('')}
        <div class="outcome-body">
          <p class="outcome-text">${esc(res.text)}</p>
          ${gains.length ? `<ul class="gains">${gains.map((g) => `<li>${fmt(g)}</li>`).join('')}</ul>` : ''}
          ${l.cards.length ? `<div class="gained-cards">${l.cards.map((id) => cardHTML(id, { both: true })).join('')}</div>` : ''}
          <button class="btn-primary" data-action="continue">Continuer</button>
        </div>
      </div>`;
  }
  return `
  ${ui.event.id !== 'prologue' ? hud() : ''}
  <main class="event-screen">
    <figure class="event-art"><span class="event-art-img" style="background-image:url(${img(ev.img)})"></span></figure>
    <article class="folio">
      <p class="kicker">${esc(ev.kicker)}</p>
      <h2>${esc(ev.title)}</h2>
      <div class="read-aloud">${body}</div>
      ${lower}
    </article>
  </main>`;
}

// ------------------------------------------------------------------ Combat

async function beginCombat(enc) {
  startCombat(run, enc, R);
  ui.screen = 'combat';
  ui.selected = null;
  ui.busy = true;
  ui.seen = new Set();
  ui.stamped = new Set();
  ui.intro = true;
  ui.stage = { html: `<span class="banner">${enc.mode === 'naval' ? 'Branle-bas de combat' : 'À l\'abordage'}</span>`, cls: 'banner-wrap' };
  const hand = run.combat.hand;
  run.combat.hand = [];
  render();
  sfx(enc.kind === 'boss' || enc.kind === 'elite' ? 'enemy' : 'turn');
  await wait(1000);
  ui.intro = false;
  run.combat.hand = hand;
  ui.busy = false;
  ui.stage = enc.kind === 'prologue' ? { html: tutorialNote(), cls: 'note-wrap' } : null;
  render();
  drawSounds();
  playFeed();
}

function tutorialNote() {
  return `<div class="note"><p class="kicker">Le Code, en bref</p><p>Chaque carte appartient à un pirate et coûte des <b>Ordres</b> (le sceau en bas à gauche).</p><p>Au-dessus de chaque ennemi : son prochain coup et le pirate <b>visé</b>. Survole-le pour le détail.</p><p>La <b>Garde</b> protège tout l'équipage pendant le tour ennemi.</p></div>`;
}

function crewPanel(c) {
  const naval = c.mode === 'naval';
  const targets = {};
  c.enemies.forEach((e) => { if (e.hp > 0 && e.intent && e.intent.target) targets[c.st.provoc ? 'gorrath' : e.intent.target] = true; });
  const members = run.crew.map((p) => {
    const P = PIRATES[p.id];
    const cls = `pirate ${p.hp <= 0 ? 'ko' : ''} ${!naval && targets[p.id] && p.hp > 0 ? 'targeted' : ''} ${c.st.provoc && p.id === 'gorrath' ? 'taunting' : ''}`;
    return `<li class="${cls}" data-pirate="${p.id}">
      <span class="p-art" style="background-image:url(${P.img})"></span>
      ${!naval && targets[p.id] && p.hp > 0 ? `<span class="reticle" aria-label="Visé">${icon('prime')}</span>` : ''}
      <span class="p-plate"><span class="who">${esc(P.short)}</span><span class="hp">${p.hp <= 0 ? 'À terre' : `${p.hp}<small>/${p.max}</small>`}</span></span>
      ${bar(`p:${p.id}`, Math.max(0, p.hp), p.max)}
    </li>`;
  }).join('');
  const ship = naval ? `
    <div class="ship" data-hull>
      <span class="ship-art" style="background-image:url(${img('couverture')})"></span>
      <span class="ship-plate"><span class="ship-name">La Veuve Rouge</span><span class="hp">${run.hull}<small>/${run.maxHull}</small></span></span>
      ${bar('hull', run.hull, run.maxHull, 'thick')}
    </div>` : '';
  return `
  <section class="crew ${naval ? 'naval' : ''}" aria-label="Équipage">
    ${ship}
    <ul class="pirates">${members}</ul>
    <div class="crew-status">
      <div class="crew-guard ${c.block ? 'up' : ''}" data-guard>${icon('garde')}<b>${c.block}</b><span>Garde</span></div>
      <div class="chips">${statusChips(c.st)}${c.st.provoc ? '<span class="chip good">Provocation</span>' : ''}</div>
    </div>
  </section>`;
}

function intentHTML(e, c) {
  const m = e.intent;
  if (!m) return '';
  const parts = [];
  const said = [];
  let danger = 0;
  if (m.dmg) {
    const d = intentDamage(run, e);
    danger = d * (m.hits || 1);
    const tgt = c.mode === 'pont' && m.target ? PIRATES[c.st.provoc ? 'gorrath' : m.target] : null;
    parts.push(`<span class="it atk">${icon('attaque')}<b>${d}${m.hits > 1 ? `<small>×${m.hits}</small>` : ''}</b>${tgt ? `<span class="face" style="background-image:url(${tgt.img})"></span>` : ''}</span>`);
    said.push(`${d}${m.hits > 1 ? ` × ${m.hits}` : ''} dégâts ${tgt ? `à ${tgt.short}` : c.mode === 'naval' ? 'à la coque' : ''}`);
  }
  if (m.block) { parts.push(`<span class="it def">${icon('garde')}<b>${m.block}</b></span>`); said.push(`se protège de ${m.block}`); }
  if (m.self) { parts.push(`<span class="it buff">${icon('buff')}</span>`); said.push(`gagne ${STATUSES[m.self.s].name} ${m.self.n}`); }
  if (m.apply) { parts.push(`<span class="it debuff">${icon('debuff')}</span>`); said.push(`inflige ${STATUSES[m.apply.s].name} ${m.apply.n}`); }
  if (m.addCard) { parts.push(`<span class="it debuff">${icon('carte')}</span>`); said.push(`glisse ${m.addCard.n} Dettes dans ton deck`); }
  if (m.summon) { parts.push(`<span class="it buff">${icon('invoc')}</span>`); said.push('appelle un renfort'); }
  return `<span class="intent ${danger >= 12 ? 'heavy' : ''}">${parts.join('')}<span class="tip"><b>${esc(m.name)}</b>${esc(said.join(', ').replace(/^./, (x) => x.toUpperCase()))}.</span></span>`;
}

function enemiesPanel(c) {
  const targeting = ui.selected !== null;
  queueMicrotask(() => c.enemies.forEach((e) => { if (e.hp <= 0) ui.stamped.add(e.uid); }));
  return `<section class="foes" aria-label="Adversaires">${c.enemies.map((e, i) => `
    <button class="foe ${e.hp <= 0 ? 'dead' : ''} ${e.elite ? 'elite' : ''} ${e.boss ? 'boss' : ''} ${targeting && e.hp > 0 ? 'targetable' : ''}"
      data-enemy="${e.uid}" ${e.hp <= 0 ? 'disabled' : ''} aria-label="${esc(e.name)}, ${e.hp} sur ${e.max}" style="--tilt:${((hash(e.uid) - 0.5) * 3.2).toFixed(2)}deg;--i:${i}">
      ${e.hp > 0 ? intentHTML(e, c) : '<span class="intent gone">hors combat</span>'}
      <span class="poster">
        <span class="pin" aria-hidden="true"></span>
        <span class="f-art ${c.enemies.slice(0, i).some((x) => x.id === e.id) ? 'mirror' : ''}" style="background-image:url(assets/img/foes/${e.id}.jpg)"></span>
        ${e.block ? `<span class="f-block">${icon('garde')}<b>${e.block}</b></span>` : ''}
        <span class="f-name">${esc(e.name)}</span>
        <span class="f-hp">${bar(`e:${e.uid}`, e.hp, e.max, 'foe-bar')}<span class="f-hp-num"><b>${e.hp}</b><small>/${e.max}</small></span></span>
        <span class="chips">${statusChips(e.st)}</span>
        ${e.hp <= 0 ? `<span class="stamp ${ui.stamped.has(e.uid) ? 'old' : ''}">Réglé</span>` : ''}
      </span>
    </button>`).join('')}</section>`;
}

function handHTML(c) {
  const n = c.hand.length;
  let k = 0;
  const html = c.hand.map((card, i) => {
    const off = i - (n - 1) / 2;
    const fresh = !ui.seen.has(card.uid);
    const style = `--rot:${(off * 2).toFixed(2)}deg;--lift:${(off * off * 2).toFixed(1)}px;--d:${fresh ? (k++) * 70 : 0}ms`;
    const h = cardHTML(card, { mode: c.mode, playable: isPlayable(run, card) && !ui.busy, idx: i, selected: ui.selected === i, style });
    return fresh ? h.replace('class="card ', 'class="card fresh ') : h;
  }).join('');
  c.hand.forEach((card) => ui.seen.add(card.uid));
  // Une carte défaussée puis repiochée doit pouvoir être redistribuée.
  for (const uid of [...ui.seen]) if (!c.hand.some((x) => x.uid === uid)) ui.seen.delete(uid);
  return html;
}

function renderCombat() {
  const c = run.combat;
  const canSaut = run.relics.includes('fragment') && !c.sautUsed && !ui.busy;
  const stage = ui.stage ? `<div class="stage-item ${ui.stage.cls || ''}">${ui.stage.html}</div>` : '';
  return `
  ${hud()}
  <main class="combat-screen mode-${c.mode} ${ui.busy && !ui.intro ? 'enemy-phase' : ''} ${ui.intro ? 'intro' : ''}">
    <div class="combat-bg" style="background-image:url(${img(c.bg)})"></div>
    <div class="combat-head"><h2>${esc(c.title)}</h2><span class="turn">Tour ${c.turn}</span></div>
    <div class="arena">
      ${crewPanel(c)}
      <div class="stage" data-stage>${stage}</div>
      ${enemiesPanel(c)}
    </div>
    <footer class="tableau">
      <div class="orders" aria-label="Ordres : ${c.orders} sur ${c.maxOrders}">
        <span class="orders-seal ${c.orders === 0 ? 'spent' : ''}"><b>${c.orders}</b><small>/${c.maxOrders}</small></span>
        <span class="orders-label">Ordres</span>
      </div>
      <button class="pile draw" data-action="pile-draw" aria-label="Voir la pioche"><span class="pile-back">${c.draw.length > 1 ? '<i></i>' : ''}${c.draw.length > 0 ? '<i></i>' : ''}</span><b>${c.draw.length}</b><span>Pioche</span></button>
      <div class="hand" style="--n:${c.hand.length}">${handHTML(c)}</div>
      <button class="pile discard" data-action="pile-discard" aria-label="Voir la défausse"><span class="pile-back">${c.discard.length > 1 ? '<i></i>' : ''}${c.discard.length > 0 ? '<i></i>' : ''}</span><b>${c.discard.length}</b><span>Défausse</span></button>
      <div class="turn-actions">
        ${run.relics.includes('fragment') ? `<button class="saut ${canSaut ? 'ready' : ''}" data-action="saut" ${canSaut ? '' : 'disabled'} title="Pioche 2 cartes, +1 Ordre, Cicatrice +1. Une fois par combat.">${icon('coeur')}<b>${c.sautUsed ? 'Saut utilisé' : 'Saut du Cœur'}</b></button>` : ''}
        <button class="btn-primary end-turn ${!ui.busy && !c.hand.some((x) => isPlayable(run, x)) ? 'nudge' : ''}" data-action="end" ${ui.busy ? 'disabled' : ''}>${ui.busy ? 'Tour ennemi…' : 'Fin du tour'}</button>
      </div>
      ${ui.selected !== null ? '<p class="target-hint">Choisis une cible <span>Échap pour annuler</span></p>' : ''}
    </footer>
    <div class="play-line" style="bottom:calc(var(--card-h) + 70px)"><span>Relâcher ici pour jouer</span></div>
  </main>`;
}

function clickCard(i) {
  const c = run.combat;
  if (!c) return;
  if (ui.busy || ui.feeding || c.over) return;
  const card = c.hand[i];
  if (!card) return;
  if (!isPlayable(run, card)) {
    sfx('nope');
    const owner = CARDS[card.id].owner;
    const down = owner && run.crew.find((p) => p.id === owner).hp <= 0;
    flashHint(down ? `${PIRATES[owner].short} est à terre : ses cartes attendront.` : 'Pas assez d\'Ordres pour cette carte.');
    const el = app.querySelector(`[data-hand="${i}"]`); if (el) { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); }
    return;
  }
  if (ui.selected === i) { ui.selected = null; render(); return; }
  const alive = c.enemies.filter((e) => e.hp > 0);
  if (cardNeedsTarget(card.id, c.mode) && alive.length > 1) { sfx('pick'); ui.selected = i; render(); aimFromSelected(lastPointer.x, lastPointer.y); return; }
  doPlay(i, cardNeedsTarget(card.id, c.mode) ? alive[0]?.uid : null);
}

async function flyCard(i, targetUid) {
  if (reduceMotion) return;
  const el = app.querySelector(`[data-hand="${i}"]`);
  if (!el) return;
  const from = el.getBoundingClientRect();
  const tEl = targetUid ? app.querySelector(`[data-enemy="${targetUid}"] .poster`) : app.querySelector('[data-stage]');
  const to = tEl ? tEl.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
  sfx('play');
  const ghost = el.cloneNode(true);
  ghost.classList.add('flying', 'card-ghost');
  ghost.classList.remove('dragging', 'aiming', 'fresh');
  Object.assign(ghost.style, { position: 'fixed', left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, margin: 0, zIndex: 60, translate: 'none', rotate: 'none', scale: 'none', animation: 'none' });
  document.body.appendChild(ghost);
  el.style.visibility = 'hidden';
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const anim = ghost.animate([
    { transform: 'translate(0,0) rotate(0) scale(1)', opacity: 1 },
    { transform: `translate(${dx * 0.55}px, ${dy * 0.55 - 40}px) rotate(${dx > 0 ? 6 : -6}deg) scale(0.8)`, opacity: 1, offset: 0.6 },
    { transform: `translate(${dx}px, ${dy}px) rotate(${dx > 0 ? 10 : -10}deg) scale(0.35)`, opacity: 0 },
  ], { duration: 360, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)' });
  await anim.finished.catch(() => {});
  ghost.remove();
}

async function doPlay(i, target) {
  const c = run.combat;
  if (!c || ui.busy || ui.feeding || c.over) return;
  ui.selected = null;
  ui.busy = true;
  await flyCard(i, target);
  if (playCard(run, R, i, target)) run.stats.cards++;
  ui.busy = false;
  ui.stage = null;
  render();
  ui.feeding = true;
  await playFeed();
  ui.feeding = false;
  if (c.over && run.combat === c) finishCombat();
}

async function doEndTurn() {
  const c = run.combat;
  if (!c) return;
  if (ui.busy || ui.feeding || c.over) return;
  ui.busy = true;
  ui.selected = null;
  await discardHand();
  endPlayerTurn(run, R);
  ui.stage = { html: '<span class="banner foe-turn">Tour ennemi</span>', cls: 'banner-wrap' };
  render();
  sfx('enemy');
  await playFeed();
  await wait(500);
  for (const e of c.enemies) {
    if (c.over) break;
    if (e.hp <= 0) continue;
    enemyAct(run, R, e);
    render();
    markActing(e.uid);
    sfx('lunge');
    await playFeed();
    await wait(380);
  }
  if (!c.over) endEnemyTurn(run, R);
  if (!c.over) {
    ui.stage = { html: `<span class="banner">Tour ${c.turn}</span>`, cls: 'banner-wrap' };
    const hand = c.hand; c.hand = [];
    render();
    sfx('turn');
    await playFeed();
    await wait(650);
    c.hand = hand;
  }
  ui.busy = false;
  ui.stage = null;
  render();
  drawSounds();
  if (c.over && run.combat === c) finishCombat();
}

// La main part vers la défausse, carte par carte.
async function discardHand() {
  const cards = [...app.querySelectorAll('.hand .card')];
  const pile = app.querySelector('.pile.discard') || app.querySelector('.end-turn');
  if (!cards.length || !pile || reduceMotion) return;
  const to = pile.getBoundingClientRect();
  cards.forEach((el, i) => {
    const r = el.getBoundingClientRect();
    const dx = to.left + to.width / 2 - (r.left + r.width / 2);
    const dy = to.top + to.height / 2 - (r.top + r.height / 2);
    el.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) rotate(${20 + i * 6}deg) scale(0.3)`, opacity: 0 }],
      { duration: 340, delay: i * 45, easing: 'cubic-bezier(0.5, 0, 0.75, 0)', fill: 'forwards' });
    setTimeout(() => sfx('draw'), i * 45);
  });
  await wait(340 + cards.length * 45);
}

function drawSounds() {
  const fresh = app.querySelectorAll('.hand .card.fresh').length;
  for (let i = 0; i < fresh; i++) setTimeout(() => sfx('draw'), 40 + i * 70);
}

function markActing(uid) {
  const el = app.querySelector(`[data-enemy="${uid}"]`);
  if (el) el.classList.add('acting');
}

// Rejoue les événements visuels du moteur : chiffres flottants, dés, secousses.
async function playFeed() {
  const c = run.combat;
  if (!c) return;
  const feed = c.feed.splice(0);
  for (const ev of feed) {
    let el = null; let txt = null; let cls = ''; let big = false;
    const stage = app.querySelector('[data-stage]');
    if (ev.type === 'hit') { el = app.querySelector(`[data-enemy="${ev.uid}"] .poster`); txt = ev.n ? `−${ev.n}` : 'Paré'; cls = ev.n ? 'dmg' : 'parried'; big = ev.n >= 12; sfx(!ev.n ? 'parry' : big ? 'heavy' : 'slash'); if (ev.n) sparks(el, big ? 14 : 8, true); }
    if (ev.type === 'wound') { el = app.querySelector(`[data-pirate="${ev.id}"]`); txt = `−${ev.n}`; cls = 'dmg'; big = ev.n >= 10; sfx(big ? 'heavy' : 'hurt'); }
    if (ev.type === 'hull') { el = app.querySelector('[data-hull]'); txt = `−${ev.n}`; cls = 'dmg'; big = ev.n >= 10; sfx('hull'); }
    if (ev.type === 'parry') { el = app.querySelector('[data-guard]'); txt = `${ev.n} paré`; cls = 'parried'; sfx('parry'); sparks(el, 6); }
    if (ev.type === 'block') { el = app.querySelector('[data-guard]'); txt = `+${ev.n}`; cls = 'guard'; sfx('block'); }
    if (ev.type === 'repair') { el = app.querySelector('[data-hull]'); txt = `+${ev.n}`; cls = 'heal'; sfx('block'); }
    if (ev.type === 'gold') { el = app.querySelector('.hud-stats'); txt = `${ev.n > 0 ? '+' : '−'}${Math.abs(ev.n)} doublons`; cls = 'gold'; sfx('coin'); }
    if (ev.type === 'orders') { el = app.querySelector('.orders-seal'); txt = `+${ev.n}`; cls = 'guard'; sfx('orders'); el?.classList.add('pop'); }
    if (ev.type === 'cohesion') { el = app.querySelector('.cohesion'); txt = `Cohésion ${ev.n > 0 ? '+' : '−'}${Math.abs(ev.n)}`; cls = ev.n > 0 ? 'heal' : 'dmg'; sfx(ev.n > 0 ? 'buff' : 'fail'); }
    if (ev.type === 'ko') { el = app.querySelector(`[data-pirate="${ev.id}"]`); txt = 'À terre'; cls = 'dmg'; sfx('ko'); }
    if (ev.type === 'status' && ev.uid) { el = app.querySelector(`[data-enemy="${ev.uid}"] .poster`); txt = `${STATUSES[ev.s].name} ${ev.n}`; cls = 'status'; sfx('status'); }
    if (ev.type === 'status' && !ev.uid) { el = app.querySelector('.crew-status'); txt = `${STATUSES[ev.s].name} ${ev.n}`; cls = STATUSES[ev.s].good ? 'guard' : 'status'; sfx(STATUSES[ev.s].good ? 'buff' : 'status'); }
    if (ev.type === 'shuffle') sfx('shuffle');
    if (ev.type === 'summon') sfx('enemy');
    if (ev.type === 'fall') { const f = app.querySelector(`[data-enemy="${ev.uid}"]`); if (f) f.classList.add('falling'); sfx('fall'); setTimeout(() => sfx('stamp'), 380); }
    if (ev.type === 'act' && stage) { stage.innerHTML = `<div class="stage-item"><span class="announce">${esc(ev.name)}</span></div>`; }
    if (ev.type === 'saut' && stage) {
      sfx('heart');
      stage.innerHTML = '<div class="stage-item"><span class="announce heart">Le Cœur s\'ouvre. Le ciel se fend un peu.</span></div>';
      app.querySelector('.combat-screen')?.classList.add('rift');
    }
    if (ev.type === 'roll' && stage) {
      stage.innerHTML = `<div class="stage-item">${diceHTML(ev.res)}</div>`;
      await spinDice(stage.querySelector('.roll'), ev.res.nat);
      await wait(550);
    }
    if (el && txt) {
      if (cls === 'dmg') { el.classList.remove('shake', 'hit'); void el.offsetWidth; el.classList.add('shake', 'hit'); }
      if (big && !reduceMotion) { const s = app.querySelector('.combat-screen'); if (s) { s.classList.remove('quake'); void s.offsetWidth; s.classList.add('quake'); } }
      floatText(el, txt, cls, big);
      await wait(140);
    }
  }
  settleBars();
}

function sparks(el, n, red = false) {
  if (!el || reduceMotion) return;
  const r = el.getBoundingClientRect();
  const cx = r.left + r.width / 2; const cy = r.top + r.height * 0.42;
  for (let i = 0; i < n; i++) {
    const s = document.createElement('span');
    s.className = `spark ${red ? 'red' : ''}`;
    s.style.left = `${cx}px`; s.style.top = `${cy}px`;
    document.body.appendChild(s);
    const a = Math.random() * Math.PI * 2; const d = 40 + Math.random() * 90;
    s.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d + 30}px)) scale(0.2)`, opacity: 0 }],
      { duration: 500 + Math.random() * 300, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' }).finished.then(() => s.remove(), () => s.remove());
  }
}

function floatText(el, txt, cls, big) {
  const r = el.getBoundingClientRect();
  const f = document.createElement('span');
  f.className = `float ${cls} ${big ? 'big' : ''}`;
  f.textContent = txt;
  f.style.left = `${r.left + r.width / 2 + (Math.random() - 0.5) * 30}px`;
  f.style.top = `${r.top + Math.min(50, r.height / 3)}px`;
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 1400);
}

function flashHint(t) {
  const stage = app.querySelector('[data-stage]');
  if (stage) stage.innerHTML = `<div class="stage-item"><span class="announce soft">${esc(t)}</span></div>`;
}

function finishCombat() {
  const c = run.combat;
  if (!c) return;
  if (c.over === 'mutiny') return showEnding('mutinerie');
  if (c.over === 'lose') return showEnding(c.mode === 'naval' ? 'naufrage' : 'defaite');
  run.stats.fights++;
  const revived = [];
  run.crew.forEach((p) => { if (p.hp <= 0) { p.hp = Math.ceil(p.max * 0.2); revived.push(PIRATES[p.id].short); } });
  if (run.relics.includes('rhum')) run.crew.forEach((p) => { p.hp = Math.min(p.max, p.hp + 4); });
  const kind = c.kind;
  run.combat = null;
  if (kind === 'boss') return showEnding('victoire');
  const goldGain = kind === 'elite' ? rint(R, 30, 40) : kind === 'prologue' ? 15 : rint(R, 12, 20);
  run.gold += goldGain;
  const choices = [];
  const pool = rewardPool();
  while (choices.length < 3) { const id = pickWeighted(pool, kind === 'elite'); if (!choices.includes(id)) choices.push(id); }
  let relic = null;
  if (kind === 'elite') {
    const free = Object.keys(RELICS).filter((k) => k !== 'fragment' && !run.relics.includes(k));
    if (free.length) { relic = pick(R, free); run.relics.push(relic); }
  }
  ui.reward = { gold: goldGain, choices, relic, revived, title: c.title };
  ui.screen = 'reward';
  sfx('victory');
  setTimeout(() => sfx('coin'), 500);
  save();
  render();
}

function rewardPool() {
  return Object.keys(CARDS).filter((id) => ['commune', 'rare'].includes(CARDS[id].rarity));
}
function pickWeighted(pool, elite) {
  const rares = pool.filter((id) => CARDS[id].rarity === 'rare');
  const commons = pool.filter((id) => CARDS[id].rarity === 'commune');
  return R() < (elite ? 0.4 : 0.15) ? pick(R, rares) : pick(R, commons);
}

function renderReward() {
  const rw = ui.reward;
  return `
  ${hud()}
  <main class="reward-screen">
    <header class="reward-head">
      <p class="kicker">Victoire : ${esc(rw.title)}</p>
      <h2>Le butin du combat</h2>
      <ul class="loot">
        <li>${icon('doublon')}<span><b>+${rw.gold} doublons</b></span></li>
        ${rw.relic ? `<li class="loot-relic">${icon(RELICS[rw.relic].glyph)}<span><b>${esc(RELICS[rw.relic].name)}</b><small>${esc(RELICS[rw.relic].desc)}</small></span></li>` : ''}
        ${rw.revived.length ? `<li>${icon('pavillon')}<span>On ne laisse personne derrière : <b>${esc(rw.revived.join(', '))}</b> se relève.</span></li>` : ''}
      </ul>
    </header>
    <section class="reward-pick">
      <h3>Choisis une carte pour ton deck</h3>
      <div class="offer reveal">${rw.choices.map((id, i) => cardHTML(id, { both: true, attr: `data-take="${id}"`, style: `--d:${150 + i * 130}ms` })).join('')}</div>
      <div class="row-actions center"><button class="btn-ghost" data-action="skip">Ne rien prendre</button></div>
    </section>
  </main>`;
}

// ------------------------------------------------------------------ Marchand

function showShop() {
  const disc = run.relics.includes('carnet') ? 0.75 : 1;
  const pool = rewardPool();
  const cards = [];
  while (cards.length < 5) { const id = pickWeighted(pool, false); if (!cards.find((c) => c.id === id)) cards.push({ id, price: Math.round((CARDS[id].rarity === 'rare' ? 85 : 50) * disc), sold: false }); }
  const free = shuffle(R, Object.keys(RELICS).filter((k) => k !== 'fragment' && !run.relics.includes(k))).slice(0, 2);
  ui.shop = {
    cards, relics: free.map((id) => ({ id, price: Math.round(RELICS[id].price * disc), sold: false })),
    services: [
      { id: 'remove', label: 'Retirer une carte du deck', price: Math.round(60 * disc), used: false },
      { id: 'repair', label: 'Calfater la coque (+15)', price: Math.round(25 * disc), used: false },
      { id: 'heal', label: 'Soins de taverne (+8 PV à chacun)', price: Math.round(25 * disc), used: false },
    ],
    removing: false,
  };
  ui.screen = 'shop';
  render();
}

function renderShop() {
  const s = ui.shop;
  if (s.removing) {
    return `${hud()}<main class="reward-screen"><header class="reward-head"><p class="kicker">Marchand</p><h2>Quelle carte retirer ?</h2></header>
      <section class="reward-pick"><div class="offer">${run.deck.map((c) => cardHTML(c, { both: true, attr: `data-remove="${c.uid}"`, tip: false })).join('')}</div>
      <div class="row-actions center"><button class="btn-ghost" data-action="cancel-remove">Annuler</button></div></section></main>`;
  }
  const port = ui.returnTo === 'port';
  return `
  ${hud()}
  <main class="shop-screen">
    <header class="shop-head" style="background-image:url(${img(port ? 'rouille-basse' : 'bazar')})">
      <div>
        <p class="kicker">${port ? 'Le marché de Rouille-Basse' : 'Rencontre en route'}</p>
        <h2>${port ? 'Les étals du port franc' : 'Un marchand ambulant'}</h2>
        <p class="sub">${icon('doublon')} ${run.gold} doublons en poche${run.relics.includes('carnet') ? ', rabais du carnet de quarante ports' : ''}</p>
      </div>
      <button class="btn-primary" data-action="leave-shop">${port ? 'Retour au port' : 'Reprendre la route'}</button>
    </header>
    <section class="stall">
      <h3>Cartes</h3>
      <div class="offer">${s.cards.map((c, i) => c.sold ? '<div class="card-slot sold"><span>Vendu</span></div>' : cardHTML(c.id, { both: true, price: c.price, playable: run.gold >= c.price, attr: `data-buy="${i}"` })).join('')}</div>
    </section>
    <section class="stall two">
      <div class="wares">
        <h3>Trésors</h3>
        ${s.relics.map((r, i) => `<button class="ware" data-relicbuy="${i}" ${r.sold || run.gold < r.price ? 'disabled' : ''}>${icon(RELICS[r.id].glyph)}<span><b>${esc(RELICS[r.id].name)}</b><small>${esc(RELICS[r.id].desc)}</small></span><em>${r.sold ? 'Vendu' : `${icon('doublon')}${r.price}`}</em></button>`).join('') || '<p class="sub">Plus rien d\'intéressant.</p>'}
      </div>
      <div class="wares">
        <h3>Services</h3>
        ${s.services.map((v, i) => `<button class="ware" data-service="${i}" ${v.used || run.gold < v.price ? 'disabled' : ''}>${icon(v.id === 'remove' ? 'deck' : v.id === 'repair' ? 'coque' : 'rhum')}<span><b>${esc(v.label)}</b></span><em>${v.used ? 'Fait' : `${icon('doublon')}${v.price}`}</em></button>`).join('')}
      </div>
    </section>
  </main>`;
}

// ------------------------------------------------------------------ Mouillage

function showRest() { ui.screen = 'rest'; ui.rest = null; render(); }

function renderRest() {
  const done = ui.rest;
  const opts = [
    { id: 'hull', title: 'Radouber la coque', text: `Rosso et Gorrath reprennent le bordage. +${Math.round(run.maxHull * 0.35)} Coque.`, glyph: 'coque' },
    { id: 'heal', title: 'Panser les blessures', text: 'Chaque pirate récupère 35 % de ses PV.', glyph: 'rhum' },
    { id: 'tale', title: 'Veillée au rhum', text: 'Sunny raconte une histoire de Flint. Cohésion +1.', glyph: 'pavillon' },
  ];
  return `
  ${hud()}
  <main class="event-screen">
    <figure class="event-art"><span class="event-art-img" style="background-image:url(${img('phare')})"></span></figure>
    <article class="folio">
      <p class="kicker">Mouillage</p>
      <h2>Une nuit à l'abri</h2>
      <div class="read-aloud"><p>La Veuve Rouge jette l'ancre dans l'ombre d'un astéroïde. Personne ne vous cherchera ici, pas cette nuit. Une seule chose à faire avant le quart du matin.</p></div>
      ${done ? `<div class="outcome revealed"><div class="outcome-body"><p class="outcome-text">${esc(done)}</p><button class="btn-primary" data-action="to-map">Reprendre la route</button></div></div>`
        : `<ol class="choices">${opts.map((o) => `<li><button class="choice" data-rest="${o.id}"><span class="c-label">${esc(o.title)}</span><span class="c-detail">${fmt(o.text)}</span><span class="c-who"><span class="c-d20">${icon(o.glyph)}</span></span></button></li>`).join('')}</ol>`}
    </article>
  </main>`;
}

function doRest(id) {
  if (id === 'hull') { run.hull = Math.min(run.maxHull, run.hull + Math.round(run.maxHull * 0.35)); ui.rest = 'Au matin, la coque sonne juste sous le marteau.'; }
  if (id === 'heal') { run.crew.forEach((p) => { p.hp = Math.min(p.max, Math.max(p.hp, 0) + Math.round(p.max * 0.35)); }); ui.rest = 'Bandages, rhum et silence. L\'équipage se relève, un peu plus fort.'; }
  if (id === 'tale') { changeCohesion(run, 1); ui.rest = `Sunny lève son verre : ${pick(R, RUMEURS)} Tout le monde rit, puis plus personne ne rit. Mais vous êtes ensemble.`; }
  save();
  render();
}

// ------------------------------------------------------------------ Fins

const ENDINGS = {
  victoire: { kicker: 'Fin de l\'Acte I', title: 'Le port est derrière vous', img: 'carte', win: true,
    text: ['Maître Corbel s\'effondre sur les pavés de Rouille-Basse, son registre éparpillé dans le caniveau. La Compagnie a perdu une bataille. Elle n\'a pas perdu la guerre.', 'À bord de la Veuve Rouge, l\'éclat pulse plus fort, toujours dans la même direction. Quelque part à l\'est, un phare balaie les tempêtes. Plus loin, un bazar cousu de voiles. Et tout au bout de la carte, le Cimetière.', 'L\'Acte II arrive : le Phare de Kareth, le Relais des Pendus, la Gueule d\'Ébène, et le deuxième fragment.'] },
  vendu: { kicker: 'Une fin possible', title: 'Le vendre', img: 'rouille-basse',
    text: ['Trois cents doublons. Une fortune immédiate, et un pouvoir terrible entre d\'autres mains.', 'La Vipère d\'Ambre lève l\'ancre le soir même. Vous ne saurez jamais ce que Barbara a trouvé au bout de la carte.'] },
  defaite: { kicker: 'Fin de course', title: 'Tous à terre', img: 'cale',
    text: ['Le dernier pirate de la Veuve Rouge tombe. L\'éclat roule sur le pont, tiède, et une main gantée de la Compagnie le ramasse.', 'Dans les tavernes, on parlera peut-être de vous. Une fois.'] },
  naufrage: { kicker: 'Fin de course', title: 'La Veuve Rouge sombre', img: 'cimetiere',
    text: ['La coque cède dans un long gémissement de bois et de laiton. Les voiles solaires s\'éteignent une à une.', 'Une épave de plus, quelque part entre deux étoiles.'] },
  mutinerie: { kicker: 'Fin de course', title: 'Mutinerie', img: 'relais',
    text: ['Partages injustes, mensonges, camarades abandonnés. Ce soir, l\'équipage vote. Le capitaine n\'est plus le capitaine.', 'Le Code des pirates est clair : un capitaine qui trahit les siens mérite la mutinerie.'] },
};

function showEnding(id) {
  sfx(id === 'victoire' ? 'victory' : id === 'vendu' ? 'coin' : 'defeat');
  ui.ending = id;
  ui.screen = 'ending';
  clearSave();
  render();
}

function renderEnding() {
  const e = ENDINGS[ui.ending];
  return `
  <main class="ending-screen ${e.win ? 'win' : 'loss'}">
    <figure class="ending-art"><span class="event-art-img" style="background-image:url(${img(e.img)})"></span></figure>
    <article class="folio">
      <p class="kicker">${esc(e.kicker)}</p>
      <h2>${esc(e.title)}</h2>
      <div class="read-aloud">${e.text.map((t) => `<p>${esc(t)}</p>`).join('')}</div>
      ${run ? `<dl class="tally"><div><dt>Combats gagnés</dt><dd>${run.stats.fights}</dd></div><div><dt>Cartes au deck</dt><dd>${run.deck.length}</dd></div><div><dt>Doublons</dt><dd>${run.gold}</dd></div><div><dt>Cicatrice</dt><dd>${run.cicatrice}</dd></div></dl>` : ''}
      <div class="row-actions"><button class="btn-primary" data-action="new">Nouvelle course</button><button class="btn-ghost" data-action="title">Écran titre</button></div>
    </article>
  </main>`;
}

// ------------------------------------------------------------------ Panneaux

function renderOverlay() {
  if (!ui.overlay) return '';
  if (ui.overlay === 'code') {
    return `<div class="overlay" role="dialog" aria-label="Le Code des pirates"><div class="overlay-inner narrow"><header class="overlay-head"><h2>Le Code des pirates</h2><button class="btn-ghost" data-action="close">Fermer</button></header>
      <div class="code-grid">
        <section><h3>Le deck, c'est l'équipage</h3><p>Chaque carte appartient à Sunny, Gorrath, Kiri'Vex ou Rosso. Un pirate à terre ne peut plus jouer ses cartes jusqu'à la fin du combat. Après la bataille, on ne laisse personne derrière : il se relève.</p></section>
        <section><h3>Pont et naval</h3><p>Sur le pont, chaque ennemi annonce le pirate qu'il vise, et la <b>Garde</b> protège tout l'équipage. En mer, tout frappe la <b>Coque</b> du navire, et la Garde la protège.</p></section>
        <section><h3>Les Ordres</h3><p>Trois par tour. Le sceau de cire d'une carte indique son coût. Ce qui reste en main est défaussé à la fin du tour.</p></section>
        <section><h3>Les Jets</h3><p>Certaines cartes lancent 1d20 + la statistique du pirate. Atteindre le chiffre indiqué, c'est réussi. Un 20 réussit toujours, un 1 rate toujours.</p></section>
        <section><h3>La Cohésion</h3><p>Partages équitables et bonnes décisions la font monter, trahisons et mensonges la font baisser. À 0, c'est la mutinerie.</p></section>
        <section><h3>Le Cœur</h3><p>Le fragment permet un <b>Saut</b> par combat. Mais chaque saut fend un peu le ciel : la <b>Cicatrice</b> grandit, et les ennemis deviennent plus hardis.</p></section>
      </div></div></div>`;
  }
  if (ui.overlay === 'pile-draw' || ui.overlay === 'pile-discard') {
    const c = run.combat;
    const list = ui.overlay === 'pile-draw' ? [...c.draw].sort((a, b) => CARDS[a.id].name.localeCompare(CARDS[b.id].name)) : [...c.discard].reverse();
    return `<div class="overlay" role="dialog"><div class="overlay-inner"><header class="overlay-head"><h2>${ui.overlay === 'pile-draw' ? 'La pioche' : 'La défausse'} <small>${list.length} cartes${ui.overlay === 'pile-draw' ? ', ordre caché' : ''}</small></h2><button class="btn-ghost" data-action="close">Fermer</button></header>
      <div class="offer">${list.map((x) => cardHTML(x, { mode: c.mode, tip: false })).join('') || '<p class="sub">Vide.</p>'}</div></div></div>`;
  }
  const groups = CREW_ORDER.map((id) => {
    const cards = run.deck.filter((c) => CARDS[c.id].owner === id);
    const P = PIRATES[id];
    const stats = Object.entries(P.stats).map(([k, v]) => `<span class="${v >= 3 ? 'hi' : ''}"><small>${STATS[k]}</small>${v}</span>`).join('');
    return `<section class="deck-group"><header><span class="face" style="background-image:url(${P.img})"></span><div><h3>${esc(P.name)} <small>${esc(P.role)}</small></h3><p class="quote">${esc(P.quote)}</p><p class="statline">${stats}</p></div></header>
      <div class="offer">${cards.map((c) => cardHTML(c, { both: true, tip: false })).join('')}</div></section>`;
  }).join('');
  return `<div class="overlay" role="dialog" aria-label="Deck de l'équipage"><div class="overlay-inner"><header class="overlay-head"><h2>Le deck de la Veuve Rouge <small>${run.deck.length} cartes</small></h2><button class="btn-ghost" data-action="close">Fermer</button></header>${groups}</div></div>`;
}

// ------------------------------------------------------------------ Entrées

app.addEventListener('click', (ev) => {
  unlock();
  if (dragState.suppressClick) { dragState.suppressClick = false; return; }
  if (ev.target.classList.contains('overlay')) { ui.overlay = null; render(); return; }
  const t = ev.target.closest('button, [data-action]');
  if (!t || t.disabled) return;
  const d = t.dataset;
  if (d.action && !['end', 'saut'].includes(d.action)) sfx('click');
  if (d.choice !== undefined || d.rest || d.take || d.buy !== undefined || d.relicbuy !== undefined || d.service !== undefined) sfx(d.buy !== undefined || d.relicbuy !== undefined || d.service !== undefined ? 'coin' : 'click');
  if (d.action) {
    switch (d.action) {
      case 'new': goLandscape(); clearSave(); ui.overlay = null; newRun(); return;
      case 'mute': toggleSound(); if (soundOn()) sfx('click'); return render();
      case 'resume': run = loadSave(); run.combat = null; return showMap();
      case 'title': ui.screen = 'title'; return render();
      case 'deck': ui.overlay = 'deck'; return render();
      case 'code': ui.overlay = 'code'; return render();
      case 'pile-draw': case 'pile-discard': ui.overlay = d.action; return render();
      case 'close': ui.overlay = null; return render();
      case 'continue': return follow(ui.event.result.next);
      case 'end': return run?.combat ? doEndTurn() : undefined;
      case 'saut': if (!ui.busy && run?.combat && useSaut(run, R)) { render(); playFeed(); } return;
      case 'skip': return showMap();
      case 'to-map': return showMap();
      case 'leave-shop': return ui.returnTo === 'port' ? showEvent('rouillebasse') : showMap();
      case 'cancel-remove': ui.shop.removing = false; return render();
      default: return;
    }
  }
  if (ui.busy) return;
  if (d.node) return enterNode(d.node);
  if (d.choice !== undefined) return chooseEvent(Number(d.choice));
  if (d.hand !== undefined) return clickCard(Number(d.hand));
  if (d.enemy !== undefined && ui.selected !== null) return doPlay(ui.selected, d.enemy);
  if (d.take) {
    sfx('pick');
    run.deck.push({ uid: newUid(), id: d.take });
    t.animate([{ transform: 'none' }, { transform: 'translateY(-40px) scale(1.1)', opacity: 0 }], { duration: 320, easing: 'cubic-bezier(0.5,0,0.75,0)', fill: 'forwards' });
    setTimeout(showMap, 300);
    return;
  }
  if (d.rest) return doRest(d.rest);
  if (d.buy !== undefined) {
    const c = ui.shop.cards[Number(d.buy)];
    if (c && !c.sold && run.gold >= c.price) { run.gold -= c.price; c.sold = true; run.deck.push({ uid: newUid(), id: c.id }); save(); render(); }
    return;
  }
  if (d.relicbuy !== undefined) {
    const r = ui.shop.relics[Number(d.relicbuy)];
    if (r && !r.sold && run.gold >= r.price) { run.gold -= r.price; r.sold = true; run.relics.push(r.id); save(); render(); }
    return;
  }
  if (d.service !== undefined) {
    const v = ui.shop.services[Number(d.service)];
    if (!v || v.used || run.gold < v.price) return;
    if (v.id === 'remove') { ui.shop.removing = true; return render(); }
    run.gold -= v.price; v.used = true;
    if (v.id === 'repair') run.hull = Math.min(run.maxHull, run.hull + 15);
    if (v.id === 'heal') run.crew.forEach((p) => { p.hp = Math.min(p.max, Math.max(p.hp, 0) + 8); });
    save(); render();
    return;
  }
  if (d.remove) {
    const v = ui.shop.services.find((x) => x.id === 'remove');
    const i = run.deck.findIndex((c) => c.uid === d.remove);
    if (i >= 0 && run.deck.length > 5) { run.deck.splice(i, 1); run.gold -= v.price; v.used = true; }
    ui.shop.removing = false; save(); render();
  }
});

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') {
    if (ui.overlay) { ui.overlay = null; render(); return; }
    if (ui.selected !== null) { ui.selected = null; render(); return; }
  }
  if (ui.screen !== 'combat' || ui.overlay || !run?.combat) return;
  if (/^[1-9]$/.test(ev.key)) clickCard(Number(ev.key) - 1);
  if (ev.key === 'e' || ev.key === 'E') doEndTurn();
});

// ------------------------------------------------------------------ Glisser les cartes

const dragState = { active: false, started: false, suppressClick: false };
const aim = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
aim.id = 'aim';
aim.innerHTML = '<path class="aim-path"/><polygon class="aim-head" points="0,-13 26,0 0,13 6,0"/>';
document.body.appendChild(aim);

function drawAim(sx, sy, ex, ey) {
  const cx = sx + (ex - sx) * 0.15; const cy = Math.min(sy, ey) - Math.abs(ex - sx) * 0.25 - 60;
  aim.querySelector('.aim-path').setAttribute('d', `M${sx} ${sy} Q${cx} ${cy} ${ex} ${ey}`);
  const ang = Math.atan2(ey - cy, ex - cx) * 180 / Math.PI;
  aim.querySelector('.aim-head').setAttribute('transform', `translate(${ex} ${ey}) rotate(${ang})`);
}

function endDrag(play) {
  const st = dragState;
  const el = st.el;
  aim.classList.remove('on', 'lock');
  app.querySelectorAll('.drop-target').forEach((x) => x.classList.remove('drop-target'));
  const screen = app.querySelector('.combat-screen');
  screen?.classList.remove('dragging-on', 'drop-ready');
  st.active = false;
  if (!play && el) {
    el.classList.remove('dragging', 'aiming', 'ready');
    el.style.translate = '';
    if (st.started) sfx('draw');
  }
}

app.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.hand .card');
  if (!el || e.button !== 0 || ui.busy || ui.feeding || ui.screen !== 'combat') return;
  unlock();
  const r = el.getBoundingClientRect();
  Object.assign(dragState, { active: true, started: false, el, i: Number(el.dataset.hand), x0: e.clientX, y0: e.clientY, cx: r.left + r.width / 2, cy: r.top + r.height / 2, hover: null, ready: false });
});

// Carte choisie au clic : la flèche part de la carte et suit le pointeur jusqu'à la cible.
const lastPointer = { x: innerWidth / 2, y: innerHeight / 2 };
function aimFromSelected(x, y) {
  const el = ui.selected !== null && !ui.busy ? app.querySelector('.hand .card.selected') : null;
  if (!el) { if (!dragState.active) aim.classList.remove('on', 'lock'); return; }
  const r = el.getBoundingClientRect();
  aim.classList.add('on');
  drawAim(r.left + r.width / 2, r.top + 10, x, y);
  const under = document.elementFromPoint(x, y)?.closest('[data-enemy]');
  aim.classList.toggle('lock', !!(under && !under.disabled));
}

document.addEventListener('pointermove', (e) => {
  lastPointer.x = e.clientX; lastPointer.y = e.clientY;
  const st = dragState;
  if (!st.active) { if (ui.selected !== null && ui.screen === 'combat') aimFromSelected(e.clientX, e.clientY); return; }
  const c = run?.combat;
  if (!c) { st.active = false; return; }
  const dx = e.clientX - st.x0; const dy = e.clientY - st.y0;
  if (!st.started) {
    if (Math.hypot(dx, dy) < 9) return;
    const card = c.hand[st.i];
    if (!card || !isPlayable(run, card)) { st.active = false; st.suppressClick = true; clickCard(st.i); return; }
    st.started = true;
    const alive = c.enemies.filter((x) => x.hp > 0);
    st.targeted = cardNeedsTarget(card.id, c.mode) && alive.length > 0;
    st.single = cardNeedsTarget(card.id, c.mode) ? alive[0]?.uid : null;
    ui.selected = null;
    app.querySelectorAll('.push-left, .push-right').forEach((x) => x.classList.remove('push-left', 'push-right'));
    st.el.classList.add('dragging');
    app.querySelector('.combat-screen')?.classList.add('dragging-on');
    const hand = app.querySelector('.hand').getBoundingClientRect();
    st.line = hand.top - 40;
    sfx('pick');
  }
  const above = e.clientY < st.line;
  st.aimedAbove = above;
  if (st.targeted && above) {
    if (!st.el.classList.contains('aiming')) {
      st.el.classList.add('aiming');
      st.el.style.translate = `${(innerWidth / 2 - st.cx) * 0.25}px -120px`;
      aim.classList.add('on');
    }
    const r = st.el.getBoundingClientRect();
    drawAim(r.left + r.width / 2, r.top + 10, e.clientX, e.clientY);
    const under = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-enemy]');
    const uid = under && !under.disabled ? under.dataset.enemy : null;
    if (uid !== st.hover) {
      app.querySelectorAll('.drop-target').forEach((x) => x.classList.remove('drop-target'));
      if (uid) { under.classList.add('drop-target'); sfx('hover'); }
      aim.classList.toggle('lock', !!uid);
      st.hover = uid;
    }
  } else {
    if (st.el.classList.contains('aiming')) { st.el.classList.remove('aiming'); aim.classList.remove('on', 'lock'); st.hover = null; app.querySelectorAll('.drop-target').forEach((x) => x.classList.remove('drop-target')); }
    st.el.style.translate = `${dx}px ${dy}px`;
    const ready = !st.targeted && above;
    if (ready !== st.ready) { st.ready = ready; st.el.classList.toggle('ready', ready); app.querySelector('.combat-screen')?.classList.toggle('drop-ready', ready); if (ready) sfx('hover'); }
  }
});

document.addEventListener('pointerup', () => {
  const st = dragState;
  if (!st.active) return;
  if (!st.started) { st.active = false; return; }
  st.suppressClick = true;
  setTimeout(() => { st.suppressClick = false; }, 60);
  if (st.targeted && st.hover) { const uid = st.hover; endDrag(true); doPlay(st.i, uid); return; }
  if (st.targeted && st.single && st.aimedAbove && run.combat.enemies.filter((x) => x.hp > 0).length === 1) { endDrag(true); doPlay(st.i, st.single); return; }
  if (!st.targeted && st.ready) { endDrag(true); doPlay(st.i, st.single); return; }
  endDrag(false);
});
document.addEventListener('pointercancel', () => { if (dragState.active) endDrag(false); });

// Survol : les cartes voisines s'écartent, petits bruits de papier.
let lastHover = null;
app.addEventListener('pointerover', (e) => {
  const el = e.target.closest('.hand .card, .node.reach, .choice:not(:disabled), .offer .card, .ware:not(:disabled), .foe.targetable');
  if (el === lastHover) return;
  lastHover = el;
  if (!el) return;
  sfx('hover', { throttle: 50 });
  if (el.matches('.hand .card') && !dragState.started) {
    const cards = [...el.parentElement.children];
    const k = cards.indexOf(el);
    cards.forEach((x, j) => { x.classList.toggle('push-left', j < k); x.classList.toggle('push-right', j > k); });
  }
});
app.addEventListener('pointerout', (e) => {
  const hand = e.target.closest('.hand');
  if (hand && !hand.contains(e.relatedTarget)) hand.querySelectorAll('.card').forEach((x) => x.classList.remove('push-left', 'push-right'));
});
document.addEventListener('keydown', unlock, { once: true });

// Accès de test et de débogage.
window.flint = {
  get run() { return run; }, get ui() { return ui; }, render, seed,
  start: () => { clearSave(); newRun(); },
  fight: (kind = 'boss', i = 0) => beginCombat({ ...(kind === 'boss' ? ENCOUNTERS.boss : ENCOUNTERS[kind][i]), kind }),
  event: (id) => showEvent(id), shop: () => { ui.returnTo = 'map'; showShop(); }, map: () => showMap(), rest: () => showRest(), ending: (id) => showEnding(id),
};

startSky(document.getElementById('sky'));

// Sur téléphone, plein écran et paysage quand le navigateur l'accepte (Android surtout).
function goLandscape() {
  if (!matchMedia('(pointer: coarse)').matches || document.fullscreenElement) return;
  const el = document.documentElement;
  if (!el.requestFullscreen) return;
  el.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
}

// Carte du voyage : survoler une route de la liste éclaire l'étape, et inversement.
app.addEventListener('pointerover', (e) => {
  if (ui.screen !== 'map') return;
  const el = e.target.closest('.way, .node.reach');
  app.querySelectorAll('.hint').forEach((x) => x.classList.remove('hint'));
  if (!el) return;
  const id = el.dataset.node;
  app.querySelectorAll(`[data-node="${id}"]`).forEach((x) => x.classList.add('hint'));
});

// Préchargement discret des illustrations : aucun fond ne doit apparaître « à vide ».
const PRELOAD = ['couverture', 'carte', 'cale', 'rouille-basse', 'phare', 'relais', 'gueule', 'bazar', 'brume', 'pulsar', 'cimetiere', 'sunny', 'gorrath', 'kirivex', 'rosso']
  .map(img).concat(['garde_aurelia', 'garde_compagnie', 'matelot', 'pillard', 'tromblon', 'cotre', 'sloop', 'sablerouge', 'creature', 'corbel'].map((f) => `assets/img/foes/${f}.jpg`));
const preload = () => PRELOAD.forEach((src) => { const i = new Image(); i.decoding = 'async'; i.src = src; });
if ('requestIdleCallback' in window) requestIdleCallback(preload, { timeout: 2500 }); else setTimeout(preload, 800);
render();
