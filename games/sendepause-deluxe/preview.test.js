import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRundown } from './rundown.js';
import { preview } from './preview.js';

const rundown = buildRundown(['intro', 'cooking', 'clip', 'change', 'quiz', 'finale']);
const view = (n, left = 5000, more = {}) => ({ rundown, t: rundown[n].until - left, pre: null, players: [1, 2, 3, 4].map((i) => ({ id: 'p' + i })), ...more });

test('Vorschau: nennt alles bis zur nächsten richtigen Rubrik', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => preview(view(n)).text), [
    'Danach: Kochen', 'Danach: Einspieler, Umbau, dann Quiz', 'Danach: Umbau, dann Quiz', 'Danach: Quiz', 'Danach: Finale',
  ]);
  assert.equal(preview(view(5)), null, 'im Finale kommt nichts mehr');
});
test('Vorschau: kurz vor dem Wechsel hervorgehoben', () => {
  assert.equal(preview(view(1, 15_001)).soon, false);
  assert.equal(preview(view(1, 15_000)).soon, true);
});
test('Vorschau: im Vorlauf erst die nächste Probe, dann die Sendung', () => {
  const pre = (queue, more) => preview(view(0, 5000, { pre: { queue, rundown, ...more } }));
  assert.deepEqual(pre([{ id: 'basics' }, { id: 'cooking' }]), { text: 'Danach: Probe Grundlagen', soon: false });
  assert.equal(pre([{ id: 'cooking' }], { probe: { id: 'basics' } }).text, 'Danach: Probe Kochen');
  assert.equal(pre([]).text, 'Danach: Begrüßung, dann Kochen');
  assert.equal(pre(undefined).text, 'Danach: Begrüßung, dann Kochen');
});
test('Vorschau: eine Probe mit Gast entfällt unter drei Leuten', () => {
  const v = view(0, 5000, { pre: { queue: [{ id: 'guest', act: 'tower' }], rundown } });
  assert.equal(preview(v).text, 'Danach: Probe Turm bauen');
  assert.equal(preview({ ...v, players: v.players.slice(0, 2) }).text, 'Danach: Begrüßung, dann Kochen');
});
