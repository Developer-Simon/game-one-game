import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanLook } from './look.js';
import { MAX_FILE, serialize, parseCharacter, loadCharacter, saveCharacter, clearCharacter, fileName, backTarget } from './character.js';

const look = cleanLook({ style: 'mohawk', eyes: 'violet', top: 'jacket', tie: 'red' });
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('full'); }, removeItem() { throw new Error('blocked'); } };

test('a character survives file and storage', () => {
  assert.deepEqual(parseCharacter(serialize(look)), { look, replaced: false });
  const s = memory();
  assert.equal(loadCharacter(s), null);
  assert.equal(saveCharacter(look, s), true);
  assert.deepEqual(loadCharacter(s), look);
  clearCharacter(s);
  assert.equal(loadCharacter(s), null);
});

test('blocked or broken storage means no own character', () => {
  assert.equal(loadCharacter(blocked), null);
  assert.equal(saveCharacter(look, blocked), false);
  assert.equal(clearCharacter(blocked), false);
  const s = memory(); s.setItem('character', '{oops');
  assert.equal(loadCharacter(s), null);
});

test('bad files are refused with a reason', () => {
  assert.deepEqual(parseCharacter('x'.repeat(MAX_FILE + 1)), { error: 'size' });
  assert.deepEqual(parseCharacter('hello'), { error: 'json' });
  for (const v of [null, [], 3, {}, { type: 'other', version: 1, look }, { type: 'game-one-character', version: 1 }, { type: 'game-one-character', version: 'x', look }])
    assert.deepEqual(parseCharacter(JSON.stringify(v)), { error: 'type' });
});

test('a newer file is read as far as known', () => {
  const r = parseCharacter(JSON.stringify({ type: 'game-one-character', version: 2, look: { ...look, style: 'beehive', hat: 'cap' } }));
  assert.equal(r.replaced, true);
  assert.equal(r.look.style, 'short');
  assert.equal(r.look.eyes, 'violet');
});

test('file names are safe', () => {
  assert.equal(fileName('Jule'), 'figur-jule.json');
  assert.equal(fileName('Käpt’n  Ä/..'), 'figur-käpt-n-ä.json');
  for (const empty of ['', '   ', null, '🎲']) assert.equal(fileName(empty), 'figur.json');
});

test('back leads only to a game on this site', () => {
  const page = 'https://a.example/game-one-game/character/?back=x', home = 'https://a.example/game-one-game/';
  assert.equal(backTarget('/game-one-game/games/nightclub/?debug#abc', page), home + 'games/nightclub/?debug#abc');
  for (const bad of [null, '', 'https://evil.example/game-one-game/games/', '//evil.example/games/', 'javascript:alert(1)', '/game-one-game/games/../character/', '/other/games/x', 'http://[', '\\\\evil.example\\games\\'])
    assert.equal(backTarget(bad, page), home);
});
