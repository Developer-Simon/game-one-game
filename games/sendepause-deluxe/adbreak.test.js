import test from 'node:test';
import assert from 'node:assert/strict';
import { crew } from './testcrew.js';
import { DRAIN } from './adbreak.js';
import { MISHAPS, PROPS } from './mishaps.js';
import { segmentAt } from './rundown.js';
import * as L from './layout.js';
import { EMOTES } from '../../core/gestures/emotes.js';

const THUMBS = EMOTES.findIndex((e) => e.id === 'thumbs');
const run = (g, ms) => { for (let i = 0; i < ms / 50; i++) g.tick(50); };
const go = (g, ms) => { for (let i = 0; i < ms / 50; i++) { g.tick(50); g.s.rating = 50; } };
// Eine Crew mit einer überzogenen Kamera: die läuft nicht von selbst ab, also ist die Crew überzogen
const late = (n, level = 'normal', rundown = ['intro', 'shopping', 'finale'], seed = 7) => {
  const g = crew(n, seed, level, false, rundown, undefined, false, null, true);
  g.spawn('camera');
  const [m] = g.s.mishaps;
  m.left = -2000;
  return { g, m };
};
const breakOn = (g) => { g.act('p0', 'adbreak'); run(g, 5000); };

test('Werbepause: nichts passiert, solange nichts überzogen ist', () => {
  const g = crew(3, 7, 'normal', false);
  g.act('p0', 'adbreak');
  assert.equal(g.s.ad, null);
});

test('Werbepause: nicht vor der Sendung, nicht bei Chef, Niesen, Fluchen oder Applaus', () => {
  for (const type of ['boss', 'sneeze', 'curse', 'applause']) {
    const { g } = late(3);
    g.spawn(type);
    g.act('p0', 'adbreak');
    assert.equal(g.s.ad, null, type);
  }
  const { g } = late(3);
  g.s.pre = {};
  g.act('p0', 'adbreak');
  assert.equal(g.s.ad, null, 'Vorlauf');
});

test('Werbepause: jeder, der nicht gebunden ist, kann sie rufen', () => {
  const { g } = late(3);
  g.act('p2', 'adbreak');
  assert.equal(g.s.ad.phase, 'announce');
});

test('Werbepause: Ansage, dann Pause, und alle Uhren stehen still', () => {
  const { g } = late(3);
  go(g, 40_000); // mitten im Verkauf
  const clocks = (s) => [s.stage?.left, s.change?.left, s.standin?.left, ...s.mishaps.map((m) => m.left)].map((x) => (typeof x === 'number' ? Math.round(x) : x));
  g.act('p0', 'adbreak');
  assert.equal(g.s.ad.phase, 'announce');
  run(g, 4900);
  assert.equal(g.s.ad.phase, 'announce');
  run(g, 200);
  assert.equal(g.s.ad.phase, 'on');

  const before = { clocks: clocks(g.s), level: g.s.level, mood: g.s.mood, count: g.s.mishaps.length, seg: segmentAt(g.s.rundown, g.s.t).n, t: g.s.t };
  run(g, 60_000);
  assert.deepEqual(clocks(g.s), before.clocks);
  assert.equal(g.s.level, before.level);
  assert.equal(g.s.mood, before.mood);
  assert.equal(g.s.mishaps.length, before.count);
  assert.equal(segmentAt(g.s.rundown, g.s.t).n, before.seg);
  assert.equal(g.s.t, before.t + 60_000);
});

test('Werbepause: die Quote sinkt um Stufe mal Sekunden, bei allen Stufen und 1 oder 8 Leuten', () => {
  for (const level of Object.keys(DRAIN)) {
    for (const n of [1, 8]) {
      const { g } = late(n, level);
      g.s.rating = 90;
      g.act('p0', 'adbreak');
      run(g, 10_000);
      assert.ok(Math.abs(g.s.rating - (90 - DRAIN[level] * 10)) < 1e-6, `${level} mit ${n} Leuten: ${g.s.rating}`);
    }
  }
});

