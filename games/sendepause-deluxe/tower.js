// Turm: Die Regie kennt die Reihenfolge, das Studio bringt die Requisiten, der Gast hält das Gleichgewicht (rig.js). Reine Regeln.
import { distance, GUEST } from './layout.js';
import { PROPS, steps } from './mishaps.js';
import { back, isProp, nameOf, take } from './carry.js';

const HOLD = 4000, SHOW = 45_000; // so lang dauert der Auftritt
const NUMBER = { 3: 'Drei', 4: 'Vier' }; // Stückzahl je Stufe, siehe steps

export function start(ctx) {
  const { s, shuffle, random } = ctx, st = s.stage, goal = steps(ctx, [3, 4, 4]), time = Math.round(SHOW * ctx.tune.task);
  Object.assign(st, { goal, order: shuffle(PROPS.map((x) => x.id)).slice(0, goal), tower: [], lean: 0, hold: 0, dropAt: 0, left: time, total: time, speaker: 'host' });
  ctx.speak('hostTower', Math.floor(random() * 3));
}
export function tick(ctx, dt) {
  const st = ctx.s.stage;
  st.left -= dt;
  st.speaker = st.total - st.left > 4000 ? 'guest' : 'host';
  st.hold = st.tower.length === st.order.length ? st.hold + dt : 0;
  if (st.hold < HOLD) return;
  ctx.score(7);
  ctx.credit(st.who);
  ctx.say('Der Turm steht! Architekten sind beunruhigt.', true, 'show');
  st.over = true;
}
// Rettung: Der Auftritt ist vorbei. Halb gebaut zählt halb
export function rescue(ctx) {
  const st = ctx.s.stage, half = st.tower.length >= 3;
  ctx.score(-9 * ctx.tune.bad * (half ? 0.5 : 1));
  if (!half) ctx.fail('Ein Turm wurde angekündigt. Gezeigt wurde Boden.');
  ctx.say(half ? 'Fast ein Turm. Die Zuschauer haben mitgelitten.' : 'Aus dem Turm wurde nichts. Die Statik war dagegen.', false, 'show');
  st.over = true;
  return { who: 'lady', x: GUEST.x, z: GUEST.z, text: 'Das reicht jetzt.' };
}
export function act(ctx, p, name, i, value) {
  const { s } = ctx, st = s.stage, star = p.id === st.who;
  if (!['prop', 'stack', 'lean', 'drop'].includes(name)) return false;
  if (name === 'prop' && !star) take(s, p, i, st.tower);
  if (name === 'lean' && star && Number.isFinite(value)) st.lean = Math.max(-1, Math.min(1, value));
  if (name === 'stack' && !star && isProp(p.item) && distance(p, s.players.find((q) => q.id === st.who)) < 3.2) {
    if (p.item !== st.order[st.tower.length]) back(ctx, p, 'bringt das falsche Stockwerk.');
    else { st.tower.push(p.item); p.item = null; ctx.score(2); ctx.credit(p.id); }
  }
  if (name === 'drop' && star && st.tower.length && s.t >= st.dropAt) {
    st.tower.pop();
    Object.assign(st, { lean: 0, dropAt: s.t + 1000 });
    ctx.slip(); ctx.score(-3);
    ctx.say('Der Turm kippt! Das oberste Stück liegt wieder im Regal.', false, 'silly');
  }
  return true;
}
export function end() {}
// Der ganze Auftritt ist offen, bis der Turm steht
export const task = ({ stage: st }) => ({ left: st.left, total: st.total, name: 'der Turm', helper: 'Frau Krawuttke' });

export function card(v, id, here) {
  const st = v.stage, mine = v.players.find((p) => p.id === id);
  if (id === st.who) return st.tower.length === st.order.length ? `${NUMBER[st.goal]} Stück! Nur noch kurz halten!` : 'Halt den Turm mit A und D im Gleichgewicht. Das Studio bringt dir das nächste Stück.';
  if (isProp(mine?.item)) return `Bring dem Gast das Stück: ${nameOf(mine.item)}!`;
  if (st.tower.length === st.order.length) return null;
  if (here === 'control') return `Der Gast baut einen Turm. Als Nächstes kommt: ${nameOf(st.order[st.tower.length])}. Sag es dem Studio!`;
  return here === 'studio' ? 'Der Gast baut einen Turm. Frag die Regie, was als Nächstes aus dem Regal kommt!' : null;
}
export const board = (st) => ({ title: 'Turm, von unten nach oben', lines: st.order.map((id, i) => `${i + 1}. ${nameOf(id)}${i < st.tower.length ? ' ✓' : ''}`) });
