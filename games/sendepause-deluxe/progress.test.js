import test from 'node:test';
import assert from 'node:assert/strict';
import * as p from './progress.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const some = { ...p.fresh(), points: 375, seen: ['goat', 'cooking'], shows: 3, grades: [{ grade: '2+', level: 'easy' }] };

test('Level: 50, dann 150, dann je 25 mehr', () => {
  assert.deepEqual([0, 49, 50, 199, 200, 375].map((x) => p.levelOf(x).level), [1, 1, 2, 2, 3, 4]);
});

test('Punkte: je Rubrik, jede weitere zählt weniger, mal Note, mal Stufe', () => {
  assert.equal(p.earned({ rubrics: 1, grade: '4', level: 'easy' }), 50);
  assert.equal(p.earned({ rubrics: 2, grade: '6', level: 'easy' }), 42);
  assert.equal(p.earned({ rubrics: 2, grade: '1-', level: 'hard' }), 219);
  assert.equal(p.earned({ rubrics: 6, grade: '4', level: 'easy' }), 192);
  assert.equal(p.earned({ rubrics: 12, grade: '4', level: 'easy' }), 322);
  assert.equal(p.earned({ rubrics: 0, grade: '5', level: 'easy' }), 0);
});

test('auch die schlechteste Crew erreicht Level 10', () => {
  let state = p.fresh(), shows = 0;
  while (p.levelOf(state.points).level < 10 && shows < 100) { state = p.gain(state, { rubrics: 2, grade: '6', level: 'easy', met: [] }).progress; shows++; }
  assert.equal(p.levelOf(state.points).level, 10);
});

test('Ohne eine 1 wächst die Grenze mit der Länge der Sendung', () => {
  assert.deepEqual([0, 1, 2, 7, 12].map((n) => +p.cap(n).toFixed(2)), [0.8, 0.8, 0.8, 1.4, 2]);
  const at = (points, grade, rubrics) => p.gain({ ...p.fresh(), points }, { rubrics, grade, level: 'hard', met: [] }).gain;
  assert.deepEqual([1, 2, 6, 12].map((n) => at(0, '2+', n).points), [40, 40, 64, 100]);
  assert.deepEqual([1, 2, 6, 12].map((n) => at(0, '1-', n).points), [130, 219, 498, 838]);
  assert.equal(at(200, '2', 12).points, 350); // Level 3 → 4 kostet 175
  assert.deepEqual(at(0, '1', 12).unlocked.slice(0, 2), ['cooking', 'clip']);
});

test('Länge: je Level eine Rubrik mehr, ab Level 11 alle zwölf', () => {
  assert.deepEqual([1, 2, 5, 10, 11, 30].map(p.maxRubrics), [2, 3, 6, 11, 12, 12]);
});

test('Erst Frau Krawuttke, dann Kochen, Teleshopping, dann Wetter, die Auftritte zuletzt', () => {
  assert.deepEqual(['guest', 'cooking', 'prop', 'shopping', 'weather', 'act:quiz'].map((k) => p.UNLOCKS[k]), [1, 2, 3, 4, 5, 7]);
});

test('Der Außenreporter kommt vor dem Jonglieren', () => {
  assert.ok(p.UNLOCKS.outside < p.UNLOCKS['act:juggle']);
});

test('gain nennt das Neue und merkt sich, was vorkam', () => {
  const r = p.gain(p.fresh(), { rubrics: 2, grade: '3', level: 'easy', met: ['cooking', 'unsinn'] });
  assert.equal(r.gain.points, 40);
  assert.deepEqual([r.gain.before.level, r.gain.after.level], [1, 1]);
  assert.deepEqual(r.progress.seen, ['cooking']);
  assert.equal(r.progress.shows, 1);
});

test('Profil: Unsinn gilt als Level 1', () => {
  for (const x of [null, undefined, 7, { level: -3 }, { level: '9', seen: 'alles' }]) assert.deepEqual(p.cleanProfile(x), { level: 1, seen: [] });
  assert.deepEqual(p.cleanProfile({ level: 4, seen: ['goat', '<img>'] }), { level: 4, seen: ['goat'] });
});

test('Vorschlag für die Komplexität', () => {
  const crew = [{ name: 'Simon', level: 7 }, { name: 'Anna', level: 5 }, { name: 'Max', level: 3 }];
  assert.deepEqual(p.suggestComplexity(crew, 7), { value: 4, reason: 'weil Max auf Level 3 ist' });
  assert.equal(p.suggestComplexity([{ name: 'Simon', level: 7 }], 7).value, 7);
  assert.equal(p.suggestComplexity([{ name: 'Simon', level: 14 }], 14).value, 11);
});

test('Vorschlag für die Stufe', () => {
  const g = (grade, level = 'normal') => ({ grade, level });
  assert.equal(p.suggestStufe([g('2-'), g('1')]).level, 'hard');
  assert.equal(p.suggestStufe([g('5'), g('6')]).level, 'easy');
  for (const list of [[], [g('1')], [g('1'), g('3')], [g('1', 'easy'), g('1')], [g('1', 'hard'), g('1', 'hard')]]) assert.equal(p.suggestStufe(list), null);
});

test('Sichern und Wiederherstellen ergibt denselben Stand', () => {
  assert.deepEqual(p.parse(p.serialize(some)).progress, some);
  const store = memory();
  assert.ok(p.save(some, store));
  assert.deepEqual(p.load(store), some);
});

test('veränderte, leere und fremde Dateien werden abgelehnt', () => {
  assert.equal(p.parse(p.serialize(some).replace('375', '999')).error, 'sum');
  assert.equal(p.parse('').error, 'json');
  assert.equal(p.parse('{"type":"game-one-character"}').error, 'type');
  assert.equal(p.parse('x'.repeat(p.MAX_FILE + 1)).error, 'size');
});

test('ohne oder mit kaputtem Speicher geht es bei Level 1 los', () => {
  const broken = { getItem() { throw new Error('nein'); }, setItem() { throw new Error('nein'); } };
  assert.deepEqual(p.load(broken), p.fresh());
  assert.equal(p.save(some, broken), false);
  assert.deepEqual(p.load(memory()), p.fresh());
});

test('Im Bild ab 3, der Moderator-Ausfall ab 7', () => {
  assert.equal(p.UNLOCKS.spot, 3);
  assert.equal(p.UNLOCKS.standin, 7);
});

test('Je Level höchstens eine Rubrik oder ein Auftritt', () => {
  const levels = ['guest', 'cooking', 'shopping', 'weather', 'quiz', 'outside', 'act:quiz', 'act:tower', 'act:magic', 'act:juggle'].map((k) => p.UNLOCKS[k]);
  assert.equal(new Set(levels).size, levels.length);
  assert.equal(Math.max(...levels), p.MAX_LEVEL);
});
