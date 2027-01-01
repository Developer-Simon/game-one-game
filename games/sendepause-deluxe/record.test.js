import test from 'node:test';
import assert from 'node:assert/strict';
import { crew, priceOf, rng } from './testcrew.js';
import { createGame } from './rules.js';
import { PROPS } from './mishaps.js';
import { DESKS, HOST } from './layout.js';
import { LADY } from './contest.js';
import { hurt } from './standin.js';
import { createRecord } from './record.js';
import { EMOTES } from '../../core/gestures/emotes.js';

const THUMBS = EMOTES.findIndex((e) => e.id === 'thumbs');
const go = (g, ms) => { for (let i = 0; i < ms / 50; i++) { g.tick(50); g.s.rating = 50; } };
const shop = () => { const g = crew(3, 7, 'normal', false, ['shopping', 'finale']); g.tick(50); return g; };
const sell = (g) => { g.act('p0', 'prop' + PROPS.findIndex((p) => p.id === g.s.stage.want)); g.act('p0', 'host'); g.act('p1', priceOf(g)); };

test('Protokoll: gelöst, mit Fehlversuch, Überziehung und Namen', () => {
  const g = shop(); const limit = g.s.stage.total;
  go(g, limit + 3000);
  g.act('p1', 'prop' + PROPS.findIndex((p) => p.id !== g.s.stage.want)); g.act('p1', 'host');
  sell(g); go(g, 100);
  const [t] = g.record().tasks;
  assert.deepEqual([t.area, t.segment, t.outcome, t.slips], ['stage', 'shopping', 'solved', 1]);
  assert.ok(t.late > 2500 && t.late < 3500); assert.deepEqual(t.by.sort(), ['p0', 'p1']);
});

test('Protokoll: Ersatz nach der Werbepause ist nicht selbst gelöst', () => {
  const g = shop(); go(g, g.s.stage.total + 2000);
  g.act('p0', 'adbreak'); go(g, 6000);
  g.s.players.forEach((p) => g.act(p.id, 'emote', THUMBS)); go(g, 6000);
  assert.equal(g.record().tasks[0].outcome, 'sub');
  assert.equal(g.record().breaks.length, 1);
});

test('Protokoll: offene und verpatzte Pannen', () => {
  const g = shop(); g.spawn('camera'); g.spawn('parcel'); go(g, 60_000);
  assert.deepEqual(g.record().mishaps.map((m) => [m.type, m.outcome]).sort(), [['camera', 'open'], ['parcel', 'bad']]);
});

test('Protokoll: der gerufene Koch geht während des Rufs, sein Name bleibt', () => {
  const g = crew(5, 7, 'normal', false, ['cooking', 'finale'], null, false, null, true);
  go(g, 50);
  const st = g.s.stage, cook = g.s.players.find((p) => p.id === st.who);
  assert.equal(st.phase, 'call');
  g.leave(cook.id); go(g, 50);
  const t = g.record().tasks.find((x) => x.name === 'der Koch');
  assert.equal(t.outcome, 'gone');
  assert.equal(g.record().people[cook.id].name, cook.name);
});

test('Protokoll: eine neue Sendung beginnt mit leerem Protokoll', () => {
  const g = crew(3, 7, 'normal', false, ['shopping', 'finale']);
  g.spawn('camera'); go(g, 4000);
  assert.ok(g.record().tasks.length > 0 && g.record().mishaps.length > 0 && g.record().samples.length > 0);
  g.s.phase = 'over'; g.start();
  const r = g.record();
  assert.deepEqual([r.tasks, r.mishaps, r.samples], [[], [], []]);
});

test('Protokoll: Luft und Quote', () => {
  const g = crew(3, 7, 'normal', false);
  for (let i = 0; i < 400; i++) { g.s.level = 1; g.tick(50); g.s.rating = 50; }
  const air = g.record().air;
  assert.ok(Math.abs((air.total - air.clean) - 20_000) <= 100, 'Ton stört 20 s lang');
  go(g, 40_000);
  assert.equal(g.record().samples.length, 30);
});

test('Protokoll: die Ansicht enthält kein Protokoll', () => {
  const v = crew(3).view();
  for (const k of ['record', 'tasks', 'samples']) assert.ok(!(k in v), k);
});

const quiz = (n) => { const g = crew(n, 7, 'normal', false, ['quiz', 'finale']); g.tick(50); g.s.rating = 50; return g; };
const seated = (g) => g.s.stage.who.forEach((id, k) => { if (id !== LADY) { g.move(id, { ...DESKS[k], yaw: Math.PI }); g.act(id, 'desk'); } });

