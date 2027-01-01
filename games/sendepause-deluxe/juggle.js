// Jonglieren: Die Regie sieht den Wunsch des Publikums, das Studio wirft zu, der Gast hält den Takt (rig.js). Reine Regeln.
import { distance } from './layout.js';
import { PROPS } from './mishaps.js';
import { back, isProp, nameOf, take } from './carry.js';

const HOLD = 6000, MOST = 4, SHOW = 45_000; // so lang dauert der Auftritt
const wish = ({ s, pick }) => { const left = PROPS.filter((x) => !s.stage.air.includes(x.id)); s.stage.wish = left.length ? pick(left).id : null; };

export function start(ctx) {
  const { s, pick, random } = ctx, st = s.stage;
  const time = s.difficulty === 'hard' ? SHOW * 0.85 : SHOW;
  Object.assign(st, { air: [pick(PROPS).id], hold: 0, dropAt: 0, flight: null, left: time, total: time, speaker: 'host' });
  wish(ctx);
  ctx.speak('hostJuggle', Math.floor(random() * 3));
}
export function tick(ctx, dt) {
  const st = ctx.s.stage;
  st.left -= dt;
  st.speaker = st.total - st.left > 4000 ? 'guest' : 'host';
  st.hold = st.air.length === MOST ? st.hold + dt : 0;
  if (st.left <= 0) { end(ctx); st.over = true; return; }
  if (st.hold < HOLD) return;
  ctx.score(7);
  ctx.credit(st.who);
  ctx.say('Vier Stück in der Luft! Der Fisch wirkt fast lebendig.', true, 'show');
  st.over = true;
}
// Was gerade durch die Luft fliegt, nur für die Anzeige. kind: catch gefangen, wrong falsch, drop heruntergefallen
const fly = (s, kind, item, p) => { s.stage.flight = { kind, item, at: s.t, by: p.id, x: p.x, z: p.z }; };
export function act(ctx, p, name, i) {
  const { s } = ctx, st = s.stage, star = p.id === st.who;
  if (!['prop', 'toss', 'drop'].includes(name)) return false;
  if (name === 'prop' && !star) take(s, p, i, st.air);
  if (name === 'toss' && !star && isProp(p.item) && distance(p, s.players.find((q) => q.id === st.who)) < 5.5) {
    fly(s, p.item === st.wish ? 'catch' : 'wrong', p.item, p);
    if (p.item !== st.wish) back(ctx, p, 'wirft das Falsche. Das Publikum buht die Requisite aus.');
    else { st.air.push(p.item); p.item = null; ctx.score(3); ctx.credit(p.id); wish(ctx); }
  }
  if (name === 'drop' && star && st.air.length > 1 && s.t >= st.dropAt) {
    fly(s, 'drop', st.air.pop(), p);
    st.dropAt = s.t + 1000;
    ctx.score(-2);
    ctx.say('Eine ist runtergefallen und liegt wieder im Regal.', false, 'silly');
    wish(ctx);
  }
  return true;
}
export function end(ctx) {
  const half = ctx.s.stage.air.length >= 3;
  ctx.score(-9 * ctx.tune.bad * (half ? 0.5 : 1));
  if (!half) ctx.fail('Der Jongleur beherrschte vor allem das Bücken.');
  ctx.say(half ? 'Drei Stück, immerhin. Der Applaus ist höflich.' : 'Das war eher Werfen als Jonglieren.', false, 'show');
}

export function card(v, id, here) {
  const st = v.stage, mine = v.players.find((p) => p.id === id);
  if (id === st.who) return st.wish ? 'Drück A und D im Takt, immer wenn der Punkt außen ist. Das Studio wirft dir mehr zu!' : 'Alle vier in der Luft! Bleib im Takt!';
  if (isProp(mine?.item)) return `Wirf dem Gast das Stück zu: ${nameOf(mine.item)}!`;
  if (!st.wish) return null;
  if (here === 'control') return `Das Publikum ruft: ${callOf(st)} Sag es dem Studio, falls sie es nicht hören!`;
  return here === 'studio' ? 'Der Gast jongliert. Hör, was das Publikum ruft, hol es aus dem Regal und wirf es ihm zu!' : null;
}
// Was der Saal ruft, dieselbe Reihenfolge wie crowdWish in speech/lines.json
const CALLS = ['Die Ente! Die Ente!', 'Den Fisch! Den Fisch!', 'Die Krone! Die Krone!', 'Ananas! Ananas!'];
export const wishIndex = (st) => (st?.act === 'juggle' && st.phase === 'show' ? PROPS.findIndex((x) => x.id === st.wish) : -1);
export const callOf = (st) => CALLS[wishIndex(st)] ?? '';
export const board = (st) => ({ title: 'Das Publikum wünscht sich', lines: [st.wish ? nameOf(st.wish) : 'Weiter so!'] });
