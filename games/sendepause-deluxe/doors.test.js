import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from './rules.js';
import { card, openDoors } from './doors.js';
import { crew, rng } from './testcrew.js';
import * as L from './layout.js';

const use = (g, id) => { const d = L.DOORS[id]; g.move('p0', id === 'studio' ? { x: d.x - 1.2, z: d.z, yaw: 0 } : { x: d.x, z: d.z + 1.2, yaw: 0 }); g.act('p0', 'door' + id); };
const calm = () => { const g = crew(3, 7, 'normal', false, ['intro', 'finale']); g.tick(50); Object.assign(g.s.host, L.HOST); g.s.lady = null; g.tick(50); return g; };

test('Türen: beide beginnen offen und bleiben es den ganzen Vorlauf und die Sendung über', () => {
  const g = createGame(rng(3), { events: true, pre: true }); for (const id of 'abcd') g.join(id, id);
  g.start();
  for (let i = 0; i < 4000 && g.s.phase === 'running'; i++) { g.tick(100); g.s.rating = 50; assert.deepEqual(openDoors(g.s), ['studio', 'dressing']); }
});
test('Türen: nur die Crew schließt sie, und dann bleiben sie zu', () => {
  const g = calm();
  for (const id of ['studio', 'dressing']) { use(g, id); assert.equal(g.s.doors[id], false, id); }
  for (let i = 0; i < 40; i++) g.tick(50);
  assert.deepEqual(openDoors(g.s), []);
  use(g, 'studio'); assert.deepEqual(openDoors(g.s), ['studio']);
});
test('Türen: Figuren öffnen eine geschlossene Tür, danach bleibt sie offen', () => {
  for (const type of ['goat', 'boss', 'fan']) {
    const g = calm(); use(g, 'studio'); g.spawn(type); g.tick(50);
    assert.equal(g.s.doors.studio, true, type);
    g.s.mishaps = []; g.tick(50); assert.equal(g.s.doors.studio, true, `${type} ist weg`);
  }
  const g = calm(); use(g, 'dressing'); assert.equal(g.s.doors.dressing, false);
  Object.assign(g.s.host, { x: L.DOORS.dressing.x, z: L.DOORS.dressing.z }); g.tick(50);
  Object.assign(g.s.host, L.HOST); g.tick(50);
  assert.equal(g.s.doors.dressing, true, 'der Moderator');
  use(g, 'studio'); assert.equal(g.s.doors.studio, false);
  g.s.lady = { from: g.s.t, until: g.s.t + 60_000, talk: 0 }; g.tick(50);
  assert.equal(g.s.doors.studio, true, 'Frau Krawuttke');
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
