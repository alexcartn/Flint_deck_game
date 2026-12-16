// Le Cœur de Flint : sons synthétisés à la volée (Web Audio), sans fichier.
const KEY = 'flint-sound';
let ctx = null; let master = null; let sfxBus = null; let ambBus = null; let noiseBuf = null; let ambience = null;
let enabled = (() => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } })();
const lastPlayed = {};

function init() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = enabled ? 0.8 : 0;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
  master.connect(comp).connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
  ambBus = ctx.createGain(); ambBus.gain.value = 0.0; ambBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

// Le navigateur n'autorise le son qu'après un geste : on déverrouille au premier clic.
export function unlock() {
  if (!init()) return;
  if (ctx.state === 'suspended') ctx.resume();
  if (!ambience) startAmbience();
}

export const isEnabled = () => enabled;
export function toggle() {
  enabled = !enabled;
  try { localStorage.setItem(KEY, enabled ? 'on' : 'off'); } catch { /* rien */ }
  if (init()) master.gain.setTargetAtTime(enabled ? 0.8 : 0, ctx.currentTime, 0.05);
  return enabled;
}

const t0 = () => ctx.currentTime;

function env(g, at, peak, attack, decay) {
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
}

function tone({ type = 'sine', f = 440, f2 = null, at = 0, attack = 0.005, decay = 0.2, gain = 0.2, bus = sfxBus, detune = 0 }) {
  const s = t0() + at;
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, s); o.detune.value = detune;
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, s + attack + decay);
  env(g, s, gain, attack, decay);
  o.connect(g).connect(bus);
  o.start(s); o.stop(s + attack + decay + 0.05);
}

function noise({ at = 0, attack = 0.003, decay = 0.15, gain = 0.2, type = 'bandpass', f = 1200, f2 = null, q = 1, bus = sfxBus }) {
  const s = t0() + at;
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, s); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, s + attack + decay);
  const g = ctx.createGain(); env(g, s, gain, attack, decay);
  src.connect(fl).connect(g).connect(bus);
  src.start(s, Math.random()); src.stop(s + attack + decay + 0.05);
}

