import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from './rules.js';
import { freshInterns, GRIP, HASTE, ROLL, tick as build, WALK } from './interns.js';
import { cards, opening, order } from './rehearsal.js';
import { firstSet, place, setUp } from './change.js';
import { rng } from './testcrew.js';
import * as L from './layout.js';
import { EMOTES } from '../../core/gestures/emotes.js';

const THUMBS = EMOTES.findIndex((e) => e.id === 'thumbs'), SETS = Object.keys(L.DEPOT), DT = 50;
const LIMIT = { host: 2.6, sets: ROLL * HASTE, interns: (WALK + ROLL) * HASTE, mate: (WALK * 1.35 + ROLL) * HASTE, lady: 2.4, chef: 2.4 };
const start = (ids, { n = 4, seen = ['basics', 'change'], list = ids.flatMap((id, i) => (i ? ['change', id] : [id])) } = {}) => {
  const g = createGame(rng(5), { pre: true, events: false, rundown: ['intro', ...list, 'finale'] });
  for (let i = 0; i < n; i++) g.join('p' + i, 'P' + i, { level: 11, seen });
  g.setComplexity(11); g.start();
  return g;
};
const probe = (g) => g.s.pre?.probe;
const until = (g, cond, each = () => {}, ms = 180_000) => { let t = 0; for (; t < ms && !cond(); t += DT) { g.tick(DT); each(); } assert.ok(cond()); return t; };
const skip = (g) => g.s.players.forEach((p) => { if (!probe(g).votes.includes(p.id)) g.act(p.id, 'emote', THUMBS); });
// Wo alle Figuren und Kulissen gerade stehen. Wer nicht da ist, fehlt
const spots = ({ s }) => {
  const lady = s.lady && L.guestAt(s.lady, s.t, s.lady.desk === undefined ? undefined : L.deskPath(s.lady.desk)), chef = s.stage?.chef ?? s.chef, c = chef && L.guestAt(chef, s.t, L.CHEF_PATH);
  return { host: s.host, interns: s.interns.here ? s.interns : null, mate: s.interns.here ? s.interns.mate : null, lady, chef: c, ...Object.fromEntries(s.sets.map((k) => ['sets:' + k.id, k])) };
};
const watch = (g) => {
  let last = null;
  return () => {
    const now = structuredClone(spots(g));
    for (const [key, p] of Object.entries(now)) {
      const q = last?.[key];
      if (q && p) assert.ok(L.distance(p, q) / DT * 1000 <= LIMIT[key.split(':')[0]] + 0.01, `${key} springt ${L.distance(p, q).toFixed(2)} m`);
      if (last && !!q !== !!p) assert.ok((p ?? q).x > 13.2, `${key} ${p ? 'erscheint' : 'verschwindet'} im Studio`);
    }
    last = now;
  };
};

