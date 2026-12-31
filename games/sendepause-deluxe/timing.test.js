import test from 'node:test';
import assert from 'node:assert/strict';
import { crew } from './testcrew.js';
import { segmentAt } from './rundown.js';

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
