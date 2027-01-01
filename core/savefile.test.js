import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, MAX_FILE, pack, unpack } from './savefile.js';
import { serialize } from './character.js';
import { lookFor } from './look.js';

const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const full = { name: 'Simon', character: serialize(lookFor('Simon', '#ff5a7a')), 'sendepause-deluxe-progress': '{"opaque":1}' };

test('pack and apply give the same state, other keys stay out', () => {
  const target = memory({ volume: '40' });
  assert.ok(apply(unpack(pack(memory({ ...full, volume: '80' }))).data, target));
  for (const [key, value] of Object.entries(full)) assert.equal(target.getItem(key), value);
  assert.equal(target.getItem('volume'), '40');
});

test('the file holds real JSON, not strings inside strings', () => {
  const text = pack(memory(full));
  const { data } = JSON.parse(text);
  assert.equal(data.character.type, 'game-one-character');
  assert.equal(data['sendepause-deluxe-progress'].opaque, 1);
  assert.ok(!text.includes('\\'));
});

test('older files with strings still load', () => {
  const text = JSON.stringify({ type: 'game-one-game-spielstand', version: 1, data: full });
  assert.deepEqual(unpack(text).data, full);
});

test('broken, foreign and empty files are refused', () => {
  assert.equal(unpack('').error, 'json');
  assert.equal(unpack(full.character).error, 'type');
  assert.equal(unpack(pack(memory())).error, 'type');
  assert.equal(unpack('x'.repeat(MAX_FILE + 1)).error, 'size');
});

test('a bad character or name is dropped', () => {
  const text = JSON.stringify({ type: 'game-one-game-spielstand', version: 1, data: { name: 'x'.repeat(50), character: 'nope', 'sendepause-deluxe-progress': 'p' } });
  assert.deepEqual(unpack(text).data, { 'sendepause-deluxe-progress': 'p' });
});

test('storage that throws', () => {
  const broken = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  assert.equal(JSON.parse(pack(broken)).type, 'game-one-game-spielstand');
  assert.equal(apply(full, broken), false);
});