test('Praktikanten: jeder Umbau klappt, ohne etwas zu streifen, und danach ist der Vorhang zu', () => {
  for (const from of [undefined, ...SETS]) for (const to of [null, ...SETS]) {
    if ((from ?? null) === to) continue;
    const s = { sets: setUp(from), interns: freshInterns(), curtain: { open: false } }; let t = 0;
    for (; t < 20_000 && !build(s, DT, to, t > 8000); t += DT) for (const k of s.sets) assert.ok(k.at !== 'way' || !L.hitsSolid(k), `${k.id} stößt an bei ${k.x}/${k.z}`);
    assert.ok(t < 14_000, `${from} → ${to}: ${t} ms`);
    for (let i = 0; i < 200; i++) build(s, DT, to);
    assert.equal(s.curtain.open, false);
    assert.deepEqual(s.sets.map((k) => [k.id, k.at]), SETS.map((id) => [id, id === to ? 'stage' : 'depot']));
  }
});
test('Praktikanten: was die Crew schiebt, lassen sie ihr, was sie nur festhält, nehmen sie', () => {
  const s = { sets: setUp('kitchen'), interns: freshInterns(), curtain: { open: true } }, k = s.sets.find((q) => q.id === 'kitchen');
  Object.assign(k, { at: 'way', holders: [{ id: 'p0', dx: 0, dz: 0 }] });
  for (let t = 0; t < 8000; t += DT) { k.x = 8.3 + Math.sin(t / 900) * 0.5; build(s, DT, null); assert.equal(k.holders.length, 1); }
  for (let t = 0; t < 12_000 && k.at !== 'depot'; t += DT) build(s, DT, null);
  assert.ok(k.at === 'depot' && !k.holders.length);
});
test('Praktikanten: packt jemand ihre Kulisse, lassen sie los, und einen zugezogenen Vorhang öffnen sie wieder', () => {
  const s = { sets: setUp('kitchen'), interns: freshInterns(), curtain: { open: true } }, k = s.sets.find((q) => q.id === 'kitchen');
  for (let t = 0; t < 10_000 && !s.interns.push; t += DT) build(s, DT, null);
  for (let t = 0; t < 500; t += DT) build(s, DT, null);
  k.holders = [{ id: 'p0', dx: 0, dz: 0 }]; const at = { x: k.x, z: k.z }; build(s, DT, null);
  assert.ok(s.interns.push === null && k.x === at.x && k.z === at.z);
  k.holders = [];
  for (let t = 0; t < 10_000 && !s.interns.push; t += DT) build(s, DT, null);
  s.curtain.open = false; build(s, DT, null); assert.equal(s.curtain.open, true);
  let t = 0; for (; t < 20_000 && !build(s, DT, null); t += DT); assert.ok(t < 20_000 && k.at === 'depot');
});
test('Umbauprobe: kommt direkt vor die erste Probe mit Kulisse, sonst ans Ende', () => {
  const ids = (...list) => order(list.map((id) => ({ id }))).map((q) => q.id);
  assert.deepEqual(ids('basics', 'change', 'guest', 'cooking', 'quiz'), ['basics', 'guest', 'change', 'cooking', 'quiz']);
  assert.deepEqual(ids('change', 'outside'), ['outside', 'change']);
  assert.deepEqual(ids('basics', 'cooking'), ['basics', 'cooking']);
});
test('Zu Beginn steht eine andere Kulisse da als die, die in der Umbauprobe gebraucht wird', () => {
  const rundown = ['guest', 'weather', 'quiz'].map((id) => ({ id })), at = (...ids) => opening({ rundown, probes: ids.map((id) => ({ id })) });
  assert.equal(at('change', 'quiz'), 'weather');
  assert.equal(at('change'), 'desk', 'gebraucht wird die Wetterwand');
  assert.equal(at('quiz'), 'desk');
  assert.equal(at('basics'), undefined, 'der Gast braucht keine');
});
test('Umbauprobe: erst mit geschlossenem Vorhang geschafft, und die Kulisse bleibt stehen', () => {
  const g = start(['cooking', 'shopping'], { seen: ['basics', 'shopping'] }), check = watch(g);
  until(g, () => probe(g)?.step === 'try', check);
  assert.ok(probe(g).id === 'change' && g.s.change.next === 'kitchen' && g.s.change.old !== 'kitchen');
  const [old, next] = ['old', 'next'].map((x) => g.s.sets.find((k) => k.id === g.s.change[x])), idle = { ...g.s.interns };
  const rope = () => { g.move('p0', { x: L.CURTAIN.x - 0.5, z: L.CURTAIN.z, yaw: 0 }); g.act('p0', 'curtain'); };
  rope();
  Object.assign(old, L.DEPOT[old.id], { at: 'depot' }); g.tick(DT); assert.equal(probe(g).step, 'try', 'die neue fehlt noch');
  Object.assign(next, L.SET_SPOT, { at: 'stage' }); g.tick(DT); assert.equal(probe(g).step, 'try', 'der Vorhang ist noch offen');
  assert.deepEqual(g.s.interns, idle, 'die Praktikanten rühren in der Umbauprobe nichts an');
  rope(); g.tick(DT); assert.equal(probe(g).step, 'dark');
  until(g, () => probe(g)?.id === 'cooking');
  assert.ok(next.at === 'stage' && g.s.sets.find((k) => k.id === 'kitchen').at === 'stage');
});
test('Praktikanten: nicht da, bis es Arbeit gibt, herein durch die Tür und nach der letzten Probe wieder hinaus', () => {
  const s = { sets: setUp('kitchen'), interns: freshInterns(), curtain: { open: false } }, i = s.interns;
  const run = (want, last, ms, each = () => {}) => { for (let t = 0; t < ms; t += DT) { build(s, DT, want, false, last); if (i.here) { each(); } } };
  run('kitchen', false, 2000); assert.equal(i.here, false);
  build(s, DT, null); assert.ok(i.here && i.x > L.GATE.x && i.z > 0, 'vor der Studiotür');
  let door = false; run(null, false, 20_000, () => { door ||= L.distance(i, L.DOORS.studio) < 0.2; });
  assert.ok(door && i.here && i.x > L.GATE.x && i.z < -0.5, 'durch die Tür, danach warten sie im Lager');
  door = false; run(null, true, 10_000, () => { door ||= L.distance(i, L.DOORS.studio) < 0.2; });
  assert.ok(door && !i.here && !s.curtain.open);
  run(null, true, 2000); assert.equal(i.here, false, 'ohne Arbeit kommen sie nicht wieder');
});
test('Praktikanten: einer an jeder Seite, der zweite geht zu Fuß hin und zurück, und im Lager passt er neben die Kulisse', () => {
  for (const p of Object.values(L.DEPOT)) assert.ok(p.x + GRIP + 0.25 <= 18.21, 'nicht in der Wand');
  const s = { sets: setUp('kitchen'), interns: freshInterns(), curtain: { open: true } }, i = s.interns, k = s.sets.find((q) => q.id === 'kitchen');
  const mate = () => ({ x: i.mate.x, z: i.mate.z });
  let was = mate();
  const step = () => {
    build(s, DT, null);
    assert.ok(L.distance(was, mate()) <= WALK * 1.35 * DT / 1000 + 0.01 || i.push, 'der zweite springt');
    const q = s.sets.find((x) => x.id === i.grip);
    if (q) assert.ok(Math.abs(i.mate.x - q.x) > 0.9 || Math.abs(i.mate.z - q.z) > 0.45, 'der zweite läuft durch seine Kulisse');
    was = mate();
  };
  for (let t = 0; t < 10_000 && !i.push; t += DT) step();
  assert.ok(i.push === 'kitchen' && Math.abs(i.mate.x - GRIP - k.x) < 0.2 && Math.abs(i.mate.z - k.z) < 0.01, 'rechts, bevor es losgeht');
  assert.ok(Math.abs(i.x + GRIP - k.x) < 0.2, 'der erste links');
  for (let n = 0; n < 400 && i.push; n++) step();
  assert.equal(i.grip, null);
  for (let n = 0; n < 400; n++) step();
});
test('Praktikanten: nie durch den geschlossenen Vorhang, und beim Hinausgehen schließen sie ihn von draußen', () => {
  const inside = (p) => p.x > L.GATE.x && p.z < -0.4;
  for (const from of [undefined, ...SETS]) for (const to of [null, ...SETS]) for (const last of [false, true]) {
    const s = { sets: setUp(from), interns: freshInterns(), curtain: { open: false } }, i = s.interns;
    const run = (l, ms) => { for (let t = 0; t < ms; t += DT) { const was = [inside(i), inside(i.mate)]; build(s, DT, to, false, l); if (inside(i) !== was[0] || inside(i.mate) !== was[1]) assert.ok(s.curtain.open, `${from} → ${to} ${l}: durch den Vorhang`); } };
    run(last, 25_000);
    run(true, 15_000); // die letzte Probe ist vorbei, auch wenn sie schon bei zugezogenem Vorhang warten
    assert.ok(!i.here && !s.curtain.open, `${from} → ${to} ${last}`);
  }
});
test('Umbauprobe übersprungen: die Praktikanten bauen trotzdem auf', () => {
  const g = start(['cooking', 'shopping'], { seen: ['basics', 'shopping'] });
  until(g, () => probe(g)?.step === 'try'); skip(g);
  until(g, () => probe(g)?.id === 'cooking');
  assert.deepEqual(g.s.sets.map((k) => k.at), place([{ id: 'cooking' }]).map((k) => k.at));
});
const RUBRICS = ['cooking', 'shopping', 'weather', 'quiz', 'outside', 'guest'], ACTS = ['act:quiz', 'act:magic', 'act:tower'];
for (const a of RUBRICS) test(`Übergänge: nach ${a} springt nichts, und nach höchstens 20 s geht es weiter`, () => {
  for (const b of RUBRICS) for (const early of [false, true]) {
    if (a === b) continue;
    const g = start([a, b], { seen: ['basics', 'change', ...ACTS, ...RUBRICS.filter((id) => ![a, b].includes(id))] }), check = watch(g), seen = [];
    let dark = 0;
    until(g, () => !g.s.pre, () => {
      check();
      const p = probe(g); if (!p) return;
      if (seen.at(-1) !== p.id) seen.push(p.id);
      if (p.step === 'dark') { dark += DT; assert.ok(dark <= 20_000, `${a} → ${b}`); } else dark = 0;
      if (p.step === 'try' || (early && p.step === 'intro' && p.left < 6000)) skip(g);
    });
    check();
    assert.deepEqual(seen, [a, b]);
    assert.deepEqual(g.s.sets.map((k) => k.at), setUp(firstSet(g.s.rundown)).map((k) => k.at), `${a} → ${b}: zur Sendung steht die richtige Kulisse`);
  }
});
test('Kameras, Vorhang und laufende Kamera überstehen Probe und Sendungsbeginn', () => {
  const g = start(['outside'], {}); until(g, () => probe(g)?.step === 'try');
  g.s.cams[0].yaw = 0.123; g.act('p0', 'cut2'); g.s.curtain.open = true; skip(g);
  until(g, () => !g.s.pre);
  assert.ok(g.s.cams[0].yaw === 0.123 && g.s.live === 2 && g.s.curtain.open);
  assert.ok(g.s.rating === 50 && g.s.t < 200 && g.s.stage === null && g.s.change === null);
});
test('Jede Probe mit 2 bis 8 Leuten: untätig bleibt sie offen, mit Daumen hoch geht es weiter', () => {
  for (let n = 2; n <= 8; n++) for (const id of RUBRICS) {
    if (id === 'guest' && n < 3) continue;
    const g = start([id], { n, seen: ['basics', 'change', ...ACTS, ...RUBRICS.filter((x) => x !== id)] }), starts = [];
    until(g, () => probe(g)?.step === 'try');
    for (let t = 0; t < 90_000; t += DT) { g.tick(DT); if (g.s.stage !== starts.at(-1)) starts.push(g.s.stage); }
    assert.ok(probe(g).step === 'try' && starts.length === 1, `${id} mit ${n}: fängt nicht von vorn an`);
    skip(g); until(g, () => !g.s.pre);
  }
});
test('Karte im Umbau: sagt, was kommt, und ob gerade geschoben wird', () => {
  const g = start(['cooking', 'shopping']); until(g, () => probe(g)?.step === 'try'); skip(g); g.tick(DT);
  assert.equal(cards(g.s)[0].text, 'Gleich: Teleshopping. Die Praktikanten bauen um, ihr dürft mit anpacken.');
  until(g, () => probe(g)?.id === 'shopping' && probe(g).step === 'try'); skip(g);
  assert.match(cards(g.s)[0].text, /^Gleich beginnt die Sendung\./);
});
