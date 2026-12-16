// Le Cœur de Flint : boucle de partie et interface.
import { CARDS, PIRATES, CREW_ORDER, STARTER_DECK, ENCOUNTERS, RELICS, STATUSES, STATS, RUMEURS } from './data.js';
import { EVENTS, ROAD_EVENTS } from './events.js';
import {
  rng, rint, pick, shuffle, newUid, cardFace, cardNeedsTarget, startCombat, isPlayable, playCard, useSaut,
  endPlayerTurn, enemyAct, endEnemyTurn, intentDamage, living, rollD20, changeCohesion,
} from './engine.js';
import { icon } from './icons.js';

const SAVE_KEY = 'flint-run-v1';
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || (Date.now() % 2147483647);
const R = rng(seed);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((res) => setTimeout(res, reduceMotion ? Math.min(ms, 60) : ms));
const app = document.getElementById('app');

let run = null;
let ui = { screen: 'title', selected: null, busy: false, overlay: null, returnTo: null };

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const img = (name) => `assets/img/${name}.jpg`;

// ------------------------------------------------------------------ Partie

function newRun() {
  run = {
    seed,
    crew: CREW_ORDER.map((id) => ({ id, hp: PIRATES[id].hp, max: PIRATES[id].hp })),
    hull: 60, maxHull: 60, cohesion: 4, gold: 30, cicatrice: 0,
    relics: [], deck: STARTER_DECK.map((id) => ({ uid: newUid(), id })),
    map: buildMap(), pos: 'n0-0', flags: {}, stats: { fights: 0, cards: 0 },
    pending: null, combat: null,
  };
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
    // Une colonne sur deux varie en hauteur pour éviter une grille trop régulière.
    const n = list.length;
    list.forEach((type, i) => {
      const y = n === 1 ? 0.5 : 0.14 + (0.72 * i) / (n - 1) + (R() - 0.5) * 0.08;
      const x = 0.07 + (0.86 * c) / (cols.length - 1) + (c > 0 && c < 6 ? (R() - 0.5) * 0.04 : 0);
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
      if (sorted[1] && R() < 0.45) n.next.push(sorted[1].id);
      if (n.type === 'start') b.forEach((m) => { if (!n.next.includes(m.id)) n.next.push(m.id); });
    });
    b.forEach((m) => {
      if (!a.some((n) => n.next.includes(m.id))) nearest(m, a)[0].next.push(m.id);
    });
  }
  // Pas deux combats d'élite d'affilée sans repos : déjà garanti par la colonne 5.
  return nodes;
}

const nodeById = (id) => run.map.find((n) => n.id === id);

