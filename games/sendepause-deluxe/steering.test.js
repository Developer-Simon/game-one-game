import test from 'node:test';
import assert from 'node:assert/strict';
import { behind, drive, FOV, freshCams, HAND_SPEED, homeOf, LEASH, NOD, opOf, pointAt, sees, shows, STICK_SPEED, still, TURN } from './cameras.js';
import { exposed } from './curtain.js';
import { inShot } from './spot.js';
import { crew } from './testcrew.js';
import * as L from './layout.js';

const DT = 50, near = (a, b, e = 0.003) => Math.abs(a - b) < e;
const game = () => { const g = crew(4, 7, 'normal', false); g.tick(DT); return g; };
const grip = (g, id, i) => { g.move(id, { ...behind(i, g.s.cams[i].yaw), yaw: 0 }); g.act(id, `grip${i}`); return opOf(g.s, id); };
const stick = (g, id, i) => { g.move(id, { ...L.STICK, yaw: 0 }); g.act(id, 'stick'); g.act(id, `pick${i}`); return opOf(g.s, id); };
const run = (g, ms) => { for (let t = 0; t < ms; t += DT) g.tick(DT); };
const op = (cam, hand) => ({ cam, hand, ...still() });

test('Maus: rechts schwenkt nach rechts, hoch neigt nach oben, das Rad zoomt heran', () => {
  const c = freshCams()[0], from = { ...c }, o = op(0, true);
  pointAt(c, o, 0.1, 0, 0); assert.ok(o.goal.yaw < from.yaw && o.goal.tilt === from.tilt);
  pointAt(c, o, 0, -0.1, 0); assert.ok(o.goal.tilt > from.tilt);
  pointAt(c, o, 0, 0, 1); assert.ok(o.goal.fov < from.fov);
  for (let t = 0; t < 2000; t += DT) drive(c, o, DT);
  assert.ok(near(c.yaw, o.goal.yaw) && near(c.tilt, o.goal.tilt) && near(c.fov, o.goal.fov, 0.01), 'kommt genau dort an');
});
test('Ein Ruck mit der Maus: höchstens so schnell wie mit den Tasten, und sie fährt nicht lange nach', () => {
  for (const [hand, speed] of [[true, HAND_SPEED], [false, STICK_SPEED]]) {
    const c = freshCams()[0], o = op(0, hand), from = c.yaw, pace = Math.min(1.2, c.fov / 30);
    pointAt(c, o, 50, 0, 0);
    assert.ok(Math.abs(o.goal.yaw - from) <= LEASH * pace + 1e-9);
    for (let t = 0; t < 4000; t += DT) { const was = c.yaw; drive(c, o, DT); assert.ok(Math.abs(c.yaw - was) <= speed * pace * DT / 1000 + 1e-9); }
    assert.ok(near(c.yaw, o.goal.yaw));
  }
});
test('Der Joystick ist deutlich träger als die Hand', () => {
  const time = (hand) => { const c = freshCams()[1], o = op(1, hand); pointAt(c, o, 0.2, 0, 0); let t = 0; for (; t < 9000 && !near(c.yaw, o.goal.yaw, 0.01); t += DT) drive(c, o, DT); return t; };
  assert.ok(time(false) > time(true) * 2.5, `${time(false)} gegen ${time(true)}`);
});
test('R holt jede Kamera aus jeder Stellung weich zurück, Loslassen hält an', () => {
  for (const hand of [true, false]) for (const i of [0, 1, 2]) for (const yaw of [-TURN, 0, TURN]) for (const nod of [-NOD, NOD]) for (const fov of [FOV.min, FOV.max]) {
    const home = homeOf(i), c = { yaw, tilt: home.tilt + nod, fov }, o = { ...op(i, hand), home: true, turn: 1, goal: { yaw: 1, tilt: 0, fov: 20 } };
    drive(c, o, 500); o.home = false; o.turn = 0; const at = { ...c }; drive(c, o, 500); assert.deepEqual(c, at, 'hält an');
    o.home = true; let t = 0;
    for (; t < 30_000 && !(near(c.yaw, home.yaw) && near(c.tilt, home.tilt) && near(c.fov, home.fov, 0.05)); t += DT) drive(c, o, DT);
    assert.ok(t < (hand ? 8000 : 20_000), `Kamera ${i + 1}, Hand ${hand}: ${t} ms`);
  }
});
test('Anschläge: auch mit erfundenen Werten bleibt sie in ihren Grenzen', () => {
  const g = game(), o = grip(g, 'p0', 0), c = g.s.cams[0], mid = homeOf(0).tilt;
  for (const bad of [null, 'x', [1, 2], [NaN, 0, 0], [0, Infinity, 0], {}]) { g.act('p0', 'aim', bad); assert.equal(o.goal, null); }
  g.act('p0', 'aim', [-99, 99, 999]); run(g, 9000); assert.ok(near(c.yaw, -TURN) && near(c.tilt, mid + NOD) && near(c.fov, FOV.max, 0.01));
  g.act('p0', 'aim', [99, -99, -5]); run(g, 12_000); assert.ok(near(c.yaw, TURN) && near(c.tilt, mid - NOD) && near(c.fov, FOV.min, 0.01));
});
test('Tasten schlagen das alte Mausziel', () => {
  const g = game(), c = g.s.cams[0]; grip(g, 'p0', 0);
  g.act('p0', 'aim', [c.yaw + 0.5, c.tilt, c.fov]); g.act('p0', 'steer', [1, 0, 0]); run(g, 300); g.act('p0', 'steer', [0, 0, 0]);
  const at = c.yaw; run(g, 1000); assert.ok(near(c.yaw, at), 'fährt nach dem Loslassen nicht zurück');
});
test('Zwei Leute an verschiedenen Kameras stören sich nicht, und wer an der Kamera steht, gewinnt', () => {
  const g = game(); grip(g, 'p0', 0); stick(g, 'p1', 2);
  const [a, , b] = g.s.cams, ya = a.yaw, yb = b.yaw;
  g.act('p0', 'aim', [ya + 0.2, a.tilt, a.fov]); g.act('p1', 'aim', [yb - 0.1, b.tilt, b.fov]); run(g, 4000);
  assert.ok(near(a.yaw, ya + 0.2) && near(b.yaw, yb - 0.1));
  g.act('p1', 'pick0'); g.act('p1', 'steer', [0, 0, 1]); run(g, 2000); assert.ok(near(a.yaw, ya + 0.2), 'auch R am Joystick nicht');
});
test('Gutes Bild, Leute im Bild und der Requisitenraum richten sich nach der echten Neigung', () => {
  const c = freshCams()[1], low = { ...c, fov: 14, tilt: c.tilt - NOD }, good = { ...c, fov: 14 };
  assert.ok(shows(1, good, L.HOST) && !shows(1, low, L.HOST) && !sees(1, { ...good, tilt: c.tilt + NOD }, L.HOST.x, L.HOST.z));
  const g = game(), p = g.s.players[0]; g.s.live = 1; g.move('p0', { x: 5, z: -3, yaw: 0 });
  Object.assign(g.s.cams[1], good); assert.ok(inShot(g.s, p)); g.s.cams[1].tilt += NOD; assert.ok(!inShot(g.s, p));
  g.s.curtain.open = true; g.s.live = 0;
  Object.assign(g.s.cams[0], { yaw: Math.atan2(L.CAMS[0].x - L.GATE.x, L.CAMS[0].z + 4), fov: 14 }); assert.ok(exposed(g.s));
  g.s.cams[0].tilt += NOD; assert.ok(!exposed(g.s));
});
