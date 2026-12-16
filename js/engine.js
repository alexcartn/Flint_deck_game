// Le Cœur de Flint : moteur de combat.
// Le moteur modifie l'état et pousse des événements visuels dans combat.feed ; l'interface les rejoue.

import { CARDS, ENEMIES, PIRATES, STATUSES } from './data.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rint = (r, min, max) => min + Math.floor(r() * (max - min + 1));
export const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
export function shuffle(r, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

let uidCounter = 1;
export const newUid = () => `c${Date.now().toString(36)}${(uidCounter++).toString(36)}`;

export const cardFace = (id, mode) => {
  const c = CARDS[id];
  return (mode === 'naval' && c.naval) ? c.naval : c.pont;
};

function needsTarget(fx) {
  return fx.some((o) => (o.op === 'dmg' && !o.all) || o.op === 'dmgStanding' || o.op === 'dmgBlock' || o.op === 'bonusHurt'
    || (o.op === 'apply' && o.to === 'target')
    || (o.op === 'roll' && needsTarget([...(o.ok || []), ...(o.crit || []), ...(o.fail || []), ...(o.fumble || [])])));
}
export const cardNeedsTarget = (id, mode) => needsTarget(cardFace(id, mode).fx);

export function makeEnemy(id, r) {
  const d = ENEMIES[id];
  const hp = rint(r, d.hp[0], d.hp[1]);
  return { id, uid: newUid(), name: d.name, title: d.title, emblem: d.emblem, hp, max: hp, block: 0, st: {}, step: 0, intent: null, elite: !!d.elite, boss: !!d.boss };
}

export function startCombat(run, enc, r) {
  const c = {
    mode: enc.mode, title: enc.title, bg: enc.bg, kind: enc.kind || 'combat',
    enemies: enc.enemies.map((id) => makeEnemy(id, r)),
    draw: shuffle(r, run.deck.map((d) => ({ ...d }))), hand: [], discard: [], exhaust: [],
    orders: 3, maxOrders: 3, block: 0, st: {}, turn: 0,
    sautUsed: false, firstRollDone: false, hurt: {}, feed: [], over: null,
  };
  // La Cicatrice renforce les ennemis.
  const scar = Math.floor(run.cicatrice / 2);
  if (scar > 0) c.enemies.forEach((e) => { e.st.hardiesse = scar; });
  if (run.relics.includes('pavillon')) c.block = 6;
  run.combat = c;
  c.enemies.forEach((e) => planIntent(run, e, r));
  startTurn(run, r, run.relics.includes('longuevue') ? 1 : 0);
  return c;
}

export const living = (run) => run.crew.filter((p) => p.hp > 0);
const pirateOf = (run, id) => run.crew.find((p) => p.id === id);
export const isPlayable = (run, card) => {
  const def = CARDS[card.id];
  if (def.unplayable) return false;
  if (def.owner && pirateOf(run, def.owner).hp <= 0) return false;
  return run.combat.orders >= def.cost;
};

function planIntent(run, e, r) {
  const d = ENEMIES[e.id];
  let idx;
  if (d.pattern === 'random') {
    do { idx = Math.floor(r() * d.moves.length); } while (d.moves.length > 1 && idx === e.lastMove);
  } else {
    idx = d.pattern[e.step % d.pattern.length];
  }
  e.step++;
  e.lastMove = idx;
  const m = d.moves[idx];
  // Cible désignée à l'avance pour les attaques sur le pont.
  let target = null;
  if (m.dmg && run.combat.mode === 'pont') {
    const alive = living(run);
    target = alive.length ? pick(r, alive).id : null;
  }
  e.intent = { ...m, target };
}

export function intentDamage(run, e) {
  const m = e.intent;
  if (!m || !m.dmg) return 0;
  let n = m.dmg + (e.st.hardiesse || 0);
  if (e.st.ebranle) n = Math.floor(n * 0.75);
  if (run.combat.st.expose) n = Math.floor(n * 1.5);
  return Math.max(0, n);
}

function startTurn(run, r, extraDraw = 0) {
  const c = run.combat;
  c.turn++;
  c.orders = c.maxOrders + (run.cohesion <= 1 && c.turn === 1 ? -1 : 0);
  c.block = c.turn === 1 ? c.block : 0;
  delete c.st.provoc;
  if (c.st.peau) gainBlock(run, c.st.peau);
  let n = 5 + extraDraw + (run.cohesion >= 4 && c.turn === 1 ? 1 : 0);
  drawCards(run, r, n);
}

export function drawCards(run, r, n) {
  const c = run.combat;
  for (let i = 0; i < n; i++) {
    if (!c.draw.length) {
      if (!c.discard.length) break;
      c.draw = shuffle(r, c.discard);
      c.discard = [];
      c.feed.push({ type: 'shuffle' });
    }
    if (c.hand.length >= 10) break;
    c.hand.push(c.draw.pop());
  }
}

function gainBlock(run, n) {
  run.combat.block += n;
  run.combat.feed.push({ type: 'block', n });
}

function hitEnemy(run, e, n) {
  const c = run.combat;
  if (e.hp <= 0) return;
  let dmg = n;
  if (e.st.expose) dmg = Math.floor(dmg * 1.5);
  const absorbed = Math.min(e.block, dmg);
  e.block -= absorbed;
  dmg -= absorbed;
  e.hp = Math.max(0, e.hp - dmg);
  c.feed.push({ type: 'hit', uid: e.uid, n: dmg, blocked: absorbed });
  if (e.hp <= 0) c.feed.push({ type: 'fall', uid: e.uid });
}

function attackValue(run, base) {
  const c = run.combat;
  let n = base + (c.st.hardiesse || 0);
  if (c.st.ruse) { n += c.st.ruse; delete c.st.ruse; }
  if (c.st.ebranle) n = Math.floor(n * 0.75);
  return Math.max(0, n);
}

function hurtCrew(run, r, n, targetId, pierce = false) {
  const c = run.combat;
  let dmg = n;
  if (!pierce) {
    const absorbed = Math.min(c.block, dmg);
    c.block -= absorbed;
    dmg -= absorbed;
    if (absorbed) c.feed.push({ type: 'parry', n: absorbed });
  }
  if (dmg <= 0) return;
  if (c.mode === 'naval') {
    run.hull = Math.max(0, run.hull - dmg);
    c.hurt.hull = true;
    c.feed.push({ type: 'hull', n: dmg });
    return;
  }
  let p = c.st.provoc ? pirateOf(run, 'gorrath') : pirateOf(run, targetId);
  if (!p || p.hp <= 0) p = living(run).length ? pick(r, living(run)) : null;
  if (!p) return;
  p.hp = Math.max(0, p.hp - dmg);
  c.hurt[p.id] = true;
  c.feed.push({ type: 'wound', id: p.id, n: dmg });
  if (p.hp <= 0) c.feed.push({ type: 'ko', id: p.id });
}

export function rollD20(run, r, stat, dc, ownerId) {
  const c = run.combat;
  let nat = rint(r, 1, 20);
  let rerolled = false;
  if (nat === 1 && run.relics.includes('des')) { nat = rint(r, 1, 20); rerolled = true; }
  const p = ownerId ? PIRATES[ownerId] : null;
  let bonus = p ? p.stats[stat] : 0;
  if (c && !c.firstRollDone && run.relics.includes('bras')) bonus += 3;
  if (c) c.firstRollDone = true;
  const total = nat + bonus;
  const outcome = nat === 20 ? 'crit' : nat === 1 ? 'fumble' : total >= dc ? 'ok' : 'fail';
  return { nat, bonus, total, dc, stat, outcome, rerolled, who: p ? p.short : 'L\'équipage' };
}

function runFx(run, r, fx, ctx) {
  const c = run.combat;
  const target = () => {
    let e = c.enemies.find((x) => x.uid === ctx.target && x.hp > 0);
    if (!e) e = c.enemies.find((x) => x.hp > 0);
    return e;
  };
  for (const o of fx) {
    if (c.over) return;
    switch (o.op) {
      case 'dmg': {
        const hits = o.hits || 1;
        for (let i = 0; i < hits; i++) {
          const v = attackValue(run, o.n);
          if (o.all) c.enemies.filter((e) => e.hp > 0).forEach((e) => hitEnemy(run, e, v));
          else { const e = target(); if (e) hitEnemy(run, e, v); }
        }
        break;
      }
      case 'dmgStanding': { const e = target(); if (e) hitEnemy(run, e, attackValue(run, o.n * living(run).length)); break; }
      case 'dmgBlock': { const e = target(); if (e) hitEnemy(run, e, attackValue(run, c.block)); break; }
      case 'bonusHurt': {
        const hurt = c.mode === 'naval' ? run.hull < run.maxHull : (() => { const p = pirateOf(run, 'rosso'); return p.hp < p.max; })();
        const e = target(); if (e) hitEnemy(run, e, attackValue(run, o.base + (hurt ? o.n : 0)));
        break;
      }
      case 'block': gainBlock(run, o.n); break;
      case 'draw': drawCards(run, r, o.n); break;
      case 'drawIfCohesion': if (run.cohesion >= o.min) drawCards(run, r, o.n); break;
      case 'orders': c.orders += o.n; c.feed.push({ type: 'orders', n: o.n }); break;
      case 'taunt': c.st.provoc = 1; break;
      case 'power': c.st[o.s] = (c.st[o.s] || 0) + o.n; break;
      case 'apply': {
        const list = o.to === 'self' ? [c] : o.to === 'all' ? c.enemies.filter((e) => e.hp > 0) : [target()].filter(Boolean);
        list.forEach((t) => { t.st[o.s] = (t.st[o.s] || 0) + o.n; });
        c.feed.push({ type: 'status', s: o.s, n: o.n, uid: o.to === 'self' ? null : list[0]?.uid });
        break;
      }
      case 'repair': run.hull = Math.min(run.maxHull, run.hull + o.n); c.feed.push({ type: 'repair', n: o.n }); break;
      case 'heal': {
        const list = o.who === 'all' ? living(run) : [pirateOf(run, ctx.owner)].filter((p) => p && p.hp > 0);
        list.forEach((p) => { p.hp = Math.min(p.max, p.hp + o.n); });
        break;
      }
      case 'gold': run.gold = Math.max(0, run.gold + o.n); c.feed.push({ type: 'gold', n: o.n }); break;
      case 'cohesion': changeCohesion(run, o.n); break;
      case 'roll': {
        const res = rollD20(run, r, o.stat, o.dc, ctx.owner);
        c.feed.push({ type: 'roll', res });
        const branch = res.outcome === 'crit' ? [...(o.ok || []), ...(o.crit || [])]
          : res.outcome === 'ok' ? (o.ok || [])
          : res.outcome === 'fumble' ? (o.fumble || o.fail || [])
          : (o.fail || []);
        runFx(run, r, branch, ctx);
        break;
      }
      default: break;
    }
  }
}

export function changeCohesion(run, n) {
  run.cohesion = Math.max(0, Math.min(5, run.cohesion + n));
  if (run.combat) run.combat.feed.push({ type: 'cohesion', n });
}

export function playCard(run, r, handIndex, targetUid) {
  const c = run.combat;
  const card = c.hand[handIndex];
  if (!card || !isPlayable(run, card)) return false;
  const def = CARDS[card.id];
  c.orders -= def.cost;
  c.hand.splice(handIndex, 1);
  c.feed.push({ type: 'play', id: card.id, owner: def.owner });
  runFx(run, r, cardFace(card.id, c.mode).fx, { target: targetUid, owner: def.owner });
  if (def.exhaust) c.exhaust.push(card); else c.discard.push(card);
  checkEnd(run);
  return true;
}

export function useSaut(run, r) {
  const c = run.combat;
  if (c.sautUsed || !run.relics.includes('fragment')) return false;
  c.sautUsed = true;
  run.cicatrice++;
  drawCards(run, r, 2);
  c.orders += 1;
  c.feed.push({ type: 'saut' });
  return true;
}

function tickStatuses(st) {
  for (const k of Object.keys(st)) {
    if (STATUSES[k]?.exp) { st[k]--; if (st[k] <= 0) delete st[k]; }
  }
}

// Fin du tour du joueur : défausse, dettes, puis l'interface déroule les actions ennemies une à une.
export function endPlayerTurn(run, r) {
  const c = run.combat;
  const debts = c.hand.filter((x) => x.id === 'dette').length;
  c.discard.push(...c.hand);
  c.hand = [];
  for (let i = 0; i < debts; i++) hurtCrew(run, r, 3, null, true);
  c.fresh = {};
  c.enemies.forEach((e) => { if (e.hp > 0) e.block = 0; });
  checkEnd(run);
}

export function enemyAct(run, r, e) {
  const c = run.combat;
  if (e.hp <= 0 || c.over) return;
  if (e.st.feu) {
    hitEnemyPierce(run, e, e.st.feu);
    e.st.feu--; if (e.st.feu <= 0) delete e.st.feu;
    if (e.hp <= 0) { checkEnd(run); return; }
  }
  const m = e.intent;
  c.feed.push({ type: 'act', uid: e.uid, name: m.name });
  if (m.block) e.block += m.block;
  if (m.self) e.st[m.self.s] = (e.st[m.self.s] || 0) + m.self.n;
  if (m.dmg) {
    const hits = m.hits || 1;
    for (let i = 0; i < hits; i++) hurtCrew(run, r, intentDamage(run, e), m.target);
  }
  if (m.apply && m.apply.to === 'crew') {
    c.st[m.apply.s] = (c.st[m.apply.s] || 0) + m.apply.n;
    c.fresh[m.apply.s] = true;
    c.feed.push({ type: 'status', s: m.apply.s, n: m.apply.n, uid: null });
  }
  if (m.addCard) for (let i = 0; i < m.addCard.n; i++) c.discard.push({ uid: newUid(), id: m.addCard.id, temp: true });
  if (m.summon && c.enemies.filter((x) => x.hp > 0).length < 3) {
    const ne = makeEnemy(m.summon, r);
    planIntent(run, ne, r);
    c.enemies.push(ne);
    c.feed.push({ type: 'summon', uid: ne.uid });
  }
  tickStatuses(e.st);
  checkEnd(run);
}

function hitEnemyPierce(run, e, n) {
  e.hp = Math.max(0, e.hp - n);
  run.combat.feed.push({ type: 'hit', uid: e.uid, n, blocked: 0 });
  if (e.hp <= 0) run.combat.feed.push({ type: 'fall', uid: e.uid });
}

export function endEnemyTurn(run, r) {
  const c = run.combat;
  if (c.over) return;
  // Feu sur l'équipage ou la coque.
  if (c.st.feu) { hurtCrew(run, r, c.st.feu, null, true); c.st.feu--; if (c.st.feu <= 0) delete c.st.feu; }
  // Les statuts de l'équipage s'usent à la fin de la phase ennemie, sauf ceux posés pendant celle-ci.
  for (const k of Object.keys(c.st)) {
    if (STATUSES[k]?.exp && !c.fresh?.[k]) { c.st[k]--; if (c.st[k] <= 0) delete c.st[k]; }
  }
  c.fresh = {};
  checkEnd(run);
  if (c.over) return;
  c.enemies.forEach((e) => { if (e.hp > 0) planIntent(run, e, r); });
  startTurn(run, r);
}

function checkEnd(run) {
  const c = run.combat;
  if (c.over) return;
  if (c.enemies.every((e) => e.hp <= 0)) c.over = 'win';
  else if (c.mode === 'naval' ? run.hull <= 0 : living(run).length === 0) c.over = 'lose';
  else if (run.cohesion <= 0) c.over = 'mutiny';
}

