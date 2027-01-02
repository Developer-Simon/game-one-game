import test from 'node:test';
import assert from 'node:assert/strict';
import { away, offers } from './carry.js';
import { rescueMishap } from './mishaps.js';
import { working } from './spot.js';
import { crew } from './testcrew.js';
import * as L from './layout.js';

const PROP_IDS = ['duck', 'fish', 'crown', 'pineapple'];
const THINGS = [...PROP_IDS.map((id, i) => ['prop' + i, id]), ['tool0', 'can'], ['tool1', 'bucket'], ['extinguisher', 'extinguisher']];
const quiet = (n = 3) => { const g = crew(n, 7, 'normal', false, ['intro', 'finale']); g.tick(50); return g; };
const count = (g, item) => g.s.players.filter((p) => p.item === item).length + away(g.s).filter((x) => x === item).length + g.s.table.filter((x) => x === item).length;
const until = (g, cond) => { for (let i = 0; i < 4000 && !cond(); i++) { g.tick(50); g.s.rating = 50; } assert.ok(cond()); };
const grabAll = (g) => PROP_IDS.forEach((_, i) => g.act('p' + i, 'prop' + i));
// Der Gast steht vor dem Sessel. before läuft noch in der Begrüßung
const called = (name, n, before) => {
  const g = crew(n, 7, 'normal', false, ['intro', 'guest', 'finale'], name); g.tick(50); before?.(g);
  until(g, () => g.s.stage?.phase === 'call');
  const who = g.s.stage.who; g.move(who, { ...L.GUEST_OUT, yaw: 0 });
  return { g, st: g.s.stage, who };
};

