import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame } from './rules.js';
import { HINT_AFTER } from './rehearsal.js';
import { propOf, rng } from './testcrew.js';

const speech = JSON.parse(readFileSync(new URL('./speech/lines.json', import.meta.url)));
const start = (id, seen = ['basics']) => {
  const g = createGame(rng(2), { pre: true, events: false, rundown: ['intro', ...(id ? [id] : []), 'finale'] });
  for (let i = 0; i < 4; i++) g.join('p' + i, 'P' + i, { level: 10, seen });
  g.setComplexity(10); g.start();
  return g;
};
const probe = (g) => g.s.pre?.probe;
const until = (g, cond) => { for (let t = 0; t < 120_000 && !cond(); t += 100) g.tick(100); assert.ok(cond()); };
// alle Rufe, die in den nächsten ms fallen
const calls = (g, ms) => {
  const out = [];
  let seen = g.s.line?.id;
  for (let t = 0; t < ms; t += 100) {
    g.tick(100);
    if (g.s.line && g.s.line.id !== seen) { seen = g.s.line.id; if (g.s.line.pool === 'hostProbeHint') out.push(g.s.line.i); }
  }
  return out;
};

test('Hinweisrufe: zweiundzwanzig Stück', () => assert.equal(speech.hostProbeHint.length, 22));

test('Grundlagen: nach 20 s ruft er nach der Kamera, dann wieder, und nach dem Schnitt nach dem Pegel', () => {
  const g = start(null, []);
  until(g, () => probe(g)?.step === 'try');
  assert.deepEqual(calls(g, HINT_AFTER - 1000), []);
  assert.deepEqual(calls(g, 2000), [0]);
  assert.deepEqual(calls(g, HINT_AFTER), [0]);
  g.act(g.s.players[0].id, 'cut1');
  assert.deepEqual(calls(g, HINT_AFTER - 1000), []);
  assert.deepEqual(calls(g, 2000), [1]);
});

test('Einkauf: erst das Produkt, dann der Preis', () => {
  const g = start('shopping');
  until(g, () => probe(g)?.step === 'try');
  until(g, () => g.s.stage.phase === 'offer');
  assert.deepEqual(calls(g, HINT_AFTER + 1000), [5]);
  const p = g.s.players.find((q) => q.id !== g.s.stage.who);
  g.act(p.id, propOf(g.s.stage.want)); g.act(p.id, 'host');
  assert.deepEqual(calls(g, HINT_AFTER + 1000), [6]);
});

test('Kochen: Wer gerufen ist und nicht kommt', () => {
  const g = start('cooking');
  until(g, () => probe(g)?.step === 'try');
  assert.equal(g.s.stage.phase, 'call');
  assert.deepEqual(calls(g, HINT_AFTER + 1000), [3]);
});

test('Quiz: leere Pulte', () => {
  const g = start('quiz');
  until(g, () => probe(g)?.step === 'try');
  assert.deepEqual(calls(g, HINT_AFTER + 1000), [8]);
});
