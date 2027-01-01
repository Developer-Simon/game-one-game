import test from 'node:test';
import assert from 'node:assert/strict';
import { crew } from './testcrew.js';
import { segmentAt } from './rundown.js';
import { drain, overdue } from './overtime.js';
import { stageOf } from './stages.js';
import { GUEST_OUT } from './layout.js';
import { CALL } from './actor.js';
import { LEVELS, MISHAPS, steps, tuning } from './mishaps.js';
import { buildRundown, minutes } from './rundown.js';

const go = (g, ms) => { for (let i = 0; i < ms / 50; i++) { g.tick(50); g.s.rating = 50; } };

test('Ablauf: eine Rubrik läuft weiter, solange ihr Auftritt nicht fertig ist', () => {
  const g = crew(3, 7, 'normal', false, ['shopping', 'finale']);
  g.tick(50);
  g.s.stage.left = g.s.stage.total = 500_000;
  go(g, 120_000);
  assert.equal(segmentAt(g.s.rundown, g.s.t).id, 'shopping');
  assert.equal(g.s.rundown[1].from, g.s.rundown[0].until);
});

test('Ablauf: ist der Auftritt fertig, geht es nach vier Sekunden weiter', () => {
  const g = crew(3, 7, 'normal', false, ['shopping', 'finale']);
  g.tick(50);
  Object.assign(g.s.stage, { phase: 'done', left: 0 });
  go(g, 3800); assert.equal(segmentAt(g.s.rundown, g.s.t).id, 'shopping');
  go(g, 400); assert.equal(segmentAt(g.s.rundown, g.s.t).id, 'finale');
});

test('Ablauf: der Moderator wartet, bis eine unverträgliche Panne gelöst ist', () => {
  const g = crew(3, 7, 'normal', false, ['intro', 'shopping', 'finale']);
  go(g, 25_000); g.spawn('prop');
  g.s.mishaps[0].left = 500_000;
  go(g, 30_000); assert.equal(segmentAt(g.s.rundown, g.s.t).id, 'intro');
  g.s.mishaps = []; go(g, 1200);
  assert.equal(segmentAt(g.s.rundown, g.s.t).id, 'shopping');
});

test('Überziehen: fünf Sekunden frei, dann steigt der Abzug bis 0,7', () => {
  assert.equal(drain(0), 0); assert.equal(drain(5000), 0);
  assert.ok(Math.abs(drain(20_000) - 0.4) < 1e-9);
  assert.equal(drain(35_000), 0.7); assert.equal(drain(500_000), 0.7);
});
test('Überziehen: Pannen ohne Unglück bleiben, bis sie gelöst sind', () => {
  for (const type of ['camera', 'blackout', 'prop', 'fan']) {
    const g = crew(3, 7, 'normal', false); g.spawn(type); const [m] = g.s.mishaps;
    go(g, 150_000);
    assert.ok(g.s.mishaps.includes(m) && m.left < 0, type);
    assert.equal(overdue(g.s)[0].key, m.id);
  }
});
test('Überziehen: Pannen mit Unglück enden weiter von selbst', () => {
  for (const type of ['goat', 'fire', 'parcel', 'sneeze', 'curse', 'boss']) {
    const g = crew(3, 7, 'normal', false); g.spawn(type); const [m] = g.s.mishaps;
    go(g, 90_000); assert.ok(!g.s.mishaps.includes(m), type);
  }
});
test('Überziehen: nur die längste zählt, und nichts wächst von allein nach', () => {
  const loss = (n) => { const g = crew(5, 7, 'normal', false); for (const t of ['camera', 'prop'].slice(0, n)) g.spawn(t); g.s.mishaps.forEach((m) => { m.left = -60_000; }); Object.assign(g.s, { mood: 1, level: 0, rating: 50 }); g.tick(50); return 50 - g.s.rating; };
  assert.ok(loss(1) > 0.03); assert.ok(Math.abs(loss(1) - loss(2)) < 1e-9);
});
test('Überziehen: Umbau und leerer Tisch warten auf die Crew', () => {
  const g = crew(3, 7, 'normal', false, ['intro', 'cooking', 'change', 'shopping', 'finale']);
  while (g.s.change?.phase !== 'on') { g.tick(50); g.s.rating = 50; }
  go(g, 200_000); assert.equal(g.s.change.phase, 'on'); assert.ok(g.s.change.left < 0);
});

