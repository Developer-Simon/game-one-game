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

test('every name gets hair, and all styles are equally common', () => {
  const count = Object.fromEntries(HAIRS.map((h) => [h, 0]));
  for (let i = 0; i < 4000; i++) {
    const look = lookFor('n' + i * 7919, '#ff5a7a');
    assert.ok(HAIRS.includes(look.style));
    assert.match(look.hair, /^#[0-9a-f]{6}$/);
    count[look.style]++;
  }
  for (const n of Object.values(count)) assert.ok(n > 700 && n < 900, JSON.stringify(count));
  assert.equal(lookFor('Simon', '#ff5a7a').style, 'long');
  assert.equal(lookFor('Jule', '#36c5f0').style, 'curly'); // was never affected
});
