import test from 'node:test';
import assert from 'node:assert/strict';
import { clinging, near, RINGS, SCREAM, SHOW, WILD } from './fan.js';
import { crew } from './testcrew.js';
import * as L from './layout.js';

const DT = 50, AWAY = { x: -8, z: -3, yaw: 0 };
// p0 hat ihn gerade gepackt, neben dem Tisch, damit niemand im Weg steht
const gripped = (level = 'normal', seed = 7) => {
  const g = crew(3, seed, level, false, ['intro', 'finale']); g.tick(DT); g.s.players.forEach((p) => g.move(p.id, AWAY));
  g.spawn('fan'); const m = g.s.mishaps.find((x) => x.type === 'fan');
  Object.assign(m, { phase: 'on', left: 90_000, total: 90_000, x: L.FAN_WAY[1].x, z: L.FAN_WAY[1].z, node: 1, off: false, startled: 0 });
  grab(g, m, 'p0');
  return [g, m];
};
const grab = (g, m, id) => { g.move(id, { x: m.x, z: m.z + 0.5, yaw: 0 }); g.act(id, 'fan'); };
const until = (g, cond, ms = 9000) => { let t = 0; for (; t < ms && !cond(); t += DT) g.tick(DT); assert.ok(cond()); return t; };
const middle = (g, m) => until(g, () => m.ring && m.ring.left <= 0);

