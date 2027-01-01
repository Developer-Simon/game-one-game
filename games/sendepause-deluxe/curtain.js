// Vorhang vor dem Requisitenraum. Zu: niemand und keine Kulisse kommt durch. Offen darf er nicht auf Sendung sein. Reine Regeln, läuft nur beim Host.
import { CURTAIN, distance, GATE, setBox } from './layout.js';
import { sees } from './cameras.js';
import { offAir } from './clip.js';
import { onBreak } from './adbreak.js';

export const REACH = 2.4, GRACE = 2500, AGAIN = 10_000;
export const freshCurtain = () => ({ open: false, shown: 0, again: 0 });
// Was der geschlossene Vorhang versperrt, für Leute und Kulissen
export const curtainBox = (s) => (s.curtain && !s.curtain.open ? [[GATE.x - 0.1, GATE.from, GATE.x + 0.1, GATE.to]] : []);
// Ist der offene Durchgang auf der laufenden Kamera zu sehen?
export function exposed(s) {
  const cam = s.cams[s.live];
  if (!s.curtain?.open || !cam || cam.broken || cam.dirty || offAir(s.stage) || onBreak(s)) return false;
  return [0.1, 0.5, 0.9].some((k) => sees(s.live, cam, GATE.x + 0.1, GATE.from + (GATE.to - GATE.from) * k));
}
export function tick(ctx, dt, frozen) {
  const { s } = ctx, c = s.curtain;
  if (frozen) return;
  c.shown = exposed(s) ? c.shown + dt : Math.max(0, c.shown - dt);
  if (c.shown < GRACE || s.t < c.again) return;
  c.again = s.t + AGAIN;
  ctx.score(-3 * ctx.tune.bad);
  ctx.say('Der Requisitenraum ist auf Sendung. Zu Hause sieht man jetzt, dass alles aus Pappe ist.', false, 'curtain');
}
export function act(ctx, p, name) {
  if (name !== 'curtain') return false;
  const { s } = ctx, c = s.curtain;
  if (distance(p, CURTAIN) > REACH || s.mishaps.some((m) => m.type === 'boss' && m.phase === 'on')) return true;
  const stuck = c.open && s.sets.some((k) => { const [x1, z1, x2, z2] = setBox(k); return x1 < GATE.x + 0.1 && x2 > GATE.x - 0.1 && z1 < GATE.to && z2 > GATE.from; });
  if (stuck) ctx.say('zieht am Vorhang. Da steht noch eine Kulisse im Tor.', false, 'silly', p.name);
  else c.open = !c.open;
  return true;
}
export function card(v, id, here) {
  if (!v.curtain?.open) return null;
  if (exposed(v)) return { key: 'curtainOn', kind: 'freeze', text: here === 'studio' ? 'Der Requisitenraum ist im Bild! Zieh den Vorhang zu, das Seil hängt neben dem Tor!' : 'Der Requisitenraum ist im Bild! Schneid um oder lass den Vorhang zuziehen!' };
  return here === 'studio' && v.change?.phase !== 'on' ? { key: 'curtain', text: 'Der Vorhang zum Requisitenraum steht noch offen. Zieh ihn zu, bevor eine Kamera hinschwenkt!' } : null;
}
