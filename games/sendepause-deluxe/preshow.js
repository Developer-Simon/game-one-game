// Vorlauf: Das Publikum kommt herein, die Crew spricht sich ab. Erst danach beginnt die Sendung, bis dahin steht ihre Uhr. Reine Regeln, läuft nur beim Host.
import { arrive } from './host.js';
import { CROWD_SEATED, DRESSING_SPAWNS, isHall } from './layout.js';
import { RUBRICS } from './rundown.js';

export const TIME = 36_000, COUNT = 5000, CLAP_AT = 28_000;
const LINES = [5000, 11_000, 17_000, 23_000], TALK = 5000; // wann der Moderator was zum Saal sagt: hostWarm in speech/lines.json, der letzte Satz gehört zum Countdown
// at: Zeit seit dem Einlass, go: die letzten Sekunden laufen, clap: einmal Klatschen üben
export const fresh = () => ({ at: 0, left: TIME, total: TIME, go: false, ready: [], said: 0, talk: 0, clap: false, queue: [], probe: null });
// Die Crew beginnt in der Garderobe, der Moderator geht voraus
export function begin(s) {
  s.pre = fresh();
  arrive(s.host, 0);
  s.players.forEach((p, i) => { const [x, z] = DRESSING_SPAWNS[i % DRESSING_SPAWNS.length]; Object.assign(p, { x, z }); });
}
export const allReady = (s) => s.players.length > 0 && s.players.every((p) => s.pre.ready.includes(p.id));

// Liefert true, sobald die Sendung beginnt
export function tick(ctx, dt) {
  const { s } = ctx, p = s.pre, speak = (i) => { p.talk = p.at + TALK; ctx.speak('hostWarm', i); };
  if (ctx.rehearse(dt)) return false; // solange geprobt wird, steht der Vorlauf
  p.at += dt; p.left -= dt;
  arrive(s.host, p.at);
  if (p.go) return p.left <= 0;
  if (p.at >= LINES[p.said]) speak(p.said++);
  if (!p.clap && p.at >= CLAP_AT) { p.clap = true; s.mood = 0.8; }
  if (p.at >= CROWD_SEATED && !p.queue.length && (allReady(s) || p.left <= 0)) { Object.assign(p, { go: true, left: COUNT, total: COUNT }); speak(LINES.length); }
  return false;
}
export function emoted(s, p, emote) { if (emote === 'thumbs' && !s.pre.ready.includes(p.id)) s.pre.ready = [...s.pre.ready, p.id]; }

// job: Aufgabe des Spielers in Worten
export function cards(v, id, job) {
  const p = v.pre, bar = Math.max(0, p.left / p.total), n = v.players.filter((x) => p.ready.includes(x.id)).length;
  const names = [...new Set((v.pre.rundown ?? v.rundown).map((g) => g.id))].filter((x) => x !== 'change' && x !== 'clip').map((x) => RUBRICS[x].name);
  const text = p.go ? 'Achtung, gleich sind wir auf Sendung. Alle auf ihre Plätze!'
    : allReady(v) ? 'Alle sind bereit. Es geht los, sobald das Publikum sitzt.'
      : p.ready.includes(id) ? `Du bist bereit. Bisher ${n} von ${v.players.length}.` : `Das Publikum kommt herein. Sprecht euch ab! Wer bereit ist, zeigt Daumen hoch (Taste 2). Bisher ${n} von ${v.players.length}.`;
  const me = v.players.find((x) => x.id === id), away = me && isHall(me.x, me.z);
  return [...(away ? [{ key: 'preWay', kind: p.go ? 'freeze' : '', text: 'Ins Studio: aus der Garderobe in den Flur, dann links durch die braune Tür.' }] : []), { key: `pre${p.go}`, kind: p.go ? 'freeze' : '', bar, text }, { key: 'preJob', text: job }, { key: 'prePlan', text: `Heute: ${names.join(', ')}.` }];
}
