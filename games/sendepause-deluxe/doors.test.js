import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from './rules.js';
import { card, openDoors } from './doors.js';
import { crew, rng } from './testcrew.js';
import * as L from './layout.js';

const use = (g, id) => { const d = L.DOORS[id]; g.move('p0', id === 'studio' ? { x: d.x - 1.2, z: d.z, yaw: 0 } : { x: d.x, z: d.z + 1.2, yaw: 0 }); g.act('p0', 'door' + id); };
const calm = () => { const g = crew(3, 7, 'normal', false, ['intro', 'finale']); g.tick(50); Object.assign(g.s.host, L.HOST); g.s.lady = null; g.tick(50); return g; };

test('Türen: im Vorlauf bleiben beide offen, auch wenn Moderator und Publikum durchgehen', () => {
  const g = createGame(rng(3), { events: true, pre: true }); for (const id of 'abcd') g.join(id, id);
  g.start();
  for (let i = 0; i < 4000 && g.s.pre; i++) { g.tick(100); assert.deepEqual(openDoors(g.s), ['studio', 'dressing']); }
  assert.ok(!g.s.pre);
});
test('Türen: nur die Crew schließt sie, und dann bleiben sie zu', () => {
  const g = calm();
  for (const id of ['studio', 'dressing']) { use(g, id); assert.equal(g.s.doors[id], false, id); }
  for (let i = 0; i < 40; i++) g.tick(50);
  assert.deepEqual(openDoors(g.s), []);
  use(g, 'studio'); assert.deepEqual(openDoors(g.s), ['studio']);
});
const run = (g, ms) => { for (let i = 0; i < ms / 50; i++) { g.tick(50); g.s.rating = 50; } };
// Bis die Figur wirklich da ist (nach der Vorwarnung)
const arrive = (g, type) => { g.spawn(type); const m = g.s.mishaps[0]; for (let i = 0; i < 400 && m.phase !== 'on'; i++) run(g, 50); g.tick(50); assert.equal(m.phase, 'on'); return m; };
const atDoor = (g) => Object.assign(g.s.host, { x: L.DOORS.studio.x, z: L.DOORS.studio.z });
test('Türen: Wer in der Sendung durch die Studiotür geht, schließt sie hinter sich, die Garderobe bleibt', () => {
  const g = calm();
  atDoor(g); g.tick(50); assert.equal(g.s.doors.studio, true);
  Object.assign(g.s.host, L.HOST); g.tick(50);
  assert.equal(g.s.doors.studio, false, 'der Moderator');
  Object.assign(g.s.host, { x: L.DOORS.dressing.x, z: L.DOORS.dressing.z }); g.tick(50);
  Object.assign(g.s.host, L.HOST); g.tick(50);
  assert.equal(g.s.doors.dressing, true);
  g.s.lady = { from: g.s.t, until: g.s.t + 60_000, talk: 0 }; g.tick(50);
  assert.equal(g.s.doors.studio, true, 'Frau Krawuttke kommt');
  run(g, 9000); assert.equal(g.s.doors.studio, false, 'und macht hinter sich zu');
});
test('Türen: Senderchef, Ziege und Superfan kommen herein und die Tür fällt wieder zu', () => {
  for (const type of ['goat', 'boss', 'fan']) {
    const g = calm(); use(g, 'studio'); arrive(g, type);
    assert.equal(g.s.doors.studio, true, type);
    run(g, 5000); assert.equal(g.s.doors.studio, false, `${type} ist drin`);
    g.s.mishaps = []; g.tick(50); assert.equal(g.s.doors.studio, true, `${type} geht`);
    run(g, 5000); assert.equal(g.s.doors.studio, false, `${type} ist weg`);
  }
});
test('Türen: Beim Rausbringen von Ziege und Superfan bleibt die Studiotür offen', () => {
  for (const [type, grab] of [['goat', (m) => { m.holder = 'p0'; }], ['fan', (m) => { m.holders = ['p0']; m.grip = 60_000; }]]) {
    const g = calm(), m = arrive(g, type); for (let i = 0; i < 200 && L.distance(m, L.EXIT) < 3; i++) run(g, 50);
    g.move('p0', { x: m.x, z: m.z, yaw: 0 }); grab(m); g.tick(50);
    assert.equal(g.s.doors.studio, true, `${type} gepackt`);
    use(g, 'studio'); assert.equal(g.s.doors.studio, true, 'nicht zuschlagen, während man sie rausbringt');
    for (let i = 0; i < 400 && g.s.mishaps.includes(m); i++) { g.move('p0', { x: L.EXIT.x, z: L.EXIT.z, yaw: 0 }); g.tick(50); g.s.rating = 50; }
    assert.ok(!g.s.mishaps.includes(m), `${type} ist draußen`);
    run(g, 5000); assert.equal(g.s.doors.studio, true, `${type}: die Crew macht selbst zu`);
  }
});
test('Türen: Steht jemand im Türrahmen, fällt sie erst danach zu', () => {
  const g = calm();
  atDoor(g); g.tick(50); g.move('p0', { x: 13.1, z: 0.75, yaw: 0 }); Object.assign(g.s.host, L.HOST); run(g, 500);
  assert.equal(g.s.doors.studio, true);
  g.move('p0', { x: 5, z: 0, yaw: 0 }); g.tick(50);
  assert.equal(g.s.doors.studio, false);
});
test('Türen: Wer für das Studio zuständig ist, bekommt in der Sendung einen Hinweis zur offenen Studiotür', () => {
  const g = calm(), studio = g.s.players.find((p) => p.posts.includes('crowd')), other = g.s.players.find((p) => !p.posts.includes('crowd'));
  assert.deepEqual(card(g.view(), studio.id), { key: 'studioDoor', text: 'Die Studiotür steht offen. Mach sie zu!' });
  assert.equal(card(g.view(), other.id), null);
  assert.equal(card({ ...g.view(), pre: {} }, studio.id), null, 'im Vorlauf geht die Crew hindurch');
  assert.equal(card({ ...g.view(), stage: { kind: 'outside' } }, studio.id), null, 'die Straße braucht die offene Tür');
  Object.assign(g.s.host, { x: L.DOORS.studio.x, z: L.DOORS.studio.z });
  assert.equal(card(g.view(), studio.id), null, 'solange jemand durchgeht, kann man sie nicht schließen');
  Object.assign(g.s.host, L.HOST); use(g, 'studio');
  assert.equal(card(g.view(), studio.id), null);
});
test('Türen: auch der Koch auf dem Heimweg nach der Probe öffnet sie', () => {
  const g = calm(); use(g, 'studio'); assert.equal(g.s.doors.studio, false);
  g.s.chef = { from: g.s.t, until: g.s.t + 60_000 }; g.tick(50);
  assert.equal(g.s.doors.studio, true);
});
