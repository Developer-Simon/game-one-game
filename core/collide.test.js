import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collide, distance } from './collide.js';

test('a circle is pushed out of a box', () => {
  const p = { x: 0.9, z: 0 };
  collide(p, 0.3, [[1, -1, 2, 1]]);
  assert.ok(Math.abs(p.x - 0.7) < 1e-9);
  assert.equal(p.z, 0);
});

test('a box in ignore is skipped', () => {
  const box = [1, -1, 2, 1];
  const p = { x: 0.9, z: 0 };
  collide(p, 0.3, [box], [box]);
  assert.equal(p.x, 0.9);
});

test('distance is the flat distance between two points', () => {
  assert.equal(distance({ x: 0, z: 0 }, { x: 3, z: 4 }), 5);
});
