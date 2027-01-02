// Pointe mit Requisite: Der Moderator hält sie, solange er redet, und legt sie dann auf seinen Tisch. Reine Regeln, läuft nur beim Host.
import { distance, HOST } from './layout.js';
import { PUNCH } from './speech/talk.js';

const LEAD = 400, TAIL = 900; // ms vom Überreichen bis zum Satz (pauseTalk in main.js) und für den Lacher danach
export const DUCK_PRESS = [0.02, 1.02]; // hier drückt er die Ente, und sie quakt: am Anfang und auf die Pointe
export const TIDY = 30_000; // so lange darf etwas auf dem Tisch liegen, dann kostet es, und danach jedes Mal wieder
export const freshTable = () => ({ handed: null, table: [], punched: {}, age: {} });
// i: welcher Satz dazu fällt, bei allen derselbe. Sie wechseln sich ab, auch von Sendung zu Sendung
export function hand(s, item) {
  const n = s.punched[item] ?? 0, i = (s.round + n) % PUNCH[item].length;
  s.punched = { ...s.punched, [item]: n + 1 };
  s.handed = { item, i, from: s.t, until: s.t + LEAD + PUNCH[item][i] * 1000 + TAIL };
}
export function lay(s, item) { if (!s.table.includes(item)) { s.table = [...s.table, item]; s.age = { ...s.age, [item]: 0 }; } }
// Was schon zu lange daliegt
export const late = (s) => s.table.filter((x) => (s.age[x] ?? 0) >= TIDY);
// Zählt die Liegezeit weiter und gibt zurück, was in diesem Takt Quote kostet
export function clutter(s, dt) {
  return s.table.filter((x) => {
    const before = s.age[x] ?? 0;
    s.age = { ...s.age, [x]: before + dt };
    return Math.floor((before + dt) / TIDY) > Math.floor(before / TIDY);
  });
}
// Nach der Pointe, aber noch nicht am Tisch: Dann trägt er sie, und jeder darf sie ihm abnehmen
export const carried = (s) => (s.handed && s.t >= s.handed.until ? s.handed.item : null);
// Steht er am Tisch, legt er sie nach der Pointe ab. Geht er früher weg, legt er sie gleich hin
export function tick(s) {
  if (!s.handed) return;
  const { host: h } = s, home = h.at === 'desk' && !h.moving, leaving = h.moving && distance(h, HOST) < 1;
  if (leaving || (home && carried(s))) { lay(s, s.handed.item); s.handed = null; }
}
// Jemand nimmt sie vom Tisch oder aus seiner Hand
export function remove(s, item) {
  s.table = s.table.filter((x) => x !== item);
  s.age = { ...s.age, [item]: 0 };
  if (carried(s) === item) s.handed = null;
}
// Wie weit die Geste ist: 0 bis 1 vom ersten bis zum letzten Wort, davor negativ, danach über 1
export const progress = ({ item, i, from }, t) => (t - from - LEAD) / (PUNCH[item][i] * 1000);
