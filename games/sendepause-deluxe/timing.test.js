import test from 'node:test';
import { EMOTES } from '../../core/gestures/emotes.js';
import assert from 'node:assert/strict';
import { crew, unbound } from './testcrew.js';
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
const overtime = (g) => { for (let t = 0; t < CALL * TASK.normal + 20_000; t += 50) { g.tick(50); g.s.rating = 50; } };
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
  assert.ok(st.phase === 'sub' && g.s.lady.from >= Math.round(CALL * TASK.normal));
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

// Aufgaben nach Stufe: Schritte und Zeit. Wenig Leute bekommen einen Schritt weniger, aber dafür mehr Zeit (fewer)
const TASK = { easy: 2, normal: 1.3, hard: 0.85 };
const LEVEL_ORDER = ['easy', 'normal', 'hard'];
// Rubrik, fewer ab so vielen Leuten, Schritte leicht/normal/schwer, Zeit ohne/mit fewer, kleine und große Crew
const TABLE = [
  ['shopping', 2, [2, 3, 4], 17_000, 25_000, 2, 5],
  ['weather', 2, [2, 3, 4], 16_000, 25_000, 2, 5],
  ['quiz', 3, [2, 3, 4], 15_000, 21_000, 3, 5],
  ['magic', 4, [2, 3, 4], 16_000, 24_000, 3, 5],
];
// Öffnet eine Aufgabe und liefert ihre Stufe; Gäste im Kreuzverhör und Zaubertrick setzen sich erst
const open = (kind, n, level) => {
  const act = ['quiz', 'magic', 'tower', 'juggle'].includes(kind) ? kind : null;
  const g = crew(n, 7, level, false, act ? ['guest', 'finale'] : [kind, 'finale'], act, false, null, true);
  for (let i = 0; i < 3000 && g.s.stage?.kind !== (act ? 'guest' : kind); i++) g.tick(50);
  for (let i = 0; i < 200 && g.s.stage?.phase === 'call'; i++) { g.move(g.s.stage.who, { ...GUEST_OUT, yaw: 0 }); g.act(g.s.stage.who, 'chair'); g.tick(50); }
  return g.s.stage;
};
test('Stufen Aufgaben: der Koch mit vier Leuten hat 28 000 / 18 200 / 11 900 ms und 3 / 4 / 5 Schritte', () => {
  const cook = (level) => open('cooking', 4, level);
  assert.deepEqual(LEVEL_ORDER.map((level) => cook(level).time), [28_000, 18_200, 11_900]);
  assert.deepEqual(LEVEL_ORDER.map((level) => cook(level).recipe.length), [3, 4, 5]);
});
test('Stufen Aufgaben: der Koch mit zwei und fünf Leuten hat 14 000 und 11 000 ms Grundzeit', () => {
  for (const level of LEVEL_ORDER) {
    assert.equal(open('cooking', 2, level).time, Math.round(14_000 * TASK[level]), `zwei ${level}`);
    assert.equal(open('cooking', 5, level).time, Math.round(11_000 * TASK[level]), `fünf ${level}`);
  }
});
test('Stufen Aufgaben: Teleshopping, Wetter, Kreuzverhör und Zaubertrick nach Tabelle', () => {
  for (const [kind, fewerMax, [easy, normal, hard], base, fewerBase, small, large] of TABLE) {
    LEVEL_ORDER.forEach((level, i) => {
      const steps = [easy, normal, hard][i];
      for (const n of [small, large]) {
        const fewer = n <= fewerMax, st = open(kind, n, level), where = `${kind} ${level} ${n} Leute`;
        assert.equal(st.count, fewer ? Math.max(2, steps - 1) : steps, `Schritte ${where}`);
        assert.equal(st.total, Math.round((fewer ? fewerBase : base) * TASK[level]), `Zeit ${where}`);
      }
    });
  }
});
// Öffnet das Quiz mit Kandidaten, das ist die Rubrik Quiz und nicht das Kreuzverhör
const openContest = (n, level) => {
  const g = crew(n, 7, level, false, ['quiz', 'finale']);
  for (let i = 0; i < 3000 && g.s.stage?.kind !== 'contest'; i++) g.tick(50);
  return g.s.stage;
};
test('Stufen Aufgaben: das Quiz mit Kandidaten hat 2 / 3 / 4 Fragen und 14 000 oder 21 000 ms', () => {
  LEVEL_ORDER.forEach((level, i) => {
    for (const [n, fewer] of [[2, true], [5, false]]) {
      const st = openContest(n, level), where = `Quiz ${level} ${n} Leute`;
      assert.equal(st.count, fewer ? Math.max(2, [2, 3, 4][i] - 1) : [2, 3, 4][i], `Fragen ${where}`);
      assert.equal(st.time, Math.round((fewer ? 21_000 : 14_000) * TASK[level]), `Zeit ${where}`);
    }
  });
});
test('Stufen Aufgaben: Turm und Jonglieren haben 3 / 4 / 4 Stück und 45 000 ms Grundzeit', () => {
  for (const kind of ['tower', 'juggle']) {
    LEVEL_ORDER.forEach((level, i) => {
      for (const n of [3, 5]) {
        const st = open(kind, n, level), where = `${kind} ${level} ${n} Leute`;
        assert.equal(st.goal, [3, 4, 4][i], `Stücke ${where}`);
        if (kind === 'tower') assert.equal(st.order.length, [3, 4, 4][i], `Reihenfolge ${where}`);
        assert.equal(st.total, Math.round(45_000 * TASK[level]), `Zeit ${where}`);
      }
    });
  }
});
test('Stufen Aufgaben: der Außenreporter hat 2 / 3 / 3 Interviews und 26 000 ms Anrufzeit', () => {
  LEVEL_ORDER.forEach((level, i) => {
    for (const n of [2, 5]) {
      const g = crew(n, 7, level, false, ['outside', 'finale']);
      for (let k = 0; k < 3000 && g.s.stage?.kind !== 'outside'; k++) g.tick(50);
      const st = g.s.stage, where = `Außenreporter ${level} ${n} Leute`;
      assert.equal(st.rounds, [2, 3, 3][i], `Interviews ${where}`);
      assert.equal(st.total, Math.round(26_000 * TASK[level]), `Anrufzeit ${where}`);
    }
  });
});