const SFX = {
  hover: () => { noise({ f: 3200, q: 4, decay: 0.035, gain: 0.05 }); },
  pick: () => { noise({ f: 900, f2: 2600, q: 1.4, attack: 0.02, decay: 0.12, gain: 0.16 }); },
  draw: () => { noise({ f: 2200, f2: 1200, q: 1.2, attack: 0.01, decay: 0.09, gain: 0.09 }); },
  shuffle: () => { for (let i = 0; i < 6; i++) noise({ at: i * 0.05, f: 1800 + Math.random() * 800, q: 1.5, decay: 0.05, gain: 0.07 }); },
  play: () => { noise({ f: 600, f2: 2400, q: 0.9, attack: 0.03, decay: 0.16, gain: 0.2 }); },
  hit: () => {
    tone({ type: 'sine', f: 140, f2: 46, decay: 0.22, gain: 0.55 });
    noise({ type: 'lowpass', f: 2400, f2: 300, decay: 0.12, gain: 0.35 });
  },
  heavy: () => {
    tone({ type: 'sine', f: 110, f2: 34, decay: 0.42, gain: 0.7 });
    tone({ type: 'triangle', f: 70, f2: 30, decay: 0.5, gain: 0.3 });
    noise({ type: 'lowpass', f: 3000, f2: 200, decay: 0.3, gain: 0.45 });
  },
  slash: () => { noise({ f: 5000, f2: 1400, q: 2, attack: 0.005, decay: 0.12, gain: 0.25 }); tone({ type: 'sine', f: 160, f2: 60, at: 0.04, decay: 0.15, gain: 0.35 }); },
  hurt: () => {
    tone({ type: 'sine', f: 180, f2: 60, decay: 0.25, gain: 0.5 });
    noise({ type: 'lowpass', f: 1500, f2: 200, decay: 0.2, gain: 0.3 });
    tone({ type: 'sawtooth', f: 90, f2: 70, decay: 0.18, gain: 0.06 });
  },
  hull: () => {
    tone({ type: 'sine', f: 90, f2: 38, decay: 0.5, gain: 0.6 });
    noise({ type: 'lowpass', f: 900, f2: 120, attack: 0.01, decay: 0.45, gain: 0.4 });
    for (let i = 0; i < 4; i++) noise({ at: 0.06 + i * 0.05, f: 700 + Math.random() * 600, q: 6, decay: 0.06, gain: 0.08 });
  },
  block: () => {
    tone({ type: 'triangle', f: 880, decay: 0.25, gain: 0.12 });
    tone({ type: 'triangle', f: 1320, decay: 0.18, gain: 0.08, detune: 8 });
    noise({ f: 4000, q: 3, decay: 0.04, gain: 0.08 });
  },
  parry: () => { tone({ type: 'square', f: 1600, f2: 1200, decay: 0.08, gain: 0.05 }); tone({ type: 'triangle', f: 660, decay: 0.3, gain: 0.12 }); noise({ f: 5000, q: 4, decay: 0.05, gain: 0.12 }); },
  coin: () => { tone({ type: 'sine', f: 1900, decay: 0.12, gain: 0.12 }); tone({ type: 'sine', f: 2530, at: 0.07, decay: 0.25, gain: 0.12 }); },
  orders: () => { tone({ type: 'sine', f: 660, decay: 0.2, gain: 0.12 }); tone({ type: 'sine', f: 990, at: 0.06, decay: 0.3, gain: 0.1 }); },
  status: () => { tone({ type: 'triangle', f: 520, f2: 380, decay: 0.25, gain: 0.1 }); noise({ f: 1500, q: 8, decay: 0.2, gain: 0.05 }); },
  buff: () => { [523, 659, 784].forEach((f, i) => tone({ type: 'triangle', f, at: i * 0.05, decay: 0.3, gain: 0.08 })); },
  dice: () => { for (let i = 0; i < 7; i++) { const at = i * 0.06 + Math.random() * 0.03; noise({ at, f: 2500 + Math.random() * 2000, q: 8, decay: 0.03, gain: 0.14 }); tone({ type: 'triangle', f: 1200 + Math.random() * 900, at, decay: 0.03, gain: 0.03 }); } },
  crit: () => { [784, 988, 1175, 1568].forEach((f, i) => tone({ type: 'triangle', f, at: i * 0.07, decay: 0.5, gain: 0.1 })); },
  success: () => { tone({ type: 'triangle', f: 659, decay: 0.25, gain: 0.1 }); tone({ type: 'triangle', f: 988, at: 0.08, decay: 0.4, gain: 0.1 }); },
  fail: () => { tone({ type: 'triangle', f: 330, f2: 300, decay: 0.3, gain: 0.1 }); tone({ type: 'triangle', f: 247, at: 0.12, decay: 0.4, gain: 0.1 }); },
  fumble: () => { tone({ type: 'sawtooth', f: 220, f2: 110, decay: 0.6, gain: 0.08 }); tone({ type: 'sine', f: 110, f2: 55, decay: 0.6, gain: 0.3 }); },
  turn: () => { tone({ type: 'sine', f: 392, decay: 1.4, gain: 0.16 }); tone({ type: 'sine', f: 784, decay: 1.0, gain: 0.06 }); tone({ type: 'sine', f: 1176, decay: 0.7, gain: 0.03 }); },
  enemy: () => { tone({ type: 'sawtooth', f: 98, decay: 0.7, attack: 0.08, gain: 0.07 }); tone({ type: 'sine', f: 98, decay: 0.9, attack: 0.05, gain: 0.22 }); tone({ type: 'sine', f: 147, decay: 0.8, attack: 0.08, gain: 0.08 }); },
  lunge: () => { noise({ f: 400, f2: 1800, q: 1, attack: 0.05, decay: 0.12, gain: 0.12 }); },
  heart: () => {
    tone({ type: 'sine', f: 55, f2: 40, decay: 0.3, gain: 0.6 }); tone({ type: 'sine', f: 55, f2: 40, at: 0.28, decay: 0.3, gain: 0.45 });
    [1047, 1319, 1568, 2093].forEach((f, i) => tone({ type: 'sine', f, at: 0.1 + i * 0.09, decay: 0.9, gain: 0.04 }));
    noise({ f: 300, f2: 6000, q: 0.7, attack: 0.4, decay: 0.6, gain: 0.08 });
  },
  ko: () => { tone({ type: 'sine', f: 196, f2: 98, decay: 0.8, gain: 0.25 }); tone({ type: 'triangle', f: 147, f2: 73, at: 0.1, decay: 0.8, gain: 0.12 }); },
  fall: () => { noise({ f: 900, f2: 200, q: 0.8, attack: 0.02, decay: 0.5, gain: 0.2 }); tone({ type: 'sine', f: 120, f2: 40, at: 0.05, decay: 0.5, gain: 0.35 }); },
  stamp: () => { tone({ type: 'sine', f: 100, f2: 50, decay: 0.15, gain: 0.5 }); noise({ type: 'lowpass', f: 1200, decay: 0.08, gain: 0.3 }); },
  click: () => { noise({ f: 2400, q: 3, decay: 0.03, gain: 0.08 }); tone({ type: 'triangle', f: 900, decay: 0.05, gain: 0.04 }); },
  page: () => { noise({ f: 1400, f2: 3500, q: 0.8, attack: 0.06, decay: 0.2, gain: 0.1 }); },
  sail: () => { noise({ type: 'lowpass', f: 400, f2: 1400, attack: 0.25, decay: 0.6, gain: 0.18 }); tone({ type: 'sine', f: 220, f2: 180, attack: 0.1, decay: 0.6, gain: 0.04 }); },
  nope: () => { tone({ type: 'square', f: 180, decay: 0.08, gain: 0.05 }); tone({ type: 'square', f: 150, at: 0.09, decay: 0.1, gain: 0.05 }); },
  victory: () => { [523, 659, 784, 1047].forEach((f, i) => tone({ type: 'triangle', f, at: i * 0.12, decay: 0.9, gain: 0.12 })); tone({ type: 'sine', f: 262, at: 0.36, decay: 1.4, gain: 0.15 }); },
  defeat: () => { [440, 392, 349, 294].forEach((f, i) => tone({ type: 'triangle', f, at: i * 0.22, decay: 1.0, gain: 0.1 })); tone({ type: 'sine', f: 73, decay: 2.4, gain: 0.2 }); },
};