test('Ring: ein Treffer hält ihn, der nächste kommt im Abstand der Stufe, und die Abstände wechseln', () => {
  for (const level of ['easy', 'normal', 'hard']) {
    const [g, m] = gripped(level), gaps = new Set(), [a, b] = RINGS[level].every;
    for (let n = 1; n <= 12; n++) { assert.equal(m.ring.n, n); gaps.add(m.ring.left); assert.ok(m.ring.left >= a && m.ring.left <= b && a > SHOW); middle(g, m); g.act('p0', 'fan', 0); }
    assert.ok(gaps.size > 6 && m.hits === 12 && m.holders.length === 1);
  }
});
test('Ring: genau der grüne Bereich zählt', () => {
  for (const level of ['easy', 'normal', 'hard']) for (const side of [-1, 1]) for (const ok of [true, false]) {
    const [g, m] = gripped(level); middle(g, m);
    g.act('p0', 'fan', side * (RINGS[level].alone / 2 + (ok ? -1 : 1)));
    assert.equal(m.holders.length, ok ? 1 : 0, `${level} ${side} ${ok}`);
  }
});
test('Zu früh, zu spät oder gar nicht: er reißt sich los und läuft zum Moderator', () => {
  for (const how of ['früh', 'spät', 'gar nicht']) {
    const [g, m] = gripped(); g.move('p0', AWAY); // der Rest der Crew steht nicht im Weg
    if (how === 'früh') { until(g, () => m.calm === 0); g.act('p0', 'fan', null); } else { middle(g, m); if (how === 'spät') g.act('p0', 'fan', 300); else until(g, () => !m.holders.length, 1000); }
    assert.deepEqual(m.holders, [], how);
    const from = L.distance(m, near(g.s.host)); for (let t = 0; t < 1500; t += DT) g.tick(DT);
    assert.ok(L.distance(m, near(g.s.host)) < from && g.s.mishaps.includes(m));
  }
});
test('Zu zweit braucht es keinen Ring: Drücken schadet nicht, und er bleibt im Griff', () => {
  const [g, m] = gripped(); grab(g, m, 'p1'); assert.equal(m.ring, null);
  for (let t = 0; t < 10_000; t += DT) { g.tick(DT); g.act('p0', 'fan', 9999); g.act('p1', 'fan', null); }
  assert.ok(m.holders.length === 2 && m.ring === null);
});
test('Lässt von zweien einer los, kommt der Ring zurück, und ein Reflexdruck zählt nicht sofort', () => {
  const [g, m] = gripped(); grab(g, m, 'p1'); g.tick(DT); g.leave('p1'); g.tick(DT);
  assert.ok(m.ring.left > SHOW); g.act('p0', 'fan', null); assert.deepEqual(m.holders, ['p0']);
});
test('Hämmern auf E bringt ihn nicht zur Tür, und er kreischt höchstens alle vier Sekunden', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const [g, m] = gripped('easy', seed), screams = []; let count = 0;
    for (let t = 0; t < 30_000; t += DT) {
      if (t % 150 === 0) for (const id of ['p0']) { const p = g.s.players.find((q) => q.id === id), d = L.distance(p, L.EXIT) || 1, k = m.holders.includes(id) ? Math.min(1, 0.39 / d) : 0; g.move(id, k ? { x: p.x + (L.EXIT.x - p.x) * k, z: p.z + (L.EXIT.z - p.z) * k, yaw: 0 } : { x: m.x, z: m.z + 0.5, yaw: 0 }); g.act(id, 'fan', m.ring && m.ring.left <= SHOW ? m.ring.left : null); }
      g.tick(DT); if (m.screams > count) { count = m.screams; screams.push(g.s.t); }
    }
    assert.ok(g.s.mishaps.includes(m), 'noch da');
    assert.ok(screams.length > 1 && screams.every((t, i) => !i || t - screams[i - 1] >= SCREAM));
  }
});
test('Nach dem Losreißen ist er kurz nicht zu fassen', () => {
  const [g, m] = gripped(); middle(g, m); g.act('p0', 'fan', 9999); grab(g, m, 'p0'); assert.equal(m.holders.length, 0);
  for (let t = 0; t <= WILD; t += DT) g.tick(DT); grab(g, m, 'p0'); assert.deepEqual(m.holders, ['p0']);
});
test('Ein Druck kurz nach dem Losreißen geht nicht verloren: Er wird gepackt, sobald er wieder zu fassen ist', () => {
  const [g, m] = gripped(); middle(g, m); g.act('p0', 'fan', 9999); g.tick(DT); grab(g, m, 'p0'); assert.equal(m.holders.length, 0);
  for (let t = 0; t <= WILD && !m.holders.length; t += DT) { g.move('p0', { x: m.x, z: m.z + 0.5, yaw: 0 }); g.tick(DT); }
  assert.deepEqual(m.holders, ['p0']);
});
test('Ist er bis dahin außer Reichweite, verfällt der Druck', () => {
  const [g, m] = gripped(); middle(g, m); g.act('p0', 'fan', 9999); grab(g, m, 'p0'); g.move('p0', AWAY);
  for (let t = 0; t <= WILD + 200; t += DT) g.tick(DT);
  assert.deepEqual(m.holders, []);
});
test('Gelöst wird er erst an der braunen Tür', () => {
  const [g, m] = gripped(); assert.ok(!g.s.news.some((n) => n.type === 'fan' && n.good));
  g.move('p0', { ...L.EXIT, yaw: 0 }); for (let t = 0; t < 8000 && g.s.mishaps.includes(m); t += DT) { if (m.ring?.left <= 0) g.act('p0', 'fan', 0); g.tick(DT); }
  assert.ok(!g.s.mishaps.includes(m) && g.s.news[0].good && g.s.news[0].type === 'fan');
});
test('Werbepause: der Griff hält von allein, danach beginnt ein neuer Ring', () => {
  const [g, m] = gripped(); g.s.ad = { phase: 'on', left: 0, total: 0, ready: [] };
  for (let t = 0; t < 10_000; t += DT) { g.tick(DT); g.act('p0', 'fan', 9999); } assert.ok(m.holders.length === 1 && m.ring === null);
  g.s.ad = null; g.tick(DT); assert.ok(m.ring.left > SHOW);
});
test('Steht der Chef im Studio, läuft der Ring nicht weiter', () => {
  const [g, m] = gripped(); g.spawn('boss'); Object.assign(g.s.mishaps.find((x) => x.type === 'boss'), { phase: 'on', left: 5000, total: 5000 });
  const { left } = m.ring; for (let t = 0; t < 3000; t += DT) g.tick(DT); assert.ok(m.ring.left === left && m.holders.length === 1);
});
test('Geht der Führende, lässt er los, und der Griff am Moderator löst sich', () => {
  const [g, m] = gripped(); m.holders = []; Object.assign(m, { cling: true, held: 5000 });
  grab(g, m, 'p0'); assert.ok(!m.cling && m.held === 0 && !clinging(g.s));
  g.leave('p0'); g.tick(DT); assert.ok(!m.holders.length && m.ring === null && g.s.mishaps.includes(m));
});