// Werbepause: Eine Crew ohne jede Aktion verliert die Quote, eine Crew, die nur Pausen ruft, kommt trotzdem ans Ende
const MIN15 = 15 * 60_000, MIN60 = 60 * 60_000;
test('Werbepause: eine Crew ohne Aktion verliert auf jeder Stufe und mit 1, 4 und 8 Leuten binnen 15 Minuten die ganze Quote', () => {
  for (const level of ['easy', 'normal', 'hard']) for (const n of [1, 4, 8]) {
    const g = crew(n, 7, level);
    for (let t = 0; g.s.phase === 'running' && g.s.rating > 0 && g.s.t < MIN15; t += 100) g.tick(100);
    assert.ok(g.s.rating <= 0, `${level} mit ${n} Leuten`);
  }
});
test('Werbepause: eine Crew, die nur Pausen ruft und mit Daumen hoch beendet, endet durch das Finale oder bei null', () => {
  for (const level of ['easy', 'normal', 'hard']) for (const n of [1, 4, 8]) {
    const g = crew(n, 7, level), thumbs = EMOTES.findIndex((e) => e.id === 'thumbs');
    let since = null, said = new Set();
    for (let t = 0; g.s.phase === 'running' && g.s.t < MIN60; t += 100) {
      g.tick(100);
      if (!g.s.ad) { since = null; said = new Set(); const q = unbound(g)[0]; if (q) g.act(q.id, 'adbreak'); continue; }
      since = since ?? g.s.t;
      if (g.s.t - since >= 10_000) for (const q of unbound(g)) if (!said.has(q.id)) { said.add(q.id); g.act(q.id, 'emote', thumbs); }
    }
    assert.equal(g.s.phase, 'over', `${level} mit ${n} Leuten`);
  }
});
