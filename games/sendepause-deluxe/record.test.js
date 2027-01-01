import test from 'node:test';
import assert from 'node:assert/strict';
import { crew, priceOf } from './testcrew.js';
import { PROPS } from './mishaps.js';
import { EMOTES } from '../../core/gestures/emotes.js';

const THUMBS = EMOTES.findIndex((e) => e.id === 'thumbs');
const go = (g, ms) => { for (let i = 0; i < ms / 50; i++) { g.tick(50); g.s.rating = 50; } };
const shop = () => { const g = crew(3, 7, 'normal', false, ['shopping', 'finale']); g.tick(50); return g; };
const sell = (g) => { g.act('p0', 'prop' + PROPS.findIndex((p) => p.id === g.s.stage.want)); g.act('p0', 'host'); g.act('p1', priceOf(g)); };

test('Protokoll: gelöst, mit Fehlversuch, Überziehung und Namen', () => {
  const g = shop(); const limit = g.s.stage.total;
  go(g, limit + 3000);
  g.act('p1', 'prop' + PROPS.findIndex((p) => p.id !== g.s.stage.want)); g.act('p1', 'host');
  sell(g); go(g, 100);
  const [t] = g.record().tasks;
  assert.deepEqual([t.area, t.segment, t.outcome, t.slips], ['stage', 'shopping', 'solved', 1]);
  assert.ok(t.late > 2500 && t.late < 3500); assert.deepEqual(t.by.sort(), ['p0', 'p1']);
});

test('Protokoll: Ersatz nach der Werbepause ist nicht selbst gelöst', () => {
  const g = shop(); go(g, g.s.stage.total + 2000);
  g.act('p0', 'adbreak'); go(g, 6000);
  g.s.players.forEach((p) => g.act(p.id, 'emote', THUMBS)); go(g, 6000);
  assert.equal(g.record().tasks[0].outcome, 'sub');
  assert.equal(g.record().breaks.length, 1);
});

test('Protokoll: offene und verpatzte Pannen', () => {
  const g = shop(); g.spawn('camera'); g.spawn('parcel'); go(g, 60_000);
  assert.deepEqual(g.record().mishaps.map((m) => [m.type, m.outcome]).sort(), [['camera', 'open'], ['parcel', 'bad']]);
});

test('Protokoll: der gerufene Koch geht während des Rufs, sein Name bleibt', () => {
  const g = crew(5, 7, 'normal', false, ['cooking', 'finale'], null, false, null, true);
  go(g, 50);
  const st = g.s.stage, cook = g.s.players.find((p) => p.id === st.who);
  assert.equal(st.phase, 'call');
  g.leave(cook.id); go(g, 50);
  const t = g.record().tasks.find((x) => x.name === 'der Koch');
  assert.equal(t.outcome, 'gone');
  assert.equal(g.record().people[cook.id].name, cook.name);
});

test('Protokoll: eine neue Sendung beginnt mit leerem Protokoll', () => {
  const g = crew(3, 7, 'normal', false, ['shopping', 'finale']);
  g.spawn('camera'); go(g, 4000);
  assert.ok(g.record().tasks.length > 0 && g.record().mishaps.length > 0 && g.record().samples.length > 0);
  g.s.phase = 'over'; g.start();
  const r = g.record();
  assert.deepEqual([r.tasks, r.mishaps, r.samples], [[], [], []]);
});

test('Protokoll: Luft und Quote', () => {
  const g = crew(3, 7, 'normal', false);
  for (let i = 0; i < 400; i++) { g.s.level = 1; g.tick(50); g.s.rating = 50; }
  const air = g.record().air;
  assert.ok(Math.abs((air.total - air.clean) - 20_000) <= 100, 'Ton stört 20 s lang');
  go(g, 40_000);
  assert.equal(g.record().samples.length, 30);
});

test('Protokoll: die Ansicht enthält kein Protokoll', () => {
  const v = crew(3).view();
  for (const k of ['record', 'tasks', 'samples']) assert.ok(!(k in v), k);
});
