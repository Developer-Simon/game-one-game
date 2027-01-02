// Mitspieler an der Kulisse: Koch, Verkäufer, Wetterfrosch. Aufruf, Platz einnehmen, Ersatz. Reine Regeln, läuft nur beim Host.
import { COOK, distance, HOST_PATHS } from './layout.js';
import { cast } from './cast.js';

export const CALL = 12_000;
export const JOBS = {
  cooking: { name: 'Koch', helper: 'der Kantinenkoch', spot: COOK, lines: 'hostCookCall', at: 'hinter den Herd', key: 'An den Herd stellen' },
  shopping: { name: 'Verkäufer', helper: 'der Moderator', spot: HOST_PATHS.stand.at(-1), lines: 'hostSeller', at: 'hinter den Verkaufsstand', key: 'An den Stand stellen' },
  weather: { name: 'Wetterfrosch', helper: 'der Moderator', spot: HOST_PATHS.weather.at(-1), lines: 'hostFrog', at: 'neben die Wetterwand', key: 'An die Wetterwand stellen' },
};
export const onMark = (s) => (s?.stage?.marked ? s.stage.who : null); // steht fest auf seinem Platz
export const front = (s) => (s.stage?.marked ? s.stage.spot : s.host); // wer die Sendung gerade macht, für Requisiten und Wetter

export function call(ctx) {
  const { s } = ctx, st = s.stage, job = JOBS[st.kind], [p] = cast(ctx, 1);
  Object.assign(st, { who: p.id, spot: job.spot, marked: false, phase: 'call', left: Math.round(CALL * ctx.tune.task), total: Math.round(CALL * ctx.tune.task), hostStays: true, speaker: 'host' });
  ctx.say(`ist heute ${job.name}!`, true, 'call', p.name);
  ctx.speak(job.lines, Math.floor(ctx.random() * 2));
}
const dismiss = (st) => Object.assign(st, { who: null, marked: false, hostStays: false, speaker: 'host' });
// true: Es geht noch nicht los. Wer gerufen ist und noch im Spiel, wird nicht ersetzt, egal wie lange er braucht. replace springt nur ein, wenn er geht
export function tick(ctx, dt, frozen, replace) {
  const { s } = ctx, st = s.stage;
  if (!st.who) return false;
  const here = s.players.some((p) => p.id === st.who), called = st.phase === 'call';
  if (here && !called) return false;
  if (here) { if (!frozen) st.left -= dt; return true; }
  dismiss(st);
  replace(ctx, called);
  return true;
}
// Offen, solange der gerufene Mitspieler noch nicht am Platz steht
export const callTask = (st) => (st?.phase === 'call' && st.who ? { left: st.left, total: st.total, name: `der ${JOBS[st.kind].name}`, helper: JOBS[st.kind].helper } : null);
// Der Gerufene kommt nicht: Die Crew zahlt, und es geht weiter, als wäre er gegangen. replace springt ein wie in tick
export function callRescue(ctx, replace) {
  const { s } = ctx, st = s.stage, job = JOBS[st.kind], name = s.players.find((p) => p.id === st.who)?.name;
  ctx.score(-4 * ctx.tune.bad);
  ctx.say(`kommt nicht. Dann eben ohne ${job.name}.`, false, 'call', name);
  dismiss(st);
  replace(ctx, true);
  return st.kind === 'cooking' ? { who: 'chef', x: job.spot.x, z: job.spot.z, text: 'Ich mach das schon.' } : { who: 'host', x: job.spot.x, z: job.spot.z, text: 'Dann eben ich.' };
}
export function act({ s }, p, name, begin) {
  if (name !== 'mark') return false;
  const st = s.stage;
  if (st.phase !== 'call' || p.id !== st.who || distance(p, st.spot) > 2.6) return true;
  Object.assign(p, st.spot, { y: 0, low: false, item: null });
  Object.assign(st, { marked: true, speaker: 'star' });
  begin();
  return true;
}
export function card(v, id) {
  const st = v.stage, job = JOBS[st?.kind];
  if (!job || st.phase !== 'call') return null;
  const bar = Math.max(0, st.left / st.total);
  return id === st.who ? { key: 'call', kind: 'freeze', bar, text: `Du bist der ${job.name}! Ab ${job.at}!` } : { key: 'call', bar, text: `${v.players.find((p) => p.id === st.who)?.name} ist der ${job.name} und muss ${job.at}. Übernehmt so lange die Arbeit!` };
}
