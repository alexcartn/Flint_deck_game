// Rendu incrémental : on compare le nouveau HTML au DOM existant et on ne touche
// qu'à ce qui change. Les images ne sont plus redécodées, les animations en cours
// continuent, le focus reste en place : plus d'écran qui « clignote » à chaque clic.

// Classes posées par le code d'animation, à ne pas effacer pendant qu'elles jouent.
const KEEP = ['fresh', 'falling'];

const keyOf = (n) => (n.nodeType === 1
  ? n.getAttribute('data-key') || n.getAttribute('data-uid') || n.getAttribute('data-enemy') || n.getAttribute('data-pirate') || null
  : null);

const same = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName;

function syncAttrs(el, src) {
  for (const { name } of [...el.attributes]) if (!src.hasAttribute(name)) el.removeAttribute(name);
  for (const { name, value } of [...src.attributes]) {
    if (name === 'class') {
      const keep = KEEP.filter((k) => el.classList.contains(k) && !src.classList.contains(k));
      const next = keep.length ? `${value} ${keep.join(' ')}` : value;
      if (el.getAttribute('class') !== next) el.setAttribute('class', next);
    } else if (el.getAttribute(name) !== value) {
      el.setAttribute(name, value);
    }
  }
}

function patch(el, src) {
  if (el.nodeType !== 1) {
    if (el.nodeValue !== src.nodeValue) el.nodeValue = src.nodeValue;
    return;
  }
  syncAttrs(el, src);
  patchChildren(el, src);
}

function patchChildren(parent, src) {
  const olds = [...parent.childNodes];
  const keyed = new Map();
  for (const o of olds) { const k = keyOf(o); if (k) keyed.set(o.nodeName + k, o); }
  const used = new Set();
  let scan = 0;
  let pos = 0;
  for (const n of [...src.childNodes]) {
    const k = keyOf(n);
    let match = null;
    if (k) {
      const c = keyed.get(n.nodeName + k);
      if (c && !used.has(c)) match = c;
    } else {
      while (scan < olds.length && (used.has(olds[scan]) || keyOf(olds[scan]))) scan++;
      if (scan < olds.length && same(olds[scan], n)) match = olds[scan++];
    }
    let node = n;
    if (match) { used.add(match); patch(match, n); node = match; }
    const at = parent.childNodes[pos] || null;
    if (at !== node) parent.insertBefore(node, at);
    pos++;
  }
  while (parent.childNodes.length > pos) parent.lastChild.remove();
}

export function morph(root, html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  patchChildren(root, tpl.content);
}