test('jedes Ding: nehmen, zurücklegen, und mit dem Träger verschwindet es nicht', () => {
  for (const [name, item] of THINGS) {
    const g = quiet(), [p, q] = g.s.players, rating = g.s.rating;
    g.act('p0', name); assert.equal(p.item, item);
    g.act('p0', name); assert.equal(p.item, item, 'doppelt gedrückt ist nicht zurückgelegt');
    g.act('p1', name); assert.equal(q.item, null, 'es gibt jedes nur einmal');
    g.act('p0', 'stow'); assert.equal(p.item, null);
    assert.equal(g.s.rating, rating);
    g.act('p1', name); g.leave('p1'); g.act('p0', name); assert.equal(p.item, item, 'der Träger ist gegangen');
  }
});
test('volle Hände nehmen nichts Zweites', () => {
  const g = quiet(), [p] = g.s.players;
  for (const name of ['prop0', 'prop1', 'tool0', 'extinguisher']) g.act('p0', name);
  assert.equal(p.item, 'duck');
});
test('Mikro und Kamera 4 lassen sich nicht weglegen', () => {
  const g = quiet(), [p] = g.s.players;
  for (const item of ['mic', 'cam']) { p.item = item; g.act('p0', 'stow'); assert.equal(p.item, item); }
});
test('Vorarbeiten: Die gesuchte Requisite zählt sofort', () => {
  const g = quiet(); g.act('p0', 'prop1'); g.act('p1', 'prop0');
  g.spawn('prop'); const m = g.s.mishaps[0]; m.want = 'fish'; until(g, () => m.phase === 'on');
  g.act('p0', 'host');
  assert.ok(!g.s.mishaps.includes(m) && g.s.handed.item === 'fish');
  assert.deepEqual(g.s.players.map((p) => p.item), [null, 'duck', null], 'die anderen behalten ihres');
  g.act('p2', 'prop1'); assert.equal(g.s.players[2].item, null, 'der Moderator hält es noch');
  assert.equal(count(g, 'fish'), 1);
});
test('Vorarbeiten: Teleshopping', () => {
  const g = crew(3, 7, 'normal', false, ['intro', 'shopping', 'finale']); g.tick(50); grabAll(g);
  until(g, () => g.s.stage?.phase === 'offer'); g.s.stage.want = 'fish';
  g.act('p1', 'host'); assert.ok(g.s.stage.delivered && g.s.stage.carrier === 'p1');
  assert.deepEqual(g.s.players.map((p) => p.item), ['duck', null, 'crown']);
  g.act('p1', 'prop1'); assert.equal(g.s.players[1].item, null, 'es steht auf dem Stand');
});
test('Vorarbeiten: Turm', () => {
  const { g, st, who } = called('tower', 4, grabAll); g.act(who, 'chair');
  const p = g.s.players.find((q) => q.item), first = p.item;
  st.order = [first, ...st.order.filter((x) => x !== first)];
  g.move(p.id, { ...L.GUEST_OUT, yaw: 0 }); g.act(p.id, 'stack');
  assert.ok(st.tower.length === 1 && !p.item); assert.equal(count(g, first), 1);
});
test('Jonglieren: Was schon in der Luft ist, trägt niemand mehr', () => {
  const { g, st, who } = called('juggle', 5);
  g.s.players.filter((q) => q.id !== who).forEach((p, i) => { p.item = PROP_IDS[i]; });
  g.act(who, 'chair');
  assert.equal(st.air.length, 1);
  for (const item of PROP_IDS) assert.equal(count(g, item), 1, item);
});
test('Wer Platz nimmt, legt ab, was er unterwegs genommen hat', () => {
  const { g, st, who } = called('tower', 4), p = g.s.players.find((q) => q.id === who);
  g.act(who, 'prop0'); assert.equal(p.item, 'duck');
  g.act(who, 'chair'); assert.ok(st.seated && p.item === null);
});
test('Die Rettung nimmt die gesuchte Requisite aus der Hand, nicht die anderen', () => {
  const g = quiet(); g.act('p0', 'prop0'); g.act('p1', 'prop1'); g.spawn('prop');
  const m = g.s.mishaps[0]; m.want = 'duck';
  rescueMishap({ s: g.s, score() {}, fail() {}, say() {}, tune: { bad: 1 } }, m);
  assert.deepEqual(g.s.players.map((p) => p.item), [null, 'fish', null]); assert.equal(count(g, 'duck'), 1);
});
test('Im Bild: Eimer und Feuerlöscher sind nur im Wetter und bei Feuer ein Grund', () => {
  const g = quiet(), [p] = g.s.players;
  for (const item of ['can', 'bucket', 'extinguisher']) { p.item = item; assert.ok(!working(g.s, p), item); }
  g.spawn('fire'); assert.ok(working(g.s, p)); g.s.mishaps = [];
  g.s.stage = { kind: 'weather', phase: 'ask' }; p.item = 'can'; assert.ok(working(g.s, p));
});
test('Hinweise am Regal: nehmen, zurücklegen, Hände voll', () => {
  const g = quiet(), [p, q] = g.s.players, at = (who, item) => offers(g.s, who).find((x) => x.item === item);
  assert.equal(offers(g.s, p).length, 7);
  assert.deepEqual(at(p, 'duck'), { id: 'prop0', item: 'duck', label: 'Gummiente nehmen' });
  assert.deepEqual(at(p, 'bucket'), { id: 'tool1', item: 'bucket', label: 'Schnipsel-Eimer nehmen' });
  g.act('p0', 'prop0');
  assert.deepEqual(at(p, 'duck'), { id: 'stow', item: 'duck', label: 'Gummiente zurücklegen' });
  assert.deepEqual(at(p, 'extinguisher'), { id: 'full', item: 'extinguisher', label: 'Hände voll' });
  assert.equal(at(q, 'duck'), undefined, 'der Platz ist leer');
  g.s.stage = { kind: 'guest', act: 'quiz', phase: 'show', step: 'ask', signs: ['Ja', 'Nein'] };
  assert.deepEqual(at(q, 'sign:Ja'), { id: 'sign0', item: 'sign:Ja', label: 'Schild „Ja“ nehmen' });
  q.item = 'sign:Ja'; assert.equal(at(q, 'sign:Ja').label, 'Schild „Ja“ zurücklegen');
  q.item = null; g.s.stage.step = 'pause'; assert.equal(at(q, 'sign:Ja'), undefined, 'ohne Frage keine Schilder');
});
