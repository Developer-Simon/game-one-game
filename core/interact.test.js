import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickTarget, pickMate, createUse } from './interact.js';

const eye = { x: 0, y: 1.6, z: 0 };
const forward = { x: 0, y: 0, z: -1 };
const here = 'a';
const roomOf = (x) => (x > 50 ? 'b' : 'a');
const at = (id, angle, dist = 2, more = {}) => ({
  id,
  label: id,
  pos: { x: Math.sin(angle) * dist, y: 1.6, z: -Math.cos(angle) * dist },
  range: 3,
  ...more,
});
const view = { eye, forward, here, roomOf };

test('the target closest to the view axis wins', () => {
  assert.equal(pickTarget([at('far', 0.3), at('near', 0.1)], view).id, 'near');
  assert.equal(pickTarget([at('near', 0.1), at('far', 0.3)], view).id, 'near');
});

test('angle limits 0.2 / 0.42 / 0.6 rad for tight / default / wide', () => {
  const cases = [
    [{ tight: true }, 0.19, 0.21],
    [{}, 0.41, 0.43],
    [{ wide: true }, 0.59, 0.61],
  ];
  for (const [more, inside, outside] of cases) {
    const target = at('t', inside, 2, more);
    assert.equal(pickTarget([target], view), target);
    assert.equal(pickTarget([at('t', outside, 2, more)], view), null);
  }
});

test('targets in another room or out of range are ignored', () => {
  assert.equal(pickTarget([at('t', 0, 3.5)], view), null);
  const far = { id: 'b', label: 'b', pos: { x: 60, y: 1.6, z: 0 }, range: 100 };
  assert.equal(pickTarget([far], { eye, forward: { x: 1, y: 0, z: 0 }, here, roomOf }), null);
});

test('holding an item next to an empty-handed mate offers give, otherwise five', () => {
  const players = [
    { id: 'me', name: 'Me', x: 0, z: 0 },
    { id: 'p', name: 'Pia', x: 0, z: -1.5 },
  ];
  const me = { id: 'me', x: 0, z: 0, item: 'ball' };
  const ctx = { me, eye, forward, here, roomOf, time: 10000 };

  assert.deepEqual(pickMate(players, ctx), {
    id: 'mate', mate: 'p', act: 'give', label: 'An Pia weitergeben',
  });

  const empty = { ...me, item: undefined };
  assert.deepEqual(pickMate(players, { ...ctx, me: empty }), {
    id: 'mate', mate: 'p', act: 'five', label: 'High five mit Pia',
  });

  const offering = [players[0], { ...players[1], five: { to: 'me', t: 9000 } }];
  assert.equal(pickMate(offering, { ...ctx, me: empty }).label, 'Bei Pia einschlagen');

  const farPlayers = [players[0], { ...players[1], z: -2.5 }];
  assert.equal(pickMate(farPlayers, ctx), null);
});

test('a held press completes after its time and is dropped when the view moves away', () => {
  const calls = { start: [], done: [], end: 0 };
  const use = createUse({
    onStart: (t) => calls.start.push(t),
    onDone: (t) => calls.done.push(t),
    onEnd: () => { calls.end++; },
  });

  const x = { id: 'x', hold: 1 };
  use.press(x, 1000);
  assert.deepEqual(calls.start, [x]);
  assert.equal(calls.done.length, 0);
  assert.equal(use.tick({ id: 'x' }, 1500), 0.5);
  assert.equal(use.tick({ id: 'x' }, 2000), 1);
  assert.deepEqual(calls.done, [x]);
  assert.equal(calls.end, 1);

  const y = { id: 'y', hold: 1 };
  use.press(y, 1000);
  assert.equal(use.tick({ id: 'y' }, 1100), 0.1);
  assert.equal(use.tick({ id: 'z' }, 1100), 0);
  assert.equal(calls.done.length, 1);
  assert.equal(calls.end, 2);

  const quick = { id: 'q' };
  use.press(quick, 3000);
  assert.deepEqual(calls.start.at(-1), quick);
  assert.deepEqual(calls.done.at(-1), quick);
});

test('a hold target with tap: releasing early calls onDone once with the tap id and no hold', () => {
  const calls = { done: [], end: 0 };
  const use = createUse({
    onStart: () => {},
    onDone: (t) => calls.done.push(t),
    onEnd: () => { calls.end++; },
  });

  const mid = { id: 'adbreak', label: 'Film ab · halten: Werbepause', hold: 0.8, tap: 'film' };
  use.press(mid, 1000);
  assert.equal(use.tick({ id: 'adbreak' }, 1300), 0.375);
  use.release();
  assert.deepEqual(calls.done, [{ id: 'film', label: 'Film ab · halten: Werbepause' }]);
  assert.equal(calls.end, 1);
  use.release();
  assert.equal(calls.done.length, 1);
});

test('a hold target with tap: a full hold calls onDone once with the hold id, no extra call on release', () => {
  const calls = { done: [] };
  const use = createUse({ onDone: (t) => calls.done.push(t) });

  const mid = { id: 'adbreak', hold: 0.8, tap: 'film' };
  use.press(mid, 1000);
  assert.equal(use.tick({ id: 'adbreak' }, 2000), 1);
  assert.deepEqual(calls.done, [mid]);
  use.release();
  assert.equal(calls.done.length, 1);
});

test('a hold target without tap: early release calls nothing', () => {
  const calls = { done: [] };
  const use = createUse({ onDone: (t) => calls.done.push(t) });

  use.press({ id: 'adbreak', hold: 0.8 }, 1000);
  use.release();
  assert.equal(calls.done.length, 0);
});

test('a hold with tap that is cancelled by looking away is not a tap', () => {
  const calls = { done: [], end: 0 };
  const use = createUse({
    onDone: (t) => calls.done.push(t),
    onEnd: () => { calls.end++; },
  });

  use.press({ id: 'adbreak', hold: 0.8, tap: 'film' }, 1000);
  assert.equal(use.tick({ id: 'price1' }, 1100), 0);
  assert.equal(calls.done.length, 0);
  assert.equal(calls.end, 1);
  use.release();
  assert.equal(calls.done.length, 0);
});
