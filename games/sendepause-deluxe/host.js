// Der Moderator läuft zur Kulisse und zurück zum Tisch. Reine Regeln, läuft nur beim Host.
import { distance, HOST_IN, HOST_OUT, HOST_PATHS } from './layout.js';
import { RUBRICS, segmentAt } from './rundown.js';
import { shooting } from './cameras.js';
import { clinging } from './fan.js';

const PATHS = { ...HOST_PATHS, door: HOST_OUT };
const SPEED = 1.35, HURRY = 2.6, ENTER = 2.2, // beleidigt geht er schneller
  PATIENCE = 6000, AGAIN = 16_000;
export const freshHost = () => ({ ...HOST_PATHS.stand[0], at: 'desk', way: 0, moving: false });
export const lengthOf = (path) => path.slice(1).reduce((sum, p, i) => sum + distance(path[i], p), 0);

function stand(h, path, way) {
  let left = way, i = 0;
  for (; i < path.length - 2 && left > distance(path[i], path[i + 1]); i++) left -= distance(path[i], path[i + 1]);
  const a = path[i], b = path[i + 1], k = left / distance(a, b);
  h.x = a.x + (b.x - a.x) * k; h.z = a.z + (b.z - a.z) * k;
}
// Vorlauf: at ms nach dem Einlass, er kommt durch den Flur an seinen Tisch
export function arrive(h, at) {
  const all = lengthOf(HOST_IN), way = Math.max(0, Math.min(all, (at - 1500) / 1000 * ENTER));
  stand(h, HOST_IN, way);
  h.moving = way < all;
}

// Wo er hingehört: zur Kulisse seiner Rubrik, sobald sie steht, sonst an den Tisch
function goal(s) {
  if (s.pre?.probe?.step === 'dark') return 'desk';
  if (s.standin) return s.standin.phase === 'back' ? 'desk' : 'door';
  const r = RUBRICS[segmentAt(s.rundown, s.t).id];
  return r.walks && !(s.stage && s.stage.hostStays) && s.change?.phase !== 'on' && s.sets.some((k) => k.id === r.set && k.at === 'stage') ? r.set : 'desk';
}
export function tick(ctx, dt) {
  const { s } = ctx, h = s.host, to = goal(s);
  if (h.at !== to && h.way === 0) h.at = to;
  const path = PATHS[h.at];
  if (path && clinging(s)) h.moving = false; // der Superfan lässt ihn nicht weg
  else if (path) {
    const all = lengthOf(path), end = h.at === to ? all : 0, step = (h.at === 'door' ? HURRY : SPEED) * dt / 1000;
    h.way = h.way < end ? Math.min(end, h.way + step) : Math.max(end, h.way - step);
    h.moving = h.way !== end;
    stand(h, path, h.way);
    if (h.way === 0) h.at = 'desk';
  }
  if (s.pre?.probe?.step === 'dark') return;
  // Zeigt ihn keine Kamera, wartet er höflich und beschwert sich dann
  const lost = !s.standin && !h.moving && s.speaker === 'host' && !s.mishaps.length && !shooting(s, 'host').length;
  s.lostFor = lost && !s.ad ? (s.lostFor ?? 0) + dt : 0; // in der Werbepause beschwert er sich nicht
  if (s.ad || s.lostFor < PATIENCE || s.t < (s.moanAt ?? 0)) return;
  s.moanAt = s.t + AGAIN;
  ctx.speak('hostLost', Math.floor(ctx.random() * 3));
}
