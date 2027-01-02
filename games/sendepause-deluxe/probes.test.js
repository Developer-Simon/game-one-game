import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from './rules.js';
import { caption, card as weatherCard, PLACES, REPEAT, task as weatherTask } from './weather.js';
import { crew, priceOf, propOf, rng, whisper } from './testcrew.js';
import * as L from './layout.js';

const probe = (g) => g.s.pre?.probe;
const start = (id, n = 4) => {
  const g = createGame(rng(2), { pre: true, events: false, rundown: ['intro', id, 'finale'] });
  for (let i = 0; i < n; i++) g.join('p' + i, 'P' + i, { level: 11, seen: ['basics', 'change'] });
  g.setComplexity(11); g.start();
  return g;
};
const until = (g, cond, ms = 180_000) => { for (let t = 0; t < ms && !cond(); t += 50) g.tick(50); assert.ok(cond()); };
const wait = (g, ms) => { for (let t = 0; t < ms; t += 50) g.tick(50); };
// Alle Sätze der nächsten ms als [Gruppe, Nummer]
const lines = (g, ms) => { const out = []; let id = g.s.line?.id; for (let t = 0; t < ms; t += 50) { g.tick(50); if (g.s.line && g.s.line.id !== id) { id = g.s.line.id; out.push([g.s.line.pool, g.s.line.i]); } } return out; };

test('Wetter: Kein Anzeigetext verrät den gesuchten Ort, außer beim Wetterfrosch', () => {
  const g = crew(4, 11, 'normal', false, ['weather', 'finale']); g.tick(50);
  const st = g.s.stage, place = PLACES[st.place];
  for (const item of [null, 'can', 'bucket']) for (const here of ['control', 'booth', 'studio', 'flur']) { g.s.players[0].item = item; assert.ok(!weatherCard(g.s, 'p0', here).text.includes(place), here); }
  assert.ok(!weatherTask(g.s).name.includes(place));
  const wrong = ['sun', 'wind', 'thunder'].find((e) => !st.needs.includes(e)); g.act('p0', wrong);
  assert.ok(st.phase === 'ask' && g.s.news.length && g.s.news.every((n) => !n.text.includes(place)));
  Object.assign(st, { marked: true, who: 'p1' });
  assert.ok(weatherCard(g.s, 'p1', 'studio').text.includes(place) && !weatherCard(g.s, 'p0', 'studio').text.includes(place));
});
test('Wetter: Der Moderator wiederholt den Ort alle zwölf Sekunden, der Wetterfrosch nicht', () => {
  const g = crew(4, 11, 'normal', false, ['weather', 'finale']); g.tick(50); const st = g.s.stage;
  assert.deepEqual([g.s.line.pool, g.s.line.i], ['hostWeather', st.place]);
  assert.deepEqual(lines(g, REPEAT * 2 + 100).filter(([pool]) => pool === 'hostWeather'), [['hostWeather', st.place], ['hostWeather', st.place]]);
  Object.assign(st, { marked: true, who: 'p1' });
  assert.ok(!lines(g, REPEAT + 100).some(([pool]) => pool === 'hostWeather'));
});
test('Wetter: Ohne Aufnahme steht der Ort in der Sprechblase', () => {
  const st = { kind: 'weather', phase: 'ask', place: 2, marked: false };
  assert.equal(caption(st, false), 'Und jetzt: Buxtehude!'); assert.equal(caption(st, true), '');
  for (const other of [null, undefined, { ...st, phase: 'pause' }, { ...st, marked: true }, { kind: 'quiz' }]) assert.equal(caption(other, false), '');
});
test('Wetterprobe: Er nennt den Ort, sobald er fertig erklärt hat', () => {
  const g = start('weather'); until(g, () => probe(g));
  assert.equal(g.s.line.pool, 'hostProbe');
  assert.deepEqual(lines(g, 7900), []);
  assert.deepEqual(lines(g, 300), [['hostWeather', g.s.stage.place]]);
});

