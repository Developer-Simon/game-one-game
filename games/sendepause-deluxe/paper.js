// Das Kreisblatt am Ende der Sendung: Kurve, Höhepunkte, Bereiche und Preise. Nur textContent, kein Markup aus Daten.
import { LEVELS } from './mishaps.js';

const W = 600, H = 160, PAD = 12;
const y = (v, h = H) => h - h * Math.min(100, Math.max(0, v)) / 100;

// Kurve als SVG-Pfad, Werte 0 bis 100 %
export function path(curve, w, h) {
  if (!curve.length) return '';
  const pts = curve.length === 1 ? [[0, curve[0]], [1, curve[0]]] : curve.map((v, i) => [i / (curve.length - 1), v]);
  return pts.map(([f, v], i) => `${i ? 'L' : 'M'}${Math.round(f * w * 10) / 10} ${Math.round(y(v, h) * 10) / 10}`).join('');
}

const svg = (tag, attrs = {}, text) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
};
const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };

function chart(n) {
  const at = (x) => n.curve.length ? n.curve[Math.round(x * (n.curve.length - 1))] : n.rating;
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Quotenverlauf, im Schnitt ${n.average} Prozent`, class: 'chart' });
  for (const [from, to] of n.breaks) {
    s.append(svg('rect', { x: from * W, y: 0, width: Math.max(2, (to - from) * W), height: H, fill: '#ddd3ba' }),
      svg('text', { x: from * W + 4, y: 16, fill: '#3a352a', 'font-size': 13, 'font-family': 'system-ui, sans-serif' }, 'Werbepause'));
  }
  s.append(svg('path', { d: path(n.curve, W, H), fill: 'none', stroke: '#1d1a14', 'stroke-width': 3, 'stroke-linejoin': 'round' }));
  n.moments.forEach((m, i) => {
    const cx = Math.min(W - PAD, Math.max(PAD, m.x * W)), cy = y(at(m.x));
    s.append(svg('circle', { cx, cy, r: 11, fill: '#1d1a14', stroke: '#f6f0df', 'stroke-width': 2 }),
      svg('text', { x: cx, y: cy + 4.5, 'text-anchor': 'middle', fill: '#f6f0df', 'font-size': 12, 'font-weight': 700, 'font-family': 'system-ui, sans-serif' }, String(i + 1)));
  });
  return s;
}

// Box neu füllen: Schlagzeile, Noten, Kurve, Höhepunkte, Bereiche, Preise, Quizmeister
// extra (die Erfahrung) steht gleich unter der Note: Das ist die Belohnung, die Einzelheiten kommen danach
export function render(box, n, extra) {
  const level = LEVELS[n.level]?.name ?? n.level;
  box.replaceChildren(
    el('h2', { textContent: n.title }),
    el('div', { className: 'grade' }, el('strong', { className: 'stamp', textContent: n.grade }),
      el('p', {}, el('b', { textContent: 'Gesamtnote' }), el('span', { textContent: `${level} · Quote im Schnitt ${n.average} %` }))),
    ...(extra ? [extra] : []),
    chart(n),
    el('ol', { className: 'moments' }, ...n.moments.map((m) => el('li', {}, el('span', { className: 'label', textContent: m.label }), ` ${m.review}`))),
    el('div', { className: 'areas' }, ...n.areas.map((a) => el('div', { className: 'area' },
      el('span', { className: 'label', textContent: a.name }), el('strong', { textContent: a.grade }), el('p', { textContent: a.detail })))),
    el('ul', { className: 'awards' }, ...n.awards.map((a) => el('li', {}, el('strong', { textContent: a.name }), ` ${a.title}`))),
    ...(n.master ? [el('p', { className: 'master', textContent: n.master })] : []),
  );
}
