import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLooks } from './looks.js';
import { dress, lookFor } from './look.js';

const jule = { id: 'g1', name: 'Jule', color: '#36c5f0' };

test('own look if known, otherwise rolled', () => {
  const looks = createLooks(), rolled = dress(lookFor('Jule', '#36c5f0'), '#36c5f0');
  assert.deepEqual(looks.of(jule), rolled);
  looks.set('g1', { style: 'mohawk' });
  assert.equal(looks.of(jule).style, 'mohawk');
  looks.keep(['host']);
  assert.deepEqual(looks.of(jule), rolled);
});

test('rubbish is ignored', () => {
  const looks = createLooks();
  assert.equal(looks.set('g1', 'x'), null);
  for (const bad of [null, 'x', [], { g1: null }]) assert.doesNotThrow(() => looks.merge(bad));
  assert.deepEqual(looks.all(), {});
});