const sit = (g) => g.s.stage.who.forEach((id, k) => { if (g.s.players.some((p) => p.id === id)) { g.move(id, { ...L.DESKS[k], yaw: Math.PI }); g.act(id, 'desk'); } });
const wrongAll = (g) => { const st = g.s.stage; st.who.forEach((id) => g.act(id, 'answer' + (st.right + 1) % 3)); };
test('Quizprobe: Ans Pult darf man sofort, die erste Frage kommt nach der Erklärung', () => {
  const g = start('quiz'); until(g, () => probe(g)); sit(g); wait(g, 7800);
  assert.equal(g.s.stage.phase, 'call');
  until(g, () => g.s.stage.phase === 'ask', 400); assert.equal(g.s.line.pool, 'hostContest');
});
for (let n = 2; n <= 8; n++) test(`Quizprobe zu ${n}: nach vielen falschen Runden geht es weiter, die erste richtige Antwort beendet sie`, () => {
  const g = start('quiz', n); until(g, () => probe(g)); const st = g.s.stage; sit(g);
  const hints = [];
  for (let round = 1; round <= 15; round++) {
    until(g, () => st.phase === 'ask'); assert.equal(st.n, round);
    wrongAll(g); until(g, () => st.phase === 'pause'); g.tick(50);
    if (g.s.line.pool === 'hostProbeHint') hints.push(g.s.line.i);
    assert.ok(probe(g).step === 'try' && g.s.stage === st);
  }
  assert.deepEqual(hints.slice(0, 3), [19, 20, 20]);
  until(g, () => st.phase === 'ask');
  if (n > 2) whisper(g, g.s.players.find((p) => !st.who.includes(p.id)), true); else g.act(g.s.players.find((p) => st.who.includes(p.id)).id, 'answer' + st.right);
  g.tick(50); assert.equal(probe(g).step, 'dark');
  until(g, () => !g.s.pre);
});
test('Quizprobe: Kandidaten können das Pult verlassen und wiederkommen, in der Sendung nicht', () => {
  const g = start('quiz'); until(g, () => probe(g)); const st = g.s.stage, [a] = st.who, p = g.s.players.find((q) => q.id === a); sit(g);
  until(g, () => st.phase === 'ask'); g.act(a, 'undesk'); g.move(a, { x: 5, z: 2, yaw: 0 }); assert.equal(p.x, 5);
  g.act(a, 'answer' + st.right); assert.equal(st.phase, 'ask');
  g.move(a, { ...L.DESKS[0], yaw: 0 }); g.act(a, 'desk'); g.act(a, 'answer' + st.right); g.tick(50); assert.equal(probe(g).step, 'dark');
  const h = crew(5, 7, 'normal', false, ['quiz', 'finale']); h.tick(50); sit(h); h.tick(50); const [b] = h.s.stage.who;
  h.act(b, 'undesk'); h.move(b, { x: 5, z: 2, yaw: 0 }); assert.notEqual(h.s.players.find((q) => q.id === b).x, 5);
});
test('Quizprobe: Daumen hoch ist nie ein Zeichen, denn er überspringt die Probe', () => {
  const g = start('quiz'); until(g, () => probe(g)); sit(g);
  for (let i = 0; i < 15; i++) { until(g, () => g.s.stage.phase === 'ask'); assert.ok(!g.s.stage.signs.includes(1)); wrongAll(g); until(g, () => g.s.stage.phase === 'pause'); }
});
test('Quizprobe: Gehen beide Kandidaten, kommen neue ans Pult', () => {
  const g = start('quiz', 5); until(g, () => probe(g)?.step === 'try'); const old = g.s.stage; old.who.forEach((id) => g.leave(id));
  until(g, () => g.s.stage && g.s.stage !== old && probe(g).step === 'try'); sit(g); until(g, () => g.s.stage.phase === 'ask');
});
test('Was die Crew schon während der Erklärung schafft, zählt', () => {
  const g = start('shopping'); until(g, () => probe(g)); const st = g.s.stage;
  g.act('p0', propOf(st.want)); g.act('p0', 'host'); g.act('p0', priceOf(g));
  wait(g, 7000); assert.equal(probe(g).step, 'intro');
  until(g, () => probe(g).step === 'dark', 1500);
});
