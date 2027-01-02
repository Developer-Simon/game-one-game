// Wetter: Der Moderator nennt den Ort, die Regie hat die Karte, die Crew macht das Wetter selbst. Reine Regeln, läuft nur beim Host.
import { distance } from './layout.js';
import { inShot } from './spot.js';
import * as actor from './actor.js';
import { steps } from './mishaps.js';

export const EFFECTS = { sun: 'Sonne', rain: 'Regen', snow: 'Schnee', wind: 'Wind', thunder: 'Donner' };
export const TOOLS = [{ id: 'can', name: 'Gießkanne', effect: 'rain' }, { id: 'bucket', name: 'Schnipsel-Eimer', effect: 'snow' }];
// Dieselbe Reihenfolge wie hostWeather in speech/lines.json
export const PLACES = ['Wanne-Eickel', 'Bad Seltsam', 'Buxtehude', 'Klein Nirgendwo', 'Oberunterberg', 'Castrop-Rauxel', 'Bielefeld', 'Sankt Zugluft'];
const PAIRS = [['rain', 'thunder'], ['snow', 'wind'], ['sun', 'rain'], ['rain', 'wind'], ['thunder', 'wind'], ['sun', 'snow'], ['sun', 'wind'], ['snow', 'thunder']];
export const REPEAT = 12_000; // so oft nennt der Moderator den Ort
export const LASTS = 5000, HOLD = 1500, POUR = 3.4;
const PAUSE = 2500, SINGLES = Object.keys(EFFECTS).map((e) => [e]);
export const isTool = (item) => TOOLS.some((x) => x.id === item);

// Der Wetterfrosch sagt es selbst. Redet der Moderator gerade, holt er es nach
function announce(ctx, dt) {
  const { s } = ctx, st = s.stage;
  if (st.marked || s.ad || (st.sayIn -= dt) > 0) return;
  if (ctx.speak('hostWeather', st.place) !== false) st.sayIn = REPEAT;
}
function ask(ctx) {
  const st = ctx.s.stage, at = st.order[st.n];
  Object.assign(st, { n: st.n + 1, phase: 'ask', left: st.time, total: st.time, place: st.map[at].place, needs: st.map[at].needs, on: {}, by: {}, hold: 0, wet: false });
  st.sayIn = 0;
  announce(ctx, 0);
}
const rest = (st) => Object.assign(st, { phase: 'pause', left: PAUSE, total: PAUSE, on: {}, hold: 0 });
export const running = (st, t) => Object.keys(st?.on ?? {}).filter((e) => st.on[e] > t);

