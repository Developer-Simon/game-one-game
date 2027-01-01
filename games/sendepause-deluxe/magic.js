// Zaubertrick: Der Gast lenkt ab, ein Kollege schmuggelt die Requisite geduckt unter den Tisch. Reine Regeln.
import { distance, GUEST, UNDER } from './layout.js';
import { PROPS, steps } from './mishaps.js';
import { back, isProp, nameOf, take } from './carry.js';
import { inShot } from './spot.js';

const PAUSE = 1500, DISTRACTED = 4000, SEEN = 700;

function announce(ctx) {
  const st = ctx.s.stage;
  Object.assign(st, { want: st.order[st.n], n: st.n + 1, step: 'ask', left: st.time, total: st.time, hidden: false, distract: 0, peek: 0, speaker: 'host' });
}
const rest = (st) => Object.assign(st, { step: 'pause', left: PAUSE, total: PAUSE, hidden: false });

export function start(ctx) {
  const { s, shuffle, random } = ctx, fewer = s.players.length <= 4, count = steps(ctx, [2, 3, 4], fewer);
  Object.assign(s.stage, { count, n: 0, time: Math.round((fewer ? 24_000 : 16_000) * ctx.tune.task), order: shuffle(PROPS.map((x) => x.id)), shown: null, shownUntil: 0 });
  announce(ctx);
  ctx.speak('hostMagic', Math.floor(random() * 3));
}
// Rettung: Der Trick wird nicht gezogen, die Pause beginnt
export function rescue(ctx) {
  ctx.score(-9 * ctx.tune.bad);
  ctx.fail('Der Zauberer zog minutenlang nichts aus seinem Hut.');
  ctx.say('Der Hut ist leer. Der Zauberer schaut selbst noch mal nach.', false, 'show');
  rest(ctx.s.stage);
  return { who: 'lady', x: GUEST.x, z: GUEST.z, text: 'Der Hut ist leer, junger Mann.' };
}
export function tick(ctx, dt) {
  const { s } = ctx, st = s.stage;
  st.left -= dt;
  if (st.step === 'pause') { if (st.left <= 0) { if (st.n < st.count) announce(ctx); else st.over = true; } return; }
  st.speaker = st.total - st.left > 3000 || st.n > 1 ? 'guest' : 'host';
  const seen = s.players.find((p) => p.id !== st.who && isProp(p.item) && !p.low && inShot(s, p));
  st.peek = seen ? st.peek + dt : 0;
  if (st.peek >= SEEN) { st.peek = 0; back(ctx, seen, 'schleppt den Trick quer durchs Bild. Magie ist das nicht.'); }
}
// Offen, solange der Trick nicht gezogen ist (der Gast wartet, die Zeit läuft ins Minus)
export const task = ({ stage: st }) => (st.step === 'ask' ? { left: st.left, total: st.total, name: 'der Zaubertrick', helper: 'Frau Krawuttke' } : null);
export function act(ctx, p, name, i) {
  const { s } = ctx, st = s.stage, star = p.id === st.who;
  if (!['prop', 'hide', 'pull'].includes(name)) return false;
  if (st.step !== 'ask') return true;
  if (name === 'prop' && !star) take(s, p, i, st.hidden ? [st.want] : []);
  if (name === 'hide' && !star && isProp(p.item) && p.low && !st.hidden && s.t < st.distract && distance(p, UNDER) < 1.8) {
    if (p.item !== st.want) back(ctx, p, 'schmuggelt das Falsche unter den Tisch.');
    else { p.item = null; st.hidden = true; ctx.credit(p.id); }
  }
  if (name === 'pull' && star && st.hidden) {
    ctx.score(7);
    ctx.credit(p.id);
    ctx.say(`${nameOf(st.want)} aus dem Hut! Das Publikum hat nichts gemerkt.`, true, 'show');
    Object.assign(st, { shown: st.want, shownUntil: s.t + PAUSE });
    rest(st);
  }
  return true;
}
export function emoted({ s }, p) { if (p.id === s.stage.who) s.stage.distract = s.t + DISTRACTED; }
export function end() {}

export function card(v, id, here) {
  const st = v.stage, mine = v.players.find((p) => p.id === id);
  if (st.step !== 'ask') return null;
  const distracted = v.t < st.distract;
  if (id === st.who) return st.hidden ? 'Sie liegt unter dem Tisch. Zieh sie aus dem Hut (E)!' : `Zauber etwas aus dem Hut: ${nameOf(st.want)}! Sag dem Studio, was du brauchst, und lenk mit Emotes ab (1 bis 6).`;
  if (isProp(mine?.item)) return distracted ? 'Alle schauen auf den Gast. Jetzt geduckt unter den Tisch damit (C halten, E)!' : 'Schleich dich geduckt (C) an den Tisch und warte, bis der Gast mit einem Emote ablenkt!';
  if (st.hidden) return null;
  if (here === 'control') return 'Zaubertrick! Ein Kollege schmuggelt etwas unter den Tisch. Schalte auf eine Kamera, die ihn nicht sieht!';
  return here === 'studio' ? 'Der Gast zaubert. Frag ihn, was er aus dem Regal zwischen den Türen braucht!' : null;
}