function enterNode(id) {
  const n = nodeById(id);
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

// ------------------------------------------------------------------ Rendu commun

function hud() {
  const pips = Array.from({ length: 5 }, (_, i) => `<i class="pip ${i < run.cohesion ? 'on' : ''}"></i>`).join('');
  const relics = run.relics.map((id) => `<button class="relic" data-relic="${id}" aria-label="${esc(RELICS[id].name)}">${icon(RELICS[id].glyph)}<span class="tip"><b>${esc(RELICS[id].name)}</b>${esc(RELICS[id].desc)}</span></button>`).join('');
  return `
  <header class="hud">
    <div class="hud-brand"><span class="mark">Le Cœur de Flint</span><span class="act">Acte I · Rouille-Basse</span></div>
    <dl class="hud-stats">
      <div class="stat ${run.hull <= run.maxHull * 0.3 ? 'low' : ''}" title="Coque de la Veuve Rouge">${icon('coque')}<dt>Coque</dt><dd>${run.hull}<small>/${run.maxHull}</small></dd></div>
      <div class="stat cohesion ${run.cohesion <= 1 ? 'low' : ''}" title="Cohésion : à 0, mutinerie">${icon('pavillon')}<dt>Cohésion</dt><dd>${pips}</dd></div>
      <div class="stat" title="Doublons">${icon('doublon')}<dt>Doublons</dt><dd>${run.gold}</dd></div>
      <div class="stat scar" title="Cicatrice : chaque Saut du Cœur fragilise le ciel. Tous les 2 points, les ennemis gagnent 1 Hardiesse.">${icon('cicatrice')}<dt>Cicatrice</dt><dd>${run.cicatrice}</dd></div>
    </dl>
    <div class="hud-right">
      <div class="relics">${relics}</div>
      <button class="btn-ghost deck-btn" data-action="deck">${icon('deck')}<span>Équipage</span><b>${run.deck.length}</b></button>
    </div>
  </header>`;
}

function cardHTML(card, { mode = 'pont', both = false, playable = true, idx = null, selected = false, price = null } = {}) {
  const def = CARDS[card.id || card];
  const id = card.id || card;
  const owner = def.owner ? PIRATES[def.owner] : null;
  const faceP = def.pont; const faceN = def.naval;
  let text;
  if (both && faceN && faceN.text !== faceP.text) {
    text = `<span class="mode-line"><em>Pont</em>${esc(faceP.text)}</span><span class="mode-line"><em>Naval</em>${esc(faceN.text)}</span>`;
  } else {
    text = esc(cardFace(id, mode).text);
  }
  const typeCls = def.type.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  return `
  <button class="card owner-${def.owner || 'none'} t-${typeCls} r-${def.rarity} ${both ? 'both' : ''} ${playable ? '' : 'unplayable'} ${selected ? 'selected' : ''}"
    ${idx !== null ? `data-hand="${idx}"` : ''} data-card="${id}" ${card.uid ? `data-uid="${card.uid}"` : ''}>
    <span class="seal" aria-label="Coût ${def.cost} Ordre">${def.cost}</span>
    ${owner ? `<span class="medal" style="background-image:url(${owner.img})"></span>` : `<span class="medal none">${icon('registre')}</span>`}
    <span class="c-name">${esc(def.name)}</span>
    <span class="c-type">${esc(def.type)}${owner ? ` · ${esc(owner.short)}` : ''}</span>
    <span class="c-text">${text}</span>
    ${def.exhaust ? '<span class="c-exhaust">Épuisée après usage</span>' : ''}
    ${price !== null ? `<span class="price">${icon('doublon')}${price}</span>` : ''}
  </button>`;
}

function statusChips(st) {
  return Object.entries(st).filter(([k, v]) => v && STATUSES[k] && k !== 'provoc')
    .map(([k, v]) => `<span class="chip ${STATUSES[k].good ? 'good' : 'bad'}" title="${esc(STATUSES[k].name)} : ${esc(STATUSES[k].desc)}">${esc(STATUSES[k].name)} ${v}</span>`).join('');
}

function render() {
  const fn = { title: renderTitle, map: renderMap, combat: renderCombat, event: renderEvent, reward: renderReward, shop: renderShop, rest: renderRest, ending: renderEnding }[ui.screen];
  app.dataset.screen = ui.screen;
  app.innerHTML = fn() + renderOverlay();
}

// ------------------------------------------------------------------ Titre

function renderTitle() {
  const saved = loadSave();
  return `
  <section class="title-screen">
    <div class="title-art" style="background-image:url(${img('couverture')})"></div>
    <div class="title-copy">
      <p class="kicker">Une course au trésor à travers Andromède</p>
      <h1>Le Cœur<br>de Flint</h1>
      <p class="lede">Un équipage, un deck. Quatre pirates de la Veuve Rouge, un éclat de cristal rouge qui pulse au fond d'une caisse, et toute la Compagnie à vos trousses.</p>
      <div class="title-actions">
        <button class="btn-primary" data-action="new">Hisser les voiles</button>
        ${saved ? '<button class="btn-ghost" data-action="resume">Reprendre la course</button>' : ''}
      </div>
      <p class="fine">Prototype · Acte I : de la cale de l'Aurelia à Rouille-Basse.</p>
    </div>
  </section>`;
}

// ------------------------------------------------------------------ Carte

function renderMap() {
  const cur = nodeById(run.pos);
  const reachable = new Set(cur ? cur.next : []);
  const lines = run.map.flatMap((n) => n.next.map((t) => {
    const m = nodeById(t);
    const walked = n.done && m.done;
    return `<line x1="${n.x * 1000}" y1="${n.y * 560}" x2="${m.x * 1000}" y2="${m.y * 560}" class="route ${walked ? 'walked' : ''} ${n.id === run.pos && reachable.has(t) ? 'open' : ''}"/>`;
  })).join('');
  const nodes = run.map.map((n) => {
    const can = reachable.has(n.id);
    const isCur = n.id === run.pos;
    const cls = `node t-${n.type} ${n.done ? 'done' : ''} ${can ? 'reach' : ''} ${isCur ? 'here' : ''}`;
    const style = `left:${n.x * 100}%;top:${(n.y * 100).toFixed(2)}%`;
    const label = NODE_LABEL[n.type];
    if (n.type === 'port') {
      return `<button class="${cls} port" style="${style}" ${can ? `data-node="${n.id}"` : 'disabled'} aria-label="${label}"><span class="vignette" style="background-image:url(${img('rouille-basse')})"></span><span class="n-label">Rouille-Basse</span></button>`;
    }
    return `<button class="${cls}" style="${style}" ${can ? `data-node="${n.id}"` : 'disabled'} aria-label="${label}">${icon(n.type)}<span class="n-label">${label}</span></button>`;
  }).join('');
  const crew = run.crew.map((p) => `<li class="${p.hp <= 0 ? 'ko' : ''}"><span class="face" style="background-image:url(${PIRATES[p.id].img})"></span><span class="who">${esc(PIRATES[p.id].short)}<small>${esc(PIRATES[p.id].role)}</small></span><span class="hp">${p.hp}<small>/${p.max}</small></span><span class="bar"><i style="width:${(p.hp / p.max) * 100}%"></i></span></li>`).join('');
  const legend = ['pont', 'naval', 'event', 'elite', 'marchand', 'repos'].map((t) => `<li>${icon(t)}${NODE_LABEL[t]}</li>`).join('');
  return `
  ${hud()}
  <main class="map-screen">
    <section class="chart" aria-label="Les routes d'Andromède">
      <h2 class="chart-title">Les Routes d'Andromède <span>· Acte I</span></h2>
      <div class="chart-field">
        <svg class="routes" viewBox="0 0 1000 560" preserveAspectRatio="none">${lines}</svg>
        ${nodes}
        <svg class="rose" viewBox="0 0 100 100" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width=".8"><circle cx="50" cy="50" r="30"/><circle cx="50" cy="50" r="22"/><path d="M50 8 56 44 92 50 56 56 50 92 44 56 8 50 44 44z"/><path d="M50 20v60M20 50h60"/></g><text x="50" y="6" text-anchor="middle">N</text></svg>
      </div>
      <p class="chart-hint">${cur && cur.type === 'start' ? 'Choisis ta première route. Chaque carrefour a son prix.' : 'Les pointillés rouges partent de ta position. Choisis la suite.'}</p>
    </section>
    <aside class="roster">
      <h3>L'équipage</h3>
      <ul class="crew-list">${crew}</ul>
      <h3>Légende</h3>
      <ul class="legend">${legend}</ul>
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
  ui.screen = 'event';
  ui.event = { id, result: null };
  render();
}

function chooseEvent(i) {
  const ev = EVENTS[ui.event.id];
  const ch = ev.choices[i];
  if (!ch || (ch.req && !ch.req(run))) return;
  const log = { rolls: [], notes: [], cards: [], relics: [] };
  const out = ch.act(makeG(log));
  if (!out.text) return follow(out.next);
  ui.event.result = { ...out, log, label: ch.label };
  render();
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

function diceHTML(r, big = false) {
  const label = { crit: 'Éclat', ok: 'Réussite', fail: 'Échec', fumble: 'Catastrophe' }[r.outcome];
  return `
  <div class="roll o-${r.outcome} ${big ? 'big' : ''}">
    <span class="d20"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5 21.5 7v10L12 22.5 2.5 17V7z" fill="currentColor" fill-opacity=".12" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg><b>${r.nat}</b></span>
    <span class="roll-math"><small>${esc(r.who)} · ${esc(STATS[r.stat])}</small><span class="eq">${r.nat} + ${r.bonus} = <b>${r.total}</b> <small>contre ${r.dc}</small></span></span>
    <span class="roll-verdict">${label}${r.rerolled ? ' <small>(dé relancé)</small>' : ''}</span>
  </div>`;
}

function renderEvent() {
  const ev = EVENTS[ui.event.id];
  const res = ui.event.result;
  const body = ev.body.map((p) => `<p>${esc(p)}</p>`).join('');
  let lower;
  if (!res) {
    lower = `<ol class="choices">${ev.choices.map((c, i) => {
      const ok = !c.req || c.req(run);
      return `<li><button class="choice" data-choice="${i}" ${ok ? '' : 'disabled'}><span class="c-label">${esc(c.label)}</span><span class="c-detail">${esc(c.detail)}</span></button></li>`;
    }).join('')}</ol>`;
  } else {
    const l = res.log;
    const gains = [...l.notes, ...l.cards.map((id) => `Carte : ${CARDS[id].name}`), ...l.relics.map((id) => `Trésor : ${RELICS[id].name}`)];
    lower = `
      <div class="outcome">
        <p class="chosen">${esc(res.label)}</p>
        ${l.rolls.map((r) => diceHTML(r, true)).join('')}
        <p class="outcome-text">${esc(res.text)}</p>
        ${gains.length ? `<ul class="gains">${gains.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>` : ''}
        ${l.cards.length ? `<div class="gained-cards">${l.cards.map((id) => cardHTML(id, { both: true })).join('')}</div>` : ''}
        <button class="btn-primary" data-action="continue">Continuer</button>
      </div>`;
  }
  return `
  ${run.relics.length || ui.event.id !== 'prologue' ? hud() : ''}
  <main class="event-screen">
    <figure class="event-art" style="background-image:url(${img(ev.img)})"></figure>
    <article class="folio">
      <p class="kicker">${esc(ev.kicker)}</p>
      <h2>${esc(ev.title)}</h2>
      <div class="read-aloud">${body}</div>
      ${lower}
    </article>
  </main>`;
}

// ------------------------------------------------------------------ Combat

function beginCombat(enc) {
  startCombat(run, enc, R);
  ui.screen = 'combat';
  ui.selected = null;
  ui.busy = false;
  render();
  playFeed();
}

function crewPanel(c) {
  const naval = c.mode === 'naval';
  const targets = {};
  c.enemies.forEach((e) => { if (e.hp > 0 && e.intent && e.intent.target) targets[c.st.provoc ? 'gorrath' : e.intent.target] = true; });
  const members = run.crew.map((p) => {
    const P = PIRATES[p.id];
    return `<li class="pirate ${p.hp <= 0 ? 'ko' : ''} ${!naval && targets[p.id] ? 'targeted' : ''} ${c.st.provoc && p.id === 'gorrath' ? 'taunting' : ''}" data-pirate="${p.id}">
      <span class="face" style="background-image:url(${P.img})"></span>
      <span class="who">${esc(P.short)}</span>
      <span class="hp">${p.hp <= 0 ? 'Hors de combat' : `${p.hp}<small>/${p.max}</small>`}</span>
      <span class="bar"><i style="width:${(Math.max(0, p.hp) / p.max) * 100}%"></i></span>
    </li>`;
  }).join('');
  const ship = naval ? `
    <div class="ship" data-hull>
      <span class="ship-art" style="background-image:url(${img('couverture')})"></span>
      <span class="ship-name">La Veuve Rouge</span>
      <span class="hp">${run.hull}<small>/${run.maxHull} coque</small></span>
      <span class="bar"><i style="width:${(run.hull / run.maxHull) * 100}%"></i></span>
    </div>` : '';
  return `
  <section class="crew ${naval ? 'naval' : ''}" aria-label="Équipage">
    ${ship}
    <ul class="pirates">${members}</ul>
    <div class="crew-guard ${c.block ? 'up' : ''}" data-guard>${icon('garde')}<b>${c.block}</b><span>${naval ? 'Bordage' : 'Garde'}</span></div>
    <div class="chips">${statusChips(c.st)}${c.st.provoc ? '<span class="chip good">Provocation</span>' : ''}</div>
  </section>`;
}

function intentHTML(e, c) {
  const m = e.intent;
  if (!m) return '';
  const parts = [];
  if (m.dmg) {
    const d = intentDamage(run, e);
    const who = c.mode === 'pont' && m.target ? ` <small>sur ${esc(PIRATES[c.st.provoc ? 'gorrath' : m.target].short)}</small>` : (c.mode === 'naval' ? ' <small>sur la coque</small>' : '');
    parts.push(`<span class="it atk">${icon('attaque')}${d}${m.hits > 1 ? `×${m.hits}` : ''}${who}</span>`);
  }
  if (m.block) parts.push(`<span class="it def">${icon('garde')}${m.block}</span>`);
  if (m.self) parts.push(`<span class="it buff">${icon('buff')}</span>`);
  if (m.apply) parts.push(`<span class="it debuff">${icon('debuff')}${esc(STATUSES[m.apply.s].name)}</span>`);
  if (m.addCard) parts.push(`<span class="it debuff">${icon('carte')}Dette ×${m.addCard.n}</span>`);
  if (m.summon) parts.push(`<span class="it buff">${icon('invoc')}Renfort</span>`);
  return `<div class="intent" title="${esc(m.name)}"><span class="it-name">${esc(m.name)}</span><span class="it-row">${parts.join('')}</span></div>`;
}

function enemiesPanel(c) {
  const targeting = ui.selected !== null;
  return `<section class="foes" aria-label="Adversaires">${c.enemies.map((e) => `
    <button class="foe ${e.hp <= 0 ? 'dead' : ''} ${e.elite ? 'elite' : ''} ${e.boss ? 'boss' : ''} ${targeting && e.hp > 0 ? 'targetable' : ''}"
      data-enemy="${e.uid}" ${e.hp <= 0 ? 'disabled' : ''}>
      ${e.hp > 0 ? intentHTML(e, c) : '<div class="intent gone"><span class="it-name">Hors d\'état</span></div>'}
      <span class="slip">
        <span class="registry">${e.boss ? 'Registre de la Compagnie' : e.elite ? 'Avis de recherche' : 'Fiche'}</span>
        <span class="emblem">${icon(e.emblem)}</span>
        <span class="f-name">${esc(e.name)}</span>
        <span class="f-title">${esc(e.title)}</span>
        <span class="f-hp"><span class="bar"><i style="width:${(e.hp / e.max) * 100}%"></i></span><b>${e.hp}</b><small>/${e.max}</small></span>
        ${e.block ? `<span class="f-block">${icon('garde')}${e.block}</span>` : ''}
        <span class="chips">${statusChips(e.st)}</span>
      </span>
    </button>`).join('')}</section>`;
}

function renderCombat() {
  const c = run.combat;
  const hand = c.hand.map((card, i) => cardHTML(card, { mode: c.mode, playable: isPlayable(run, card) && !ui.busy, idx: i, selected: ui.selected === i })).join('');
  const n = c.hand.length;
  const canSaut = run.relics.includes('fragment') && !c.sautUsed && !ui.busy;
  return `
  ${hud()}
  <main class="combat-screen mode-${c.mode}">
    <div class="combat-bg" style="background-image:url(${img(c.bg)})"></div>
    <div class="combat-head">
      <p class="kicker">${c.mode === 'naval' ? 'Combat naval' : 'Combat sur le pont'} · Tour ${c.turn}</p>
      <h2>${esc(c.title)}</h2>
    </div>
    <div class="arena">
      ${crewPanel(c)}
      <div class="stage" data-stage></div>
      ${enemiesPanel(c)}
    </div>
    <footer class="tableau">
      <div class="orders" aria-label="Ordres">
        <span class="orders-seal"><b>${c.orders}</b><small>/${c.maxOrders}</small></span>
        <span class="orders-label">Ordres</span>
      </div>
      <div class="pile draw" title="Pioche">${icon('deck')}<b>${c.draw.length}</b><span>Pioche</span></div>
      <div class="hand" style="--n:${n}">${hand}</div>
      <div class="pile discard" title="Défausse">${icon('deck')}<b>${c.discard.length}</b><span>Défausse</span></div>
      <div class="turn-actions">
        ${run.relics.includes('fragment') ? `<button class="saut" data-action="saut" ${canSaut ? '' : 'disabled'} title="Saut du Cœur : pioche 2, +1 Ordre. Cicatrice +1.">${icon('coeur')}<span>${c.sautUsed ? 'Saut utilisé' : 'Saut'}</span></button>` : ''}
        <button class="btn-primary end-turn" data-action="end" ${ui.busy ? 'disabled' : ''}>Fin du tour</button>
      </div>
      ${ui.selected !== null ? '<p class="target-hint">Choisis une cible · Échap pour annuler</p>' : ''}
    </footer>
  </main>`;
}

function clickCard(i) {
  const c = run.combat;
  if (ui.busy || c.over) return;
  const card = c.hand[i];
  if (!card || !isPlayable(run, card)) { flashHint(card && CARDS[card.id].owner && run.crew.find((p) => p.id === CARDS[card.id].owner).hp <= 0 ? 'Ce pirate est hors de combat.' : 'Pas assez d\'Ordres.'); return; }
  if (ui.selected === i) { ui.selected = null; render(); return; }
  const alive = c.enemies.filter((e) => e.hp > 0);
  if (cardNeedsTarget(card.id, c.mode) && alive.length > 1) { ui.selected = i; render(); return; }
  doPlay(i, alive[0]?.uid);
}

async function doPlay(i, target) {
  const c = run.combat;
  ui.selected = null;
  if (playCard(run, R, i, target)) run.stats.cards++;
  render();
  await playFeed();
  if (c.over) finishCombat();
}

async function doEndTurn() {
  const c = run.combat;
  if (ui.busy || c.over) return;
  ui.busy = true;
  ui.selected = null;
  endPlayerTurn(run, R);
  render();
  await playFeed();
  for (const e of c.enemies) {
    if (c.over) break;
    if (e.hp <= 0) continue;
    await wait(260);
    enemyAct(run, R, e);
    render();
    markActing(e.uid);
    await playFeed();
  }
  if (!c.over) { endEnemyTurn(run, R); }
  ui.busy = false;
  render();
  await playFeed();
  if (c.over) finishCombat();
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
  const stage = app.querySelector('[data-stage]');
  for (const ev of feed) {
    let el = null; let txt = null; let cls = '';
    if (ev.type === 'hit') { el = app.querySelector(`[data-enemy="${ev.uid}"] .slip`); txt = ev.n ? `−${ev.n}` : 'Paré'; cls = ev.n ? 'dmg' : 'parried'; }
    if (ev.type === 'wound') { el = app.querySelector(`[data-pirate="${ev.id}"]`); txt = `−${ev.n}`; cls = 'dmg'; }
    if (ev.type === 'hull') { el = app.querySelector('[data-hull]'); txt = `−${ev.n}`; cls = 'dmg'; }
    if (ev.type === 'parry') { el = app.querySelector('[data-guard]'); txt = `${ev.n} paré`; cls = 'parried'; }
    if (ev.type === 'block') { el = app.querySelector('[data-guard]'); txt = `+${ev.n}`; cls = 'guard'; }
    if (ev.type === 'repair') { el = app.querySelector('[data-hull]'); txt = `+${ev.n}`; cls = 'heal'; }
    if (ev.type === 'gold') { el = app.querySelector('.hud-stats'); txt = `${ev.n > 0 ? '+' : '−'}${Math.abs(ev.n)} doublons`; cls = 'gold'; }
    if (ev.type === 'cohesion') { el = app.querySelector('.cohesion'); txt = `Cohésion ${ev.n > 0 ? '+' : '−'}${Math.abs(ev.n)}`; cls = ev.n > 0 ? 'heal' : 'dmg'; }
    if (ev.type === 'ko') { el = app.querySelector(`[data-pirate="${ev.id}"]`); txt = 'Hors de combat'; cls = 'dmg'; }
    if (ev.type === 'act' && stage) { showStage(stage, `<span class="announce">${esc(ev.name)}</span>`); }
    if (ev.type === 'saut' && stage) { showStage(stage, '<span class="announce heart">Le Cœur s\'ouvre. Le ciel se fend un peu.</span>'); }
    if (ev.type === 'roll' && stage) {
      showStage(stage, diceHTML(ev.res), 'rolling');
      await wait(reduceMotion ? 60 : 900);
    }
    if (el && txt) {
      el.classList.remove('shake'); void el.offsetWidth;
      if (cls === 'dmg') el.classList.add('shake');
      floatText(el, txt, cls);
      await wait(120);
    }
  }
}

function showStage(stage, html, cls = '') {
  stage.innerHTML = `<div class="stage-item ${cls}">${html}</div>`;
}

function floatText(el, txt, cls) {
  const r = el.getBoundingClientRect();
  const f = document.createElement('span');
  f.className = `float ${cls}`;
  f.textContent = txt;
  f.style.left = `${r.left + r.width / 2}px`;
  f.style.top = `${r.top + Math.min(40, r.height / 3)}px`;
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 1300);
}

function flashHint(t) {
  const stage = app.querySelector('[data-stage]');
  if (stage) showStage(stage, `<span class="announce soft">${esc(t)}</span>`);
}

function finishCombat() {
  const c = run.combat;
  if (c.over === 'mutiny') return showEnding('mutinerie');
  if (c.over === 'lose') return showEnding(c.mode === 'naval' ? 'naufrage' : 'defaite');
  run.stats.fights++;
  // On ne laisse personne derrière.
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
  ui.reward = { gold: goldGain, choices, relic, revived, taken: false, after: kind === 'prologue' ? 'map' : 'map' };
  ui.screen = 'reward';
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
    <article class="folio wide">
      <p class="kicker">Victoire</p>
      <h2>Le butin du combat</h2>
      <ul class="gains">
        <li>+${rw.gold} doublons</li>
        ${rw.relic ? `<li class="relic-gain">${icon(RELICS[rw.relic].glyph)} Trésor : ${esc(RELICS[rw.relic].name)}. <small>${esc(RELICS[rw.relic].desc)}</small></li>` : ''}
        ${rw.revived.length ? `<li>On ne laisse personne derrière : ${esc(rw.revived.join(', '))} se relève.</li>` : ''}
      </ul>
      <h3>Une nouvelle carte pour l'équipage</h3>
      <p class="sub">Chaque carte appartient à un pirate. Elle s'ajoute au deck de la Veuve Rouge.</p>
      <div class="offer">${rw.choices.map((id) => cardHTML(id, { both: true, playable: !rw.taken })).join('').replace(/data-card=/g, 'data-take=')}</div>
      <div class="row-actions"><button class="btn-ghost" data-action="skip">Passer</button></div>
    </article>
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
    return `${hud()}<main class="reward-screen"><article class="folio wide"><p class="kicker">Marchand</p><h2>Quelle carte retirer ?</h2>
      <div class="offer deck-grid">${run.deck.map((c) => cardHTML(c, { both: true })).join('').replace(/data-card=/g, 'data-remove=')}</div>
      <div class="row-actions"><button class="btn-ghost" data-action="cancel-remove">Annuler</button></div></article></main>`;
  }
  const port = ui.returnTo === 'port';
  return `
  ${hud()}
  <main class="shop-screen">
    <figure class="event-art slim" style="background-image:url(${img(port ? 'rouille-basse' : 'bazar')})"></figure>
    <article class="folio wide">
      <p class="kicker">${port ? 'Rouille-Basse · Le marché' : 'Rencontre en route'}</p>
      <h2>${port ? 'Les étals du port franc' : 'Un marchand ambulant'}</h2>
      <p class="sub">Tu as ${run.gold} doublons.${run.relics.includes('carnet') ? ' Le carnet de quarante ports t\'obtient un rabais.' : ''}</p>
      <div class="offer">${s.cards.map((c, i) => c.sold ? '<div class="card-slot sold">Vendu</div>' : cardHTML(c.id, { both: true, price: c.price, playable: run.gold >= c.price }).replace('data-card=', `data-buy="${i}" data-card=`)).join('')}</div>
      <div class="shop-lower">
        <div class="wares">
          <h3>Trésors</h3>
          ${s.relics.map((r, i) => `<button class="ware" data-relicbuy="${i}" ${r.sold || run.gold < r.price ? 'disabled' : ''}>${icon(RELICS[r.id].glyph)}<span><b>${esc(RELICS[r.id].name)}</b><small>${esc(RELICS[r.id].desc)}</small></span><em>${r.sold ? 'Vendu' : `${r.price}`}</em></button>`).join('') || '<p class="sub">Plus rien d\'intéressant.</p>'}
        </div>
        <div class="wares">
          <h3>Services</h3>
          ${s.services.map((v, i) => `<button class="ware" data-service="${i}" ${v.used || run.gold < v.price ? 'disabled' : ''}>${icon(v.id === 'remove' ? 'deck' : v.id === 'repair' ? 'coque' : 'rhum')}<span><b>${esc(v.label)}</b></span><em>${v.used ? 'Fait' : v.price}</em></button>`).join('')}
        </div>
      </div>
      <div class="row-actions"><button class="btn-primary" data-action="leave-shop">${port ? 'Retour au port' : 'Reprendre la route'}</button></div>
    </article>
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
    <figure class="event-art" style="background-image:url(${img('phare')})"></figure>
    <article class="folio">
      <p class="kicker">Mouillage</p>
      <h2>Une nuit à l'abri</h2>
      <div class="read-aloud"><p>La Veuve Rouge jette l'ancre dans l'ombre d'un astéroïde. Personne ne vous cherchera ici, pas cette nuit. Une seule chose à faire avant le quart du matin.</p></div>
      ${done ? `<div class="outcome"><p class="outcome-text">${esc(done)}</p><button class="btn-primary" data-action="to-map">Reprendre la route</button></div>`
        : `<ol class="choices">${opts.map((o) => `<li><button class="choice" data-rest="${o.id}"><span class="c-label">${icon(o.glyph)}${esc(o.title)}</span><span class="c-detail">${esc(o.text)}</span></button></li>`).join('')}</ol>`}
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
  ui.ending = id;
  ui.screen = 'ending';
  clearSave();
  render();
}

function renderEnding() {
  const e = ENDINGS[ui.ending];
  return `
  <main class="ending-screen ${e.win ? 'win' : ''}">
    <figure class="ending-art" style="background-image:url(${img(e.img)})"></figure>
    <article class="folio">
      <p class="kicker">${esc(e.kicker)}</p>
      <h2>${esc(e.title)}</h2>
      <div class="read-aloud">${e.text.map((t) => `<p>${esc(t)}</p>`).join('')}</div>
      ${run ? `<ul class="gains"><li>${run.stats.fights} combats gagnés</li><li>${run.deck.length} cartes dans le deck</li><li>${run.gold} doublons</li><li>Cicatrice ${run.cicatrice}</li></ul>` : ''}
      <div class="row-actions"><button class="btn-primary" data-action="new">Nouvelle course</button><button class="btn-ghost" data-action="title">Écran titre</button></div>
    </article>
  </main>`;
}

// ------------------------------------------------------------------ Deck (panneau)

function renderOverlay() {
  if (ui.overlay !== 'deck' || !run) return '';
  const groups = CREW_ORDER.map((id) => {
    const cards = run.deck.filter((c) => CARDS[c.id].owner === id);
    const P = PIRATES[id];
    return `<section class="deck-group"><header><span class="face" style="background-image:url(${P.img})"></span><div><h3>${esc(P.name)}</h3><p>${esc(P.role)} · ${Object.entries(P.stats).filter(([, v]) => v >= 3).map(([k, v]) => `${STATS[k]} ${v}`).join(' · ')}</p><p class="quote">${esc(P.quote)}</p></div></header>
      <div class="offer">${cards.map((c) => cardHTML(c, { both: true })).join('')}</div></section>`;
  }).join('');
  return `<div class="overlay" role="dialog" aria-label="Deck de l'équipage"><div class="overlay-inner"><header class="overlay-head"><h2>Le deck de la Veuve Rouge <small>${run.deck.length} cartes</small></h2><button class="btn-ghost" data-action="close">Fermer</button></header>${groups}</div></div>`;
}

// ------------------------------------------------------------------ Entrées

app.addEventListener('click', (ev) => {
  const t = ev.target.closest('button, [data-action]');
  if (!t || t.disabled) return;
  const d = t.dataset;
  if (d.action) {
    switch (d.action) {
      case 'new': clearSave(); newRun(); return;
      case 'resume': run = loadSave(); run.combat = null; return showMap();
      case 'title': ui.screen = 'title'; return render();
      case 'deck': ui.overlay = 'deck'; return render();
      case 'close': ui.overlay = null; return render();
      case 'continue': return follow(ui.event.result.next);
      case 'end': return doEndTurn();
      case 'saut': if (!ui.busy && useSaut(run, R)) { render(); playFeed(); } return;
      case 'skip': return showMap();
      case 'to-map': return showMap();
      case 'leave-shop': return ui.returnTo === 'port' ? showEvent('rouillebasse') : showMap();
      case 'cancel-remove': ui.shop.removing = false; return render();
      default: return;
    }
  }
  if (d.node) return enterNode(d.node);
  if (d.choice !== undefined) return chooseEvent(Number(d.choice));
  if (d.hand !== undefined) return clickCard(Number(d.hand));
  if (d.enemy !== undefined && ui.selected !== null) return doPlay(ui.selected, d.enemy);
  if (d.take) { run.deck.push({ uid: newUid(), id: d.take }); return showMap(); }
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
    save(); return render();
  }
  if (d.remove) {
    const v = ui.shop.services.find((x) => x.id === 'remove');
    const i = run.deck.findIndex((c) => c.uid === d.uid);
    if (i >= 0 && run.deck.length > 5) { run.deck.splice(i, 1); run.gold -= v.price; v.used = true; }
    ui.shop.removing = false; save(); return render();
  }
});

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') {
    if (ui.overlay) { ui.overlay = null; render(); return; }
    if (ui.selected !== null) { ui.selected = null; render(); return; }
  }
  if (ui.screen !== 'combat' || ui.overlay) return;
  if (/^[1-9]$/.test(ev.key)) clickCard(Number(ev.key) - 1);
  if (ev.key === 'e' || ev.key === 'E') doEndTurn();
});

// Accès de test et de débogage.
window.flint = {
  get run() { return run; }, get ui() { return ui; }, render, seed,
  fight: (kind = 'boss', i = 0) => beginCombat({ ...(kind === 'boss' ? ENCOUNTERS.boss : ENCOUNTERS[kind][i]), kind }),
  event: (id) => showEvent(id), shop: () => { ui.returnTo = 'map'; showShop(); }, map: () => showMap(),
};

render();
