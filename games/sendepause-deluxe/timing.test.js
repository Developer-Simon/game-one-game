import test from 'node:test';
import assert from 'node:assert/strict';
import { crew } from './testcrew.js';
import { segmentAt } from './rundown.js';
import { drain, overdue } from './overtime.js';

const go = (g, ms) => { for (let i = 0; i < ms / 50; i++) { g.tick(50); g.s.rating = 50; } };

test('Ablauf: eine Rubrik läuft weiter, solange ihr Auftritt nicht fertig ist', () => {
  const g = crew(3, 7, 'normal', false, ['shopping', 'finale']);
  g.tick(50);
  g.s.stage.left = g.s.stage.total = 500_000;
  go(g, 120_000);
  assert.equal(segmentAt(g.s.rundown, g.s.t).id, 'shopping');
  assert.equal(g.s.rundown[1].from, g.s.rundown[0].until);
});

test('Ablauf: ist der Auftritt fertig, geht es nach vier Sekunden weiter', () => {
  const g = crew(3, 7, 'normal', false, ['shopping', 'finale']);
  g.tick(50);
  Object.assign(g.s.stage, { phase: 'done', left: 0 });
  go(g, 3800); assert.equal(segmentAt(g.s.rundown, g.s.t).id, 'shopping');
  go(g, 400); assert.equal(segmentAt(g.s.rundown, g.s.t).id, 'finale');
});

test('Ablauf: der Moderator wartet, bis eine unverträgliche Panne gelöst ist', () => {
  const g = crew(3, 7, 'normal', false, ['intro', 'shopping', 'finale']);
  go(g, 25_000); g.spawn('prop');
  g.s.mishaps[0].left = 500_000;
  go(g, 30_000); assert.equal(segmentAt(g.s.rundown, g.s.t).id, 'intro');
  g.s.mishaps = []; go(g, 1200);
  assert.equal(segmentAt(g.s.rundown, g.s.t).id, 'shopping');
});

test('Überziehen: fünf Sekunden frei, dann steigt der Abzug bis 0,7', () => {
  assert.equal(drain(0), 0); assert.equal(drain(5000), 0);
  assert.ok(Math.abs(drain(20_000) - 0.4) < 1e-9);
  assert.equal(drain(35_000), 0.7); assert.equal(drain(500_000), 0.7);
});
test('Überziehen: Pannen ohne Unglück bleiben, bis sie gelöst sind', () => {
  for (const type of ['camera', 'blackout', 'prop', 'fan']) {
    const g = crew(3, 7, 'normal', false); g.spawn(type); const [m] = g.s.mishaps;
    go(g, 150_000);
    assert.ok(g.s.mishaps.includes(m) && m.left < 0, type);
    assert.equal(overdue(g.s)[0].key, m.id);
  }
});
test('Überziehen: Pannen mit Unglück enden weiter von selbst', () => {
  for (const type of ['goat', 'fire', 'parcel', 'sneeze', 'curse', 'boss']) {
    const g = crew(3, 7, 'normal', false); g.spawn(type); const [m] = g.s.mishaps;
    go(g, 90_000); assert.ok(!g.s.mishaps.includes(m), type);
  }
});
test('Überziehen: nur die längste zählt, und nichts wächst von allein nach', () => {
  const loss = (n) => { const g = crew(5, 7, 'normal', false); for (const t of ['camera', 'prop'].slice(0, n)) g.spawn(t); g.s.mishaps.forEach((m) => { m.left = -60_000; }); Object.assign(g.s, { mood: 1, level: 0, rating: 50 }); g.tick(50); return 50 - g.s.rating; };
  assert.ok(loss(1) > 0.03); assert.ok(Math.abs(loss(1) - loss(2)) < 1e-9);
});
test('Überziehen: Umbau und leerer Tisch warten auf die Crew', () => {
  const g = crew(3, 7, 'normal', false, ['intro', 'cooking', 'change', 'shopping', 'finale']);
  while (g.s.change?.phase !== 'on') { g.tick(50); g.s.rating = 50; }
  go(g, 200_000); assert.equal(g.s.change.phase, 'on'); assert.ok(g.s.change.left < 0);
});