// Jede Rubrik hält ihre offene Aufgabe, bis die Crew sie löst: Nichts läuft weiter, nichts bewegt sich, die Zeit läuft nur ins Minus
const taskOf = (g) => stageOf(g.s)?.task?.(g.s) ?? null;
const ROWS = [
  ['Koch mit 3', 'cooking', 3], ['Koch mit 5', 'cooking', 5], ['Teleshopping', 'shopping', 3], ['Wetter', 'weather', 3],
  ['Quiz mit 2', 'quiz', 2], ['Quiz mit 5', 'quiz', 5], ['Außenreporter mit 2', 'outside', 2], ['Außenreporter mit 5', 'outside', 5], ['Einspieler', 'clip', 3],
];
test('Überziehen: jede Rubrik hält ihre offene Aufgabe, bis die Crew sie löst', () => {
  for (const [name, kind, n] of ROWS) {
    const g = crew(n, 7, 'normal', false, [kind, 'finale'], null, false, null, true);
    for (let i = 0; i < 3000 && !taskOf(g); i++) { g.tick(50); g.s.rating = 50; }
    const task = taskOf(g); assert.ok(task, name);
    const snap = JSON.stringify([g.s.stage.phase, g.s.stage.n, g.s.stage.log, g.s.stage.who, g.s.stage.step]);
    for (let t = 0; t < 3 * (g.s.stage.total ?? task.total); t += 50) { g.tick(50); g.s.rating = 50; }
    assert.ok(taskOf(g)?.left < 0, name);
    assert.equal(JSON.stringify([g.s.stage.phase, g.s.stage.n, g.s.stage.log, g.s.stage.who, g.s.stage.step]), snap, name);
  }
  for (const act of ['quiz', 'magic', 'tower', 'juggle']) {
    const g = crew(4, 7, 'normal', false, ['guest', 'finale'], act);
    for (let i = 0; i < 3000 && !(taskOf(g) && g.s.stage.phase === 'show'); i++) { const st = g.s.stage; if (st?.phase === 'call') { g.move(st.who, { ...GUEST_OUT, yaw: 0 }); g.act(st.who, 'chair'); } g.tick(50); g.s.rating = 50; }
    const task = taskOf(g); assert.ok(task, `Studiogast ${act}`);
    const snap = JSON.stringify([g.s.stage.phase, g.s.stage.n, g.s.stage.log, g.s.stage.who, g.s.stage.step]);
    for (let t = 0; t < 3 * (g.s.stage.total ?? task.total); t += 50) { g.tick(50); g.s.rating = 50; }
    assert.ok(taskOf(g)?.left < 0, `Studiogast ${act}`);
    assert.equal(JSON.stringify([g.s.stage.phase, g.s.stage.n, g.s.stage.log, g.s.stage.who, g.s.stage.step]), snap, `Studiogast ${act}`);
  }
});

// Wer gerufen ist und mitten in der Überziehung geht, wird sofort ersetzt
const called = (kind, n) => {
  for (let seed = 1; seed <= 60; seed++) { const g = crew(n, seed * 31, 'normal', false, [kind, 'finale'], null, false, null, true); g.tick(50); if (g.s.stage?.phase === 'call') return g; }
  throw new Error(`kein Anruf: ${kind}`);
};
const overtime = (g) => { for (let t = 0; t < CALL + 20_000; t += 50) { g.tick(50); g.s.rating = 50; } };
test('Überziehen: ein gerufener Koch, der geht, wird binnen 100 ms ersetzt', () => {
  const g = crew(5, 7, 'normal', false, ['cooking', 'finale'], null, false, null, true); g.tick(50);
  const st = g.s.stage; assert.equal(st.phase, 'call');
  overtime(g); assert.ok(st.left < 0 && st.phase === 'call');
  g.leave(st.who); g.tick(50); g.tick(50);
  assert.ok(st.chef && st.phase === 'wait' && !st.who);
});
for (const [kind, phase] of [['shopping', 'offer'], ['weather', 'ask']]) {
  test(`Überziehen: ein gerufener ${kind === 'shopping' ? 'Verkäufer' : 'Wetterfrosch'}, der geht, wird binnen 100 ms ersetzt`, () => {
    const g = called(kind, 6), st = g.s.stage, who = st.who;
    overtime(g); assert.ok(st.left < 0 && st.phase === 'call' && st.who === who);
    g.leave(who); g.tick(50); g.tick(50);
    assert.ok(st.phase === phase && !st.who);
  });
}
test('Überziehen: ein gerufener Kandidat im Quiz, der geht, wird binnen 100 ms von Frau Krawuttke ersetzt', () => {
  const g = crew(4, 7, 'normal', false, ['quiz', 'finale'], null, false, null, true); g.tick(50);
  const st = g.s.stage; assert.equal(st.phase, 'call');
  overtime(g); assert.ok(st.left < 0 && st.phase === 'call');
  g.leave(st.who[0]); g.tick(50); g.tick(50);
  assert.ok(st.who[0] === 'lady' && st.ready[0] && st.phase === 'call' && g.s.lady?.desk === 0);
});
test('Überziehen: ein gerufener Reporter, der geht, wird binnen 100 ms von Frau Krawuttke ersetzt', () => {
  const g = called('outside', 4), st = g.s.stage, rep = st.rep;
  overtime(g); assert.ok(st.left < 0 && st.phase === 'call' && st.rep === rep);
  g.leave(rep); g.tick(50); g.tick(50);
  assert.ok(st.rep === 'lady' && st.phase === 'find');
});
test('Überziehen: ein gerufener Studiogast, der geht, wird binnen 100 ms von Frau Krawuttke ersetzt', () => {
  const g = crew(4, 7, 'normal', false, ['guest', 'finale'], 'quiz', false, null, true); g.tick(50);
  const st = g.s.stage; assert.equal(st.phase, 'call');
  overtime(g); assert.ok(st.left < 0 && st.phase === 'call');
  g.leave(st.who); g.tick(50); g.tick(50);
  assert.ok(st.phase === 'sub' && g.s.lady.from >= CALL);
});

