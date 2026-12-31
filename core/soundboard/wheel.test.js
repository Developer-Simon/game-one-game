import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARD } from './board.js';
import { EMOTES } from '../gestures/emotes.js';
import { CATEGORIES, RADIUS, aim } from './wheel.js';

// Angles in degrees, clockwise from the top
const S = 360 / CATEGORIES.length; // degrees per category
const at = (degrees, r, open = -1) => aim(Math.sin(degrees * Math.PI / 180) * r, -Math.cos(degrees * Math.PI / 180) * r, open);

test('jeder Spruch und jedes Emote liegt in genau einer Kategorie, höchstens 12 je Fächer', () => {
  const all = CATEGORIES.flatMap((c) => c.items);
  assert.deepEqual([...all].sort(), [...BOARD.map((b) => b.id), ...EMOTES.map((_, i) => `emote:${i}`)].sort());
  assert.ok(CATEGORIES.every((c) => c.items.length <= 12));
});

test('in der Mitte ist nichts ausgewählt', () => assert.deepEqual(at(90, RADIUS.dead - 1, 2), { category: -1, item: -1 }));

test('im Ring wählt die Richtung die Kategorie, oben ist die erste', () => {
  assert.equal(at(0, RADIUS.ring - 10).category, 0);
  assert.equal(at(-0.4 * S, RADIUS.ring - 10).category, 0);
  assert.equal(at(S, RADIUS.ring - 10).category, 1);
  assert.equal(at(-S, RADIUS.ring - 10).category, CATEGORIES.length - 1);
  assert.equal(at(S, RADIUS.ring - 10).item, -1);
});

test('dahinter fächert die offene Kategorie über 180 Grad auf', () => {
  const n = CATEGORIES[1].items.length, out = RADIUS.ring + 50; // category 1 points at S degrees
  assert.deepEqual(at(S - 89, out, 1), { category: 1, item: 0 });
  assert.deepEqual(at(S + 89, out, 1), { category: 1, item: n - 1 });
  assert.deepEqual(at(S + 100, out, 1), { category: 1, item: -1 });
});

test('wer in einem Zug nach außen zieht, landet in der Kategorie dieser Richtung', () => assert.equal(at(2 * S, RADIUS.out).category, 2));