export function sfx(name, { throttle = 0 } = {}) {
  if (!enabled || !init() || ctx.state !== 'running') return;
  const now = performance.now();
  if (throttle && lastPlayed[name] && now - lastPlayed[name] < throttle) return;
  lastPlayed[name] = now;
  try { SFX[name]?.(); } catch { /* son indisponible */ }
}

// Ambiance : vent du vide, grincements lointains de la coque, accord grave.
function startAmbience() {
  ambience = true;
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320; lp.Q.value = 0.6;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 180;
  lfo.connect(lfoGain).connect(lp.frequency);
  const g = ctx.createGain(); g.gain.value = 0.22;
  src.connect(lp).connect(g).connect(ambBus);
  src.start(); lfo.start();
  [55, 82.4, 110].forEach((f, i) => {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.detune.value = (i - 1) * 4;
    const og = ctx.createGain(); og.gain.value = 0.035 / (i + 1);
    o.connect(og).connect(ambBus); o.start();
  });
  ambBus.gain.setTargetAtTime(0.5, ctx.currentTime, 2);
  const creak = () => {
    if (enabled && ctx.state === 'running') {
      const s = ctx.currentTime;
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      const f = 70 + Math.random() * 60;
      o.frequency.setValueAtTime(f, s); o.frequency.linearRampToValueAtTime(f * (0.8 + Math.random() * 0.5), s + 0.6);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 600 + Math.random() * 500; bp.Q.value = 9;
      const cg = ctx.createGain(); env(cg, s, 0.025, 0.15, 0.6);
      o.connect(bp).connect(cg).connect(ambBus); o.start(s); o.stop(s + 0.9);
    }
    setTimeout(creak, 6000 + Math.random() * 9000);
  };
  setTimeout(creak, 4000);
}
