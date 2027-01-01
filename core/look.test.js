import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookFor, dress, cleanLook, FEATURES, HAIRS, SKINS } from './look.js';

test('the catalogue does not change rolled players', () => {
  const base = { pants: '#23283a', cloth: 'weave', jacket: false, tie: undefined, bald: false };
  const seen = (name, color) => dress(lookFor(name, color), color);
  assert.deepEqual(seen('Jule', '#36c5f0'), { ...base, shirt: '#36c5f0', skin: '#e3a47c', style: 'curly', hair: '#6b3f22', eyes: '#4a7bb0', glasses: false });
  assert.deepEqual(seen('Simon', '#ff5a7a'), { ...base, shirt: '#ff5a7a', skin: '#f0bd99', style: 'long', hair: '#d8b25e', eyes: '#4a7bb0', glasses: false }); // was hit by the old shift bug
  assert.deepEqual(seen('Praktikant', '#ffd23f'), { ...base, shirt: '#ffd23f', skin: '#f0bd99', style: 'short', hair: '#6b3f22', eyes: '#4a7bb0', glasses: false });
});

test('the light skin tone is shown first, and every rolled tone keeps its color', () => {
  assert.equal(FEATURES.find((f) => f.id === 'skin').options[0].id, 'light');
  for (let i = 0; i < 60; i++) {
    const look = lookFor('n' + i, '#36c5f0');
    assert.ok(SKINS.includes(dress(look, '#36c5f0').skin));
  }
  assert.equal(dress(lookFor('Jule', '#36c5f0'), '#36c5f0').skin, '#e3a47c');
});

test('every feature has a fallback among unique options', () => {
  for (const f of FEATURES) {
    const ids = f.options.map((o) => o.id);
    assert.equal(new Set(ids).size, ids.length, f.id);
    assert.ok(ids.includes(f.fallback), f.id);
    assert.ok(f.options.every((o) => o.name), f.id);
  }
});

test('cleanLook keeps what it knows and replaces the rest', () => {
  const good = { ...lookFor('Jule', '#36c5f0'), style: 'mohawk', top: 'jacket', tie: 'red' };
  assert.deepEqual(cleanLook(good), good);
  assert.notEqual(cleanLook(good), good);
  const odd = cleanLook({ style: 'beehive', eyes: ['blue'], extra: 1 });
  assert.deepEqual(Object.keys(odd).sort(), FEATURES.map((f) => f.id).sort());
  assert.equal(odd.style, 'short');
  assert.equal(odd.eyes, 'blue'); // the fallback, not the array
  assert.equal(cleanLook({ style: 'constructor' }).style, 'short');
  assert.equal(cleanLook(JSON.parse('{"__proto__":{"style":"mohawk"}}')).style, 'short');
  for (const bad of [null, undefined, 'x', 3, []]) assert.equal(cleanLook(bad), null);
});

test('a bald head keeps its hair color', () => {
  assert.equal(cleanLook({ style: 'bald', hair: 'pink' }).hair, 'pink');
});

test('a tie needs a jacket', () => {
  assert.equal(cleanLook({ top: 'plain', tie: 'red' }).tie, 'none');
  assert.equal(dress(cleanLook({ top: 'jacket', tie: 'red' }), '#36c5f0').tie, '#c21f3a');
});

test('crew takes the player color, other shirts do not', () => {
  assert.equal(dress(cleanLook({ shirt: 'crew' }), '#5dd879').shirt, '#5dd879');
  assert.equal(dress(cleanLook({ shirt: 'petrol' }), '#5dd879').shirt, '#1f6f78');
});

test('every name gets hair, and all styles are equally common', () => {
  const count = Object.fromEntries(HAIRS.map((h) => [h, 0]));
  for (let i = 0; i < 4000; i++) {
    const look = dress(lookFor('n' + i * 7919, '#ff5a7a'), '#ff5a7a');
    assert.ok(HAIRS.includes(look.style));
    assert.match(look.hair, /^#[0-9a-f]{6}$/);
    count[look.style]++;
  }
  for (const n of Object.values(count)) assert.ok(n > 700 && n < 900, JSON.stringify(count));
  assert.equal(dress(lookFor('Simon', '#ff5a7a'), '#ff5a7a').style, 'long');
  assert.equal(dress(lookFor('Jule', '#36c5f0'), '#36c5f0').style, 'curly'); // was never affected
});