export function start(ctx) {
  const { s, shuffle } = ctx, n = s.players.length, fewer = n <= 2, count = steps(ctx, [2, 3, 4], fewer);
  const needs = n === 1 ? shuffle(SINGLES) : [...shuffle(PAIRS).slice(0, 3), ...shuffle(SINGLES).slice(0, 2)], places = shuffle(PLACES.map((_, i) => i));
  const map = [0, 1, 2, 3, 4].map((i) => ({ place: places[i], needs: needs[i] }));
  s.stage = { kind: 'weather', count, n: 0, time: Math.round((fewer ? 25_000 : 16_000) * ctx.tune.task), map, order: shuffle([0, 1, 2, 3, 4]) };
  if (ctx.acting && n >= 6 && ctx.random() < 0.5) { s.stage.count = 2; actor.call(ctx); } else ask(ctx);
}
export function tick(ctx, dt, frozen) {
  const { s } = ctx, st = s.stage;
  if (actor.tick(ctx, dt, frozen, (c, called) => { if (called) ask(c); else if (st.phase === 'ask') st.sayIn = 0; })) return;
  if (frozen) { for (const e in st.on) st.on[e] += dt; return; } // solange der Chef schaut, bleibt auch das Wetter stehen
  if (st.phase === 'done') return;
  st.left -= dt;
  if (st.phase === 'pause') { if (st.left <= 0) { if (st.n < st.count) ask(ctx); else st.phase = 'done'; } return; }
  announce(ctx, dt);
  const on = running(st, s.t);
  st.hold = on.length === st.needs.length && st.needs.every((e) => on.includes(e)) ? st.hold + dt : 0;
  if (st.hold >= HOLD) {
    ctx.score(7);
    for (const id of new Set(Object.values(st.by))) ctx.credit(id);
    ctx.say(`${PLACES[st.place]}: Vorhersage eingetroffen. Der Moderator wirkt überrascht.`, true, 'weather');
    return void rest(st);
  }
}
// Rettung: Das Wetter fällt aus. Die Crew zahlt, und die Pause beginnt
export function rescue(ctx) {
  const { s } = ctx, st = s.stage;
  if (st.phase === 'call') return actor.callRescue(ctx, (c) => ask(c));
  ctx.score(-12 * ctx.tune.bad);
  ctx.fail('Das Wetter fiel aus. Meteorologen sprechen von einem Studio.');
  ctx.say(`In ${PLACES[st.place]} gibt es heute kein Wetter. Die Leute dort sind verwirrt.`, false, 'weather');
  rest(st);
  const { x, z } = actor.JOBS.weather.spot;
  return { who: 'host', x, z, text: 'Draußen ist … Wetter.' };
}
export function act(ctx, p, name, i) {
  const { s } = ctx, st = s.stage;
  if (actor.act(ctx, p, name, () => ask(ctx))) return true;
  if (!['sun', 'wind', 'thunder', 'pour'].includes(name)) return false;
  const effect = name === 'pour' ? TOOLS.find((x) => x.id === p.item)?.effect : name;
  if (st.phase !== 'ask' || !effect || (name === 'pour' && distance(p, actor.front(s)) > POUR)) return true;
  const fresh = !(st.on[effect] > s.t);
  st.on = { ...st.on, [effect]: s.t + LASTS };
  st.by = { ...st.by, [effect]: p.id };
  if (name === 'pour' && !st.wet && !p.low && inShot(s, p)) { st.wet = true; ctx.slip(); ctx.score(-2); ctx.say('gießt gut sichtbar ins Bild. Der Zauber ist dahin.', false, 'silly', p.name); }
  if (!st.needs.includes(effect) && fresh) { ctx.slip(); ctx.score(-3); ctx.say(`macht ${EFFECTS[effect]}. Dort sehen sie aus dem Fenster und wundern sich.`, false, 'silly', p.name); }
  return true;
}
export function end() {}

// Offen, solange der Wetterfrosch ruft oder das Wetter noch nicht stimmt
export function task({ stage: st }) {
  if (st.phase === 'call') return actor.callTask(st);
  if (st.phase === 'ask') return { left: st.left, total: st.total, name: 'das Wetter', helper: 'der Moderator' };
  return null;
}
// ---------- Texte für die Anzeige ----------
const LISTEN = 'Hör zu, welchen Ort der Moderator nennt, und sag ihn der Regie!';
// Lässt sich die Aufnahme nicht hören, steht der Ort als Sprechblase über dem Moderator
export const caption = (st, audible) => (!audible && st?.kind === 'weather' && st.phase === 'ask' && !st.marked ? `Und jetzt: ${PLACES[st.place]}!` : '');
export function card(v, id, here) {
  const st = v.stage;
  if (st?.kind !== 'weather' || st.phase !== 'ask') return null;
  const tool = TOOLS.find((x) => x.id === v.players.find((p) => p.id === id)?.item), place = PLACES[st.place];
  const text = st.marked && st.who === id ? `Du sagst das Wetter an: für ${place}! Das wissen nur du und dein Gewissen, also sag es laut!`
    : here === 'control' ? 'Wetter! Frag das Studio nach dem Ort. Auf der Karte rechts an der Wand steht, was dort los ist.'
    : tool ? `Du hast ${tool.id === 'can' ? 'die Gießkanne' : 'den Schnipsel-Eimer'}. Stell dich zu ihm und warte auf dein Zeichen. Geduckt (C) sieht dich keiner.`
    : st.marked ? 'Der Wetterfrosch sagt den Ort an. Die Regie weiß, was dort los ist. Macht das Wetter gleichzeitig!'
    : here === 'booth' ? `${LISTEN} Für Donner hängt das Blech rechts neben der Tür.`
    : `${LISTEN} Sie weiß, was dort los ist. Macht das Wetter dann gleichzeitig!`;
  return { key: `weather${st.n}`, text, bar: Math.max(0, st.left / st.total) };
}
export const board = (st) => (st?.kind === 'weather' && st.phase !== 'done' ? { title: 'Wetterkarte', lines: st.map.map((m) => `${PLACES[m.place]}: ${m.needs.map((e) => EFFECTS[e]).join(' + ')}`) } : null);
