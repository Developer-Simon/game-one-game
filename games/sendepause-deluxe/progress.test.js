import test from 'node:test';
import assert from 'node:assert/strict';
import * as p from './progress.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const some = { ...p.fresh(), points: 375, seen: ['cooking', 'goat'], shows: 3, grades: [{ grade: '2+', level: 'easy' }] };

test('Level: 50, dann 150, dann je 25 mehr', () => {
  assert.deepEqual([0, 49, 50, 199, 200, 375].map((x) => p.levelOf(x).level), [1, 1, 2, 2, 3, 4]);
});

test('Punkte: je Rubrik, mal Note, mal Stufe', () => {
  assert.equal(p.earned({ rubrics: 2, grade: '6', level: 'easy' }), 50);
  assert.equal(p.earned({ rubrics: 2, grade: '1-', level: 'hard' }), 260);
  assert.equal(p.earned({ rubrics: 0, grade: '5', level: 'easy' }), 0);
});

test('auch die schlechteste Crew erreicht Level 10', () => {
  let state = p.fresh(), shows = 0;
  while (p.levelOf(state.points).level < 10 && shows < 100) { state = p.gain(state, { rubrics: 2, grade: '6', level: 'easy', met: [] }).progress; shows++; }
  assert.equal(p.levelOf(state.points).level, 10);
});

test('gain nennt das Neue und merkt sich, was vorkam', () => {
  const r = p.gain(p.fresh(), { rubrics: 2, grade: '3', level: 'easy', met: ['cooking', 'unsinn'] });
  assert.equal(r.gain.points, 130);
  assert.deepEqual([r.gain.before.level, r.gain.after.level], [1, 2]);
  assert.deepEqual(r.gain.unlocked, ['clip', 'prop']);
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
  assert.equal(p.suggestComplexity([{ name: 'Simon', level: 14 }], 14).value, 10);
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
