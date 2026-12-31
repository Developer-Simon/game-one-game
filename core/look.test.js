import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookFor } from './look.js';
import { SKINS, HAIRS } from './look.js';

test('lookFor is stable and clothes use the player color', () => {
  const a = lookFor('Jule', '#36c5f0');
  const b = lookFor('Jule', '#36c5f0');
  assert.deepEqual(a, b);
  assert.equal(a.shirt, '#36c5f0');
  assert.ok(SKINS.includes(a.skin));
  assert.ok(HAIRS.includes(a.style));
});
