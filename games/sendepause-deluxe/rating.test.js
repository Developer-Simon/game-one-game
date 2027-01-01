import test from 'node:test';
import assert from 'node:assert/strict';
import { crew, priceOf } from './testcrew.js';
import { PROPS } from './mishaps.js';
import { pull, worth } from './rating.js';

test('Quote: Erfolge zählen weniger, je höher sie steht', () => {
  assert.equal(worth(10), 1); assert.equal(worth(50), 1); assert.equal(worth(75), 0.5);
  assert.ok(Math.abs(worth(90) - 0.2) < 1e-9); assert.ok(Math.abs(worth(62.5) - 0.75) < 1e-9);
  assert.equal(worth(100), 0);
});
test('Quote: Ruhe zieht zur Mitte, von unten nur ohne Störung', () => {
  assert.ok(Math.abs(pull(90, 1, false) + 0.16) < 1e-9);
  assert.ok(Math.abs(pull(20, 1, true) - 0.12) < 1e-9);
  assert.equal(pull(20, 1, false), 0); assert.equal(pull(50, 1, true), 0);
});
test('Quote: im Spiel zählt ein Erfolg bei 75 halb, ein Fehler voll', () => {
  const g = crew(3, 7, 'normal', false, ['shopping', 'finale']);
  g.tick(50); g.s.rating = 75;
  g.act('p0', 'prop' + PROPS.findIndex((p) => p.id === g.s.stage.want)); g.act('p0', 'host'); g.act('p1', priceOf(g));
  assert.ok(Math.abs(g.s.rating - 78.5) < 1e-9);
  g.tick(2500); g.s.rating = 75; g.act('p1', 'prop' + PROPS.findIndex((p) => p.id !== g.s.stage.want)); g.act('p1', 'host');
  assert.equal(g.s.rating, 72);
});
