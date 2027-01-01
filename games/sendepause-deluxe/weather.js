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
export const LASTS = 5000, HOLD = 1500, POUR = 3.4;
const PAUSE = 2500, SINGLES = Object.keys(EFFECTS).map((e) => [e]);
export const isTool = (item) => TOOLS.some((x) => x.id === item);
const clear = (s) => s.players.forEach((p) => { if (isTool(p.item)) p.item = null; });

function ask(ctx) {
  const st = ctx.s.stage, at = st.order[st.n];
  Object.assign(st, { n: st.n + 1, phase: 'ask', left: st.time, total: st.time, place: st.map[at].place, needs: st.map[at].needs, on: {}, by: {}, hold: 0, wet: false });
  if (!st.marked) ctx.speak('hostWeather', st.map[at].place); // der Wetterfrosch sagt es selbst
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
  if (actor.tick(ctx, dt, frozen, (c, called) => { if (called) ask(c); else if (st.phase === 'ask') c.speak('hostWeather', st.place); })) return;
  if (frozen) { for (const e in st.on) st.on[e] += dt; return; } // solange der Chef schaut, bleibt auch das Wetter stehen
  if (st.phase === 'done') return;
  st.left -= dt;
  if (st.phase === 'pause') { if (st.left <= 0) { if (st.n < st.count) ask(ctx); else st.phase = 'done'; } return; }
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
  if (name === 'tool') {
    const tool = TOOLS[i];
    if (tool && p.item !== 'extinguisher' && !s.players.some((q) => q.item === tool.id)) p.item = tool.id;
    return true;
  }
  if (!['sun', 'wind', 'thunder', 'pour'].includes(name)) return false;
  const effect = name === 'pour' ? TOOLS.find((x) => x.id === p.item)?.effect : name;
  if (st.phase !== 'ask' || !effect || (name === 'pour' && distance(p, actor.front(s)) > POUR)) return true;
  const fresh = !(st.on[effect] > s.t);
  st.on = { ...st.on, [effect]: s.t + LASTS };
  st.by = { ...st.by, [effect]: p.id };
  if (name === 'pour' && !st.wet && !p.low && inShot(s, p)) { st.wet = true; ctx.slip(); ctx.score(-2); ctx.say('gießt gut sichtbar ins Bild. Der Zauber ist dahin.', false, 'silly', p.name); }
  if (!st.needs.includes(effect) && fresh) { ctx.slip(); ctx.score(-3); ctx.say(`macht ${EFFECTS[effect]}. In ${PLACES[st.place]} sehen sie aus dem Fenster und wundern sich.`, false, 'silly', p.name); }
  return true;
}
export function end(ctx) { clear(ctx.s); }

// Offen, solange der Wetterfrosch ruft oder das Wetter noch nicht stimmt
export function task({ stage: st }) {
  if (st.phase === 'call') return actor.callTask(st);
  if (st.phase === 'ask') return { left: st.left, total: st.total, name: `das Wetter für ${PLACES[st.place]}`, helper: 'der Moderator' };
  return null;
}
// ---------- Texte für die Anzeige ----------
export function card(v, id, here) {
  const st = v.stage;
  if (st?.kind !== 'weather' || st.phase !== 'ask') return null;
  const tool = TOOLS.find((x) => x.id === v.players.find((p) => p.id === id)?.item), place = PLACES[st.place];
  const text = st.marked && st.who === id ? `Du sagst das Wetter an: für ${place}! Das wissen nur du und dein Gewissen, also sag es laut!`
    : here === 'control' ? 'Wetter! Frag das Studio nach dem Ort. Auf der Karte rechts an der Wand steht, was dort los ist.'
    : tool ? `Du hast ${tool.id === 'can' ? 'die Gießkanne' : 'den Schnipsel-Eimer'}. Stell dich zu ihm und warte auf dein Zeichen. Geduckt (C) sieht dich keiner.`
    : st.marked ? 'Der Wetterfrosch sagt den Ort an. Die Regie weiß, was dort los ist. Macht das Wetter gleichzeitig!'
    : here === 'booth' ? `Es geht um ${place}. Frag die Regie! Für Donner hängt das Blech rechts neben der Tür.`
    : `Es geht um ${place}. Frag die Regie, was dort los ist, und macht das Wetter gleichzeitig!`;
  return { key: `weather${st.n}`, text, bar: Math.max(0, st.left / st.total) };
}
export const board = (st) => (st?.kind === 'weather' && st.phase !== 'done' ? { title: 'Wetterkarte', lines: st.map.map((m) => `${PLACES[m.place]}: ${m.needs.map((e) => EFFECTS[e]).join(' + ')}`) } : null);