test('Protokoll: Quiz, beide Kandidaten falsch: verpasst, zwei Fehler', () => {
  const g = quiz(4); seated(g); go(g, 100);
  const st = g.s.stage;
  st.who.forEach((id) => g.act(id, 'answer' + (st.right + 1) % 3));
  go(g, 100);
  const [t] = g.record().tasks.filter((x) => x.name.startsWith('Frage'));
  assert.deepEqual([t.area, t.segment, t.outcome, t.slips], ['stage', 'quiz', 'missed', 2]);
});

test('Protokoll: Frau Krawuttkes falsche Antwort ist kein Fehler', () => {
  const g = quiz(1); seated(g); go(g, 100);
  const st = g.s.stage;
  g.act(st.who[0], 'answer' + (st.right + 1) % 3);
  for (let i = 0; i < 200 && st.phase === 'ask'; i++) go(g, 50); // Frau Krawuttke antwortet nach drei Sekunden
  assert.ok(st.out[1] && st.phase === 'pause' && st.result === null, 'sie antwortet und liegt daneben');
  const [t] = g.record().tasks.filter((x) => x.name.startsWith('Frage'));
  assert.deepEqual([t.outcome, t.slips], ['missed', 1]);
});

// Einspringen wie in rules.test.js: ohne Vorlauf, der Moderator geht wegen eines Brands
const standin = () => {
  const g = createGame(rng(5), { events: false, rundown: ['intro', 'cooking', 'finale'], act: null, spots: false, acting: false, standins: true });
  g.join('p0', 'P0'); g.start(); g.s.leaving = null;
  g.s.players.forEach((p) => g.move(p.id, { x: 5, z: 2.8, yaw: 0 }));
  go(g, 7000);
  hurt(g.s, 'fire'); go(g, 100);
  go(g, 2000); g.move('p0', { ...HOST, z: -5.6, yaw: 0 }); g.act('p0', 'table');
  return g;
};

test('Protokoll: falsche Ersatz-Geste ist verpasst, die richtige gelöst', () => {
  const g = standin();
  g.act('p0', 'emote', (g.s.standin.emote + 1) % 6); go(g, 100);
  go(g, 1000);
  g.act('p0', 'emote', g.s.standin.emote); go(g, 100);
  const [wrong, right] = g.record().tasks.filter((t) => t.area === 'standin');
  assert.deepEqual([wrong.outcome, right.outcome], ['missed', 'solved']);
  assert.deepEqual(right.by, ['p0']);
});

test('Protokoll: eine falsche Ersatz-Geste zählt beim Ersatz, nicht beim offenen Auftritt', () => {
  const s = {
    t: 10_000, rundown: [{ id: 'intro', n: 0, from: 0, until: 60_000, name: 'Begrüßung' }], players: [{ id: 'p0', name: 'P0' }],
    mishaps: [], ad: null, trouble: {}, rating: 50, change: null,
    stage: { kind: 'shopping', phase: 'offer', left: 20_000, total: 20_000, n: 1, want: 'duck', text: '', tags: {}, options: [], delivered: false, carrier: null, lockedUntil: 0 },
    standin: { phase: 'play', who: 'p0', gap: 0, left: 5000, total: 5000, emote: 0, n: 1, log: [], texts: [0] },
  };
  const rec = createRecord();
  rec.watch(s, 50, true);
  rec.slip('standin'); s.standin.gap = 900;
  rec.watch(s, 50, true);
  const { tasks } = rec.data(s);
  assert.equal(tasks.find((t) => t.area === 'standin').slips, 1);
  assert.equal(tasks.find((t) => t.area === 'stage').slips, 0);
});

test('Protokoll: ein später Fehler landet beim Auftritt, der schon geschlossen ist', () => {
  const g = crew(2, 7, 'normal', false, ['clip', 'finale']); g.tick(50); g.s.rating = 50;
  g.act('p0', 'film'); go(g, 50);
  g.act('p0', 'film'); go(g, 100);
  const clips = g.record().tasks.filter((t) => t.segment === 'clip');
  assert.deepEqual(clips.map((t) => [t.outcome, t.slips]), [['solved', 1]]);
});

test('Protokoll: Schnitte und Lacher zählen je Person, Halten zählt nur in der Sendezeit', () => {
  const rec = createRecord();
  const s = { t: 0, rundown: [{ id: 'intro', n: 0, from: 0, until: 60_000, name: 'Begrüßung' }], players: [{ id: 'p0', name: 'P0' }, { id: 'p1', name: 'P1' }], mishaps: [], ad: null, trouble: {}, rating: 50, change: null, stage: null, sets: [{ holders: [{ id: 'p0' }] }] };
  rec.watch(s, 50, true); rec.watch(s, 50, false);
  rec.cut('p0', 1500); rec.laugh('p1');
  const p = rec.data(s).people;
  assert.deepEqual(p.p0.cuts, [1500]);
  assert.deepEqual([p.p0.pushed, p.p1.pushed, p.p1.laughs, p.p0.laughs], [50, 0, 1, 0]);
});
