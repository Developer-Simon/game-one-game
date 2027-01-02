import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { card, offers } from './carry.js';
import { PROPS, rescueMishap } from './mishaps.js';
import { carried, progress, TIDY } from './punch.js';
import { PUNCH } from './speech/talk.js';
import { crew } from './testcrew.js';
import * as L from './layout.js';

const DT = 50, speech = JSON.parse(readFileSync(new URL('./speech/lines.json', import.meta.url)));
const quiet = (seed = 7) => { const g = crew(3, seed, 'normal', false, ['intro', 'finale']); g.tick(DT); return g; };
const run = (g, ms) => { for (let t = 0; t < ms; t += DT) g.tick(DT); };
const told = (seed = 7) => { // p0 hat die richtige Requisite gerade überreicht
  const g = quiet(seed); g.s.round = seed; g.spawn('prop'); const m = g.s.mishaps.find((x) => x.type === 'prop'); Object.assign(m, { phase: 'on', want: PROPS[(seed >> 1) % 4].id });
  g.act('p0', 'prop' + PROPS.findIndex((p) => p.id === m.want)); g.act('p0', 'host'); return [g, m.want];
};
const offer = (g, id, item) => offers(g.s, g.s.players.find((p) => p.id === id)).find((x) => x.item === item);

test('Pointen: zu jedem Satz steht seine Länge da', () => {
  assert.deepEqual(Object.keys(PUNCH).sort(), PROPS.map((p) => p.id).sort());
  for (const [id, times] of Object.entries(PUNCH)) assert.ok(times.length === speech[id].length && times.every((t) => t > 2 && t < 12), id);
});
test('Pointe: er hält die Requisite genau so lange wie den Satz, dann liegt sie auf dem Tisch', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 8; seed++) {
    const [g, item] = told(seed), { i, from, until } = g.s.handed, time = PUNCH[item][i] * 1000; seen.add(item + i);
    assert.ok(until - from > time && until - from < time + 1500);
    run(g, until - from - DT); assert.ok(g.s.handed?.item === item && !offer(g, 'p1', item) && progress(g.s.handed, g.s.t) > 1, 'noch in der Hand');
    run(g, 2 * DT); assert.ok(g.s.handed === null && g.s.table.includes(item));
  }
  assert.equal(seen.size, 8, 'jeder Satz kommt dran');
});
test('Tisch: nehmen, ins Regal legen, und nichts gibt es doppelt', () => {
  const [g, item] = told(), i = PROPS.findIndex((p) => p.id === item), { name } = PROPS[i]; run(g, 9000);
  assert.deepEqual(offer(g, 'p1', item), { id: 'prop' + i, item, label: `${name} vom Tisch nehmen`, at: 'table' });
  g.act('p1', 'prop' + i); g.act('p2', 'prop' + i);
  assert.ok(g.s.players[1].item === item && !g.s.players[2].item && !g.s.table.length);
  g.act('p1', 'stow'); assert.equal(offer(g, 'p2', item).at, undefined, 'wieder im Regal');
});
test('Tisch: für die nächste Pointe darf sie von dort kommen', () => {
  const [g, item] = told(), i = PROPS.findIndex((p) => p.id === item); run(g, 9000);
  g.spawn('prop'); Object.assign(g.s.mishaps.find((x) => x.type === 'prop'), { phase: 'on', want: item });
  assert.match(card(g.s, 'p1', 'studio').text, new RegExp(`^Auf dem Tisch des Moderators liegt noch: ${PROPS[i].name}\\.$`));
  assert.equal(card(g.s, 'p1', 'booth'), null);
  g.act('p1', 'prop' + i); g.act('p1', 'host'); assert.ok(g.s.handed.item === item && !g.s.table.length && card(g.s, 'p1', 'studio') === null);
});
test('Nicht am Tisch: er trägt sie weiter, und jeder darf sie ihm abnehmen', () => {
  const [g, item] = told(), i = PROPS.findIndex((p) => p.id === item), hold = () => Object.assign(g.s.host, L.HOST_PATHS.stand.at(-1), { at: 'stand', way: 3.3 });
  hold(); while (!carried(g.s)) { hold(); g.tick(DT); } hold(); g.tick(DT); hold();
  assert.ok(carried(g.s) === item && offer(g, 'p1', item).at === 'host'); g.spawn('prop'); assert.ok(!g.s.mishaps.some((m) => m.type === 'prop'), 'keine zweite Pointe, solange er noch eine hält');
  g.act('p1', 'prop' + i); assert.ok(g.s.handed === null && g.s.players[1].item === item);
});
test('Geht er vom Tisch weg, legt er sie vorher ab', () => {
  const [g, item] = told(); Object.assign(g.s.host, { moving: true, x: L.HOST.x + 0.3 }); g.tick(DT); assert.ok(g.s.handed === null && g.s.table.includes(item));
});
test('Rettung in der Werbepause: Frau Krawuttke legt sie auf den Tisch, denn die Pointe ist schon vorbei', () => {
  const g = quiet(); g.spawn('prop'); const m = g.s.mishaps.find((x) => x.type === 'prop');
  rescueMishap({ s: g.s, score() {}, fail() {}, say() {}, tune: { bad: 1 } }, m);
  assert.ok(g.s.handed === null && g.s.table.includes(m.want));
});
const cost = (g, ms) => { let n = 0; const seen = new Set(g.s.news.map((x) => x.id)); for (let t = 0; t < ms; t += DT) { g.s.rating = 50; g.tick(DT); for (const x of g.s.news) if (!seen.has(x.id)) { seen.add(x.id); if (x.type === 'clutter') n++; } } return n; };
test('Liegen lassen: nach 30 s kostet es Quote, danach alle 30 s wieder, und die Karte sagt es', () => {
  const g = quiet(); g.s.table = ['duck'];
  assert.equal(cost(g, TIDY - 100), 0);
  assert.equal(card(g.view(), 'p0', 'studio'), null);
  assert.equal(cost(g, 200), 1);
  assert.match(card(g.view(), 'p0', 'studio').text, /Gummiente/);
  assert.equal(cost(g, TIDY), 1);
});
test('Liegen lassen: der Abzug trifft die Quote', () => {
  const a = quiet(), b = quiet(); b.s.table = ['duck'];
  for (let t = 0; t <= TIDY; t += DT) { a.tick(DT); b.tick(DT); }
  assert.ok(a.s.rating - b.s.rating > 2, `${a.s.rating} ${b.s.rating}`);
});
test('Liegen lassen: wer abräumt, setzt die Uhr zurück, und in der Werbepause steht sie', () => {
  const g = quiet(); g.s.table = ['duck']; cost(g, TIDY - 1000);
  g.act('p0', 'prop' + PROPS.findIndex((p) => p.id === 'duck')); assert.deepEqual(g.s.table, []);
  g.act('p0', 'stow'); g.s.table = ['duck']; assert.equal(cost(g, TIDY - 1000), 0);
  g.s.ad = { phase: 'on', left: 90_000, total: 90_000, ready: [] }; assert.equal(cost(g, 5000), 0);
});