test('Werbepause: gelöste Schritte bringen nichts, falsche Requisiten kosten nichts', () => {
  const { g, m } = late(2);
  breakOn(g);
  const before = g.s.rating;
  g.act('p0', 'cam' + m.cam);
  assert.equal(g.s.rating, before, 'Kamera gelöst');
  assert.ok(!g.s.mishaps.includes(m));
  g.spawn('prop');
  const pm = g.s.mishaps.find((x) => x.type === 'prop');
  pm.phase = 'on';
  g.s.players[0].item = PROPS.find((x) => x.id !== pm.want).id;
  g.act('p0', 'host');
  assert.equal(g.s.rating, before, 'falsche Requisite');
});

test('Werbepause: die Ziege wird trotzdem hinausgebracht', () => {
  const { g } = late(2);
  g.spawn('goat');
  const goat = g.s.mishaps.find((m) => m.type === 'goat');
  go(g, MISHAPS.goat.warn + 100);
  const [p] = g.s.players;
  g.move(p.id, { x: goat.x, z: goat.z, yaw: 0 });
  g.act(p.id, 'goat');
  assert.ok(goat.holder === p.id);
  g.act('p0', 'adbreak');
  g.move(p.id, { ...L.EXIT, yaw: 0 });
  run(g, 10_000);
  assert.ok(!g.s.mishaps.includes(goat), 'draußen');
});

test('Werbepause: die Sicherungen werden in der Pause trotzdem gefunden', () => {
  const { g } = late(2);
  g.spawn('blackout');
  const fuse = g.s.mishaps.find((m) => m.type === 'blackout');
  fuse.phase = 'on';
  g.act('p0', 'adbreak');
  g.act('p0', 'fuse0');
  g.act('p1', 'fuse1');
  assert.ok(!g.s.mishaps.includes(fuse), 'beide Sicherungen');
});

test('Werbepause: Daumen hoch von allen startet den Countdown, wer zurücknimmt, bricht ihn ab', () => {
  const { g } = late(2);
  breakOn(g);
  g.act('p0', 'emote', THUMBS);
  assert.equal(g.s.ad.phase, 'on', 'nur einer bereit');
  g.act('p1', 'emote', THUMBS);
  assert.equal(g.s.ad.phase, 'count');
  g.act('p0', 'emote', THUMBS);
  assert.equal(g.s.ad.phase, 'on');
});

test('Werbepause: andere Zeichen ändern die Bereitschaft nicht', () => {
  const { g } = late(1);
  breakOn(g);
  g.act('p0', 'emote', 0);
  assert.deepEqual(g.s.ad.ready, []);
  assert.equal(g.s.ad.phase, 'on');
});

test('Werbepause: geht der letzte Unbereite, startet der Countdown', () => {
  const { g } = late(2);
  breakOn(g);
  g.act('p0', 'emote', THUMBS);
  assert.equal(g.s.ad.phase, 'on');
  g.leave('p1');
  run(g, 50);
  assert.equal(g.s.ad.phase, 'count');
});

test('Werbepause: die Quote leer heißt Sendung aus', () => {
  const { g } = late(1);
  g.s.rating = 0.1;
  g.act('p0', 'adbreak');
  run(g, 1000);
  assert.equal(g.s.phase, 'over');
});

test('Werbepause: nach dem Einsteigen gibt es keine Hilfe und nur die Pausenkosten', () => {
  const { g, m } = late(2);
  breakOn(g);
  g.act('p0', 'cam' + m.cam);
  g.act('p0', 'emote', THUMBS);
  g.act('p1', 'emote', THUMBS);
  assert.equal(g.s.ad.phase, 'count');
  const at = g.s.rating;
  run(g, 5000);
  assert.equal(g.s.ad, null);
  assert.equal(g.s.help, null);
  assert.ok(Math.abs(g.s.rating - (at - DRAIN.normal * 5)) < 1e-6, `Quote ${g.s.rating}`);
});