// Schwierigkeit: Zeit und Länge je Stufe, Vorwarnung bei Niesen und Fluchen
const levelGame = (level) => crew(3, 7, level, false);
test('Stufen: die Zeitfaktoren sind 2 / 1,3 / 0,85, Aufgaben nehmen den Faktor ohne Zuschlag', () => {
  assert.equal(LEVELS.easy.time, 2); assert.equal(LEVELS.normal.time, 1.3); assert.equal(LEVELS.hard.time, 0.85);
  assert.equal(tuning(4, 'easy').task, 2); assert.equal(tuning(4, 'normal').task, 1.3); assert.equal(tuning(4, 'hard').task, 0.85);
  assert.ok(Math.abs(tuning(1, 'normal').time - 1.3 * 1.35) < 1e-9);
  assert.ok(Math.abs(tuning(2, 'normal').time - 1.3 * 1.1) < 1e-9);
  assert.ok(Math.abs(tuning(4, 'normal').time - 1.3) < 1e-9);
});
test('Stufen: steps wählt die Zahl je Stufe, eine weniger bei fewer, mindestens zwei', () => {
  const at = (level, fewer) => steps({ s: { difficulty: level } }, [3, 4, 5], fewer);
  assert.equal(at('easy'), 3); assert.equal(at('normal'), 4); assert.equal(at('hard'), 5);
  assert.equal(at('easy', true), 2); assert.equal(at('normal', true), 3); assert.equal(at('hard', true), 4);
  assert.equal(steps({ s: { difficulty: 'easy' } }, [2, 3, 4], true), 2);
});
test('Stufen: Niesen und Fluchen warnen länger auf leicht und gleich lang bleibt die Zeit', () => {
  for (const [type, warn] of [['sneeze', 2500], ['curse', 1500]]) {
    const factor = { easy: 2, normal: 1.3, hard: 1 };
    for (const level of Object.keys(factor)) {
      const g = levelGame(level); g.spawn(type); const [m] = g.s.mishaps;
      assert.equal(m.left, warn * factor[level], `${type} ${level}`);
    }
    const g = levelGame('easy'); g.spawn('sneeze'); const [m] = g.s.mishaps;
    go(g, 5100); assert.equal(m.phase, 'on'); assert.equal(m.total, 7000);
  }
});
test('Stufen: Niesen-Zeit bleibt auf jeder Stufe gleich', () => {
  for (const level of ['easy', 'normal', 'hard']) {
    const g = levelGame(level); g.spawn('sneeze'); const [m] = g.s.mishaps;
    go(g, MISHAPS.sneeze.warn * Math.max(1, LEVELS[level].time) + 100);
    assert.equal(m.phase, 'on', level); assert.equal(m.total, 7000, level);
  }
});
test('Stufen: Boss und Schlussapplaus bleiben auf jeder Stufe unverändert', () => {
  for (const level of ['easy', 'normal', 'hard']) {
    const g = levelGame(level); g.spawn('boss'); const [m] = g.s.mishaps;
    assert.equal(m.left, 4000, level);
    go(g, 4100); assert.equal(m.phase, 'on', level); assert.equal(m.total, 7500, level);
  }
});
test('Stufen: Rubriken werden mit der Stufe gestreckt, Einspieler und Vorspann nicht', () => {
  const ids = ['intro', 'cooking', 'change', 'finale'];
  const span = (level) => buildRundown(ids, 0, 4, level).map((g) => g.until - g.from);
  assert.deepEqual(span('normal'), [32_000, 65_000, 30_000, 48_000]);
  assert.deepEqual(span('easy'), [32_000, 65_000 * 1.2, 30_000 * 1.2, 48_000]);
  assert.deepEqual(span('hard'), [32_000, 65_000 * 0.95, 30_000 * 0.95, 48_000]);
  assert.deepEqual(buildRundown(ids, 0, 4), buildRundown(ids, 0, 4, 'normal'));
});
test('Stufen: die Sendung ist auf leicht am längsten und auf Primetime am kürzesten', () => {
  const plan = { count: 6, off: [], acts: [], pre: true };
  for (const n of [2, 4, 8]) assert.ok(minutes(plan, n, 'easy') >= minutes(plan, n, 'normal') && minutes(plan, n, 'normal') >= minutes(plan, n, 'hard'), `${n} Leute`);
});
test('Stufen: die Texte je Stufe', () => {
  assert.equal(LEVELS.easy.text, 'Viel Zeit, kurze Aufgaben'); assert.equal(LEVELS.normal.text, 'So ist es gedacht'); assert.equal(LEVELS.hard.text, 'Hektisch und gnadenlos');
});
