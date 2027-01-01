import test from 'node:test';
import assert from 'node:assert/strict';
import { grade, review } from './review.js';
import { awards } from './awards.js';
import { path } from './paper.js';

// Ein Protokoll von Hand: solved/open Aufgaben, Pannen, Luft in Anteilen, Verspätung in ms
const log = (o = {}) => {
  const time = o.time ?? 120_000;
  const task = (outcome, segment = 'quiz', extra = {}) => ({ area: 'stage', segment, name: 'Aufgabe', from: 0, dur: 1000, late: 0, slips: 0, outcome, by: [], ...extra });
  const tasks = [
    ...Array.from({ length: o.solved ?? 0 }, (_, i) => task('solved', i % 2 ? 'cooking' : 'quiz')),
    ...Array.from({ length: o.open ?? 0 }, () => task('open')),
    ...(o.slips ? [task('open', 'quiz', { dur: 0, slips: o.slips })] : []), // Fehler ohne Schritt
    ...(o.tasks ?? []),
  ];
  const mishaps = [
    ...Array.from({ length: o.mishapsSolved ?? 0 }, () => ({ type: 'camera', from: 0, dur: 1000, late: 0, outcome: 'solved', by: [] })),
    ...Array.from({ length: o.mishapsOpen ?? 0 }, () => ({ type: 'camera', from: 0, dur: 1000, late: 0, outcome: 'open', by: [] })),
  ];
  return {
    time, tasks, mishaps,
    air: { clean: (o.clean ?? 1) * time, total: time },
    late: o.late ?? 0,
    breaks: o.breaks ?? [],
    samples: o.samples ?? [],
    moments: o.moments ?? [],
    people: {},
  };
};
const opts = { level: 'normal', rating: 50, master: 'Quizmeister: P1 mit 1' };

test('Note: Bänder und Plus und Minus', () => {
  assert.deepEqual([1, 0.95, 0.9, 0.89, 0.82, 0.75, 0.6, 0.45, 0.25, 0.24, 0].map(grade),
    ['1+', '1', '1-', '2+', '2', '2-', '3-', '4-', '5-', '6', '6']);
});

test('Auswertung: alles gelöst ist eine 1, nichts gelöst eine 6', () => {
  assert.match(review(log({ solved: 10, mishapsSolved: 5, clean: 1 }), opts).grade, /^1/);
  assert.equal(review(log({ open: 10, mishapsOpen: 5, clean: 0, late: 1 }), opts).grade, '6');
});

test('Auswertung: gleiches Ende, mehr frühe Fehler, andere Note', () => {
  assert.notEqual(review(log({ solved: 10, slips: 0 }), opts).grade, review(log({ solved: 10, slips: 12 }), opts).grade);
});

test('Auswertung: bei 0 Prozent höchstens eine 5', () => {
  const n = review(log({ solved: 10, mishapsSolved: 5, clean: 1 }), { ...opts, rating: 0 });
  assert.equal(n.grade, '5'); assert.match(n.title, /SENDEPAUSE/);
});

test('Auswertung: ohne Pannen drei Bereiche, Note aus 35/20/20', () => {
  const n = review(log({ solved: 10, clean: 0.5 }), opts);
  assert.equal(n.areas.length, 3);
  assert.equal(n.grade, grade((35 * 1 + 20 * 0.5 + 20 * 1) / 75));
});

test('Auswertung: Sendung ohne Zeit gibt keine NaN und eine Note', () => {
  const n = review(log({ time: 0 }), opts);
  assert.equal(typeof n.grade, 'string'); assert.ok(!JSON.stringify(n).includes('NaN'));
});

test('Auswertung: Kurve hat höchstens 120 Punkte', () => {
  const samples = Array.from({ length: 600 }, (_, i) => i % 100);
  assert.ok(review(log({ time: 1_200_000, samples }), opts).curve.length <= 120);
});

test('Auswertung: acht Momente werden auf fünf gekürzt, in Zeitfolge', () => {
  const moments = Array.from({ length: 8 }, (_, i) => ({ t: 20_000 + i * 15_000, label: 'Kochen', review: 'Satz ' + i }));
  const xs = review(log({ time: 200_000, moments }), opts).moments.map((m) => m.x);
  assert.equal(xs.length, 5); assert.deepEqual(xs, [...xs].sort((a, b) => a - b));
});

test('Auswertung: Durchschnitt aus den Proben, sonst die Quote', () => {
  assert.equal(review(log({ samples: [40, 60] }), opts).average, 50);
  assert.equal(review(log(), { ...opts, rating: 70 }).average, 70);
});

test('Auswertung: Eintrag mit dur 0 ist kein Schritt, aber seine Fehler zählen', () => {
  const n = review(log({ solved: 10, slips: 4 }), opts);
  // 10 Schritte, 10 gelöst, 4 Fehler: 10 - 1 = 9 von 10
  assert.equal(n.areas.find((a) => a.id === 'segments').grade, grade(0.9));
});

test('Auswertung: Rubriken-Detail zeigt Name und Note je Rubrik', () => {
  // Quiz: 5 Schritte, 12 Fehler. Kochen: 5 Schritte, gelöst.
  const n = review(log({ solved: 10, slips: 12 }), opts);
  assert.deepEqual(n.segments, [{ name: 'Quiz', grade: '5+' }, { name: 'Kochen', grade: '1+' }]);
  assert.equal(n.areas.find((a) => a.id === 'segments').detail, 'Quiz 5+, Kochen 1+');
});

// Preise: Personen mit Name, Ziegen und Flüche als Pannen mit by
const people = (ids) => Object.fromEntries(ids.map((id) => [id, { name: id.toUpperCase(), pushed: 0, onAir: 0, laughs: 0, cuts: [] }]));
const mishap = (type, by) => ({ type, from: 0, dur: 1000, late: 0, outcome: 'solved', by });

test('Preise: Spitzenreiter bekommt seinen Titel, die Zahlen zählen je Person', () => {
  const data = { tasks: [], people: people(['a', 'b']), mishaps: [mishap('goat', ['a']), mishap('goat', ['a']), mishap('goat', ['a']), mishap('goat', ['b']), mishap('curse', ['b']), mishap('curse', ['b'])] };
  const out = awards(data);
  assert.equal(out.find((a) => a.name === 'A').title, 'Ziegenflüsterer');
  assert.equal(out.find((a) => a.name === 'B').title, 'Stimme der Zensur');
});

test('Preise: jeder bekommt genau einen Titel, alle verschieden, auch ohne Werte', () => {
  for (let n = 1; n <= 8; n++) {
    const out = awards({ tasks: [], mishaps: [], people: people(Array.from({ length: n }, (_, i) => 'p' + i)) });
    assert.equal(out.length, n);
    assert.ok(out.every((a) => a.title));
    assert.equal(new Set(out.map((a) => a.title)).size, n);
  }
});

test('Preise: wer gegangen ist, steht trotzdem in der Liste', () => {
  const out = awards({ tasks: [], mishaps: [mishap('goat', ['gone'])], people: people(['gone', 'a']) });
  assert.equal(out.find((a) => a.name === 'GONE').title, 'Ziegenflüsterer');
  assert.equal(out.length, 2);
});

test('Preise: Schnellster Finger ab drei Schnitten, der schnellere gewinnt', () => {
  const pp = people(['a', 'b']);
  pp.a.cuts = [1000, 1000, 1000]; pp.b.cuts = [2000, 2000, 2000];
  assert.equal(awards({ tasks: [], mishaps: [], people: pp }).find((a) => a.name === 'A').title, 'Schnellster Finger der Regie');
  pp.a.cuts = [1000, 1000];
  assert.notEqual(awards({ tasks: [], mishaps: [], people: pp }).find((a) => a.name === 'A').title, 'Schnellster Finger der Regie');
});

test('Preise: die Auswertung füllt awards', () => {
  assert.equal(review({ ...log(), people: people(['a']) }, opts).awards.length, 1);
});

test('Kurve: leer gibt leeren Pfad, ein Punkt eine flache Linie, sonst von 0 bis 100 %', () => {
  assert.equal(path([], 600, 160), '');
  assert.equal(path([50], 600, 160), 'M0 80L600 80');
  assert.equal(path([0, 100], 600, 160), 'M0 160L600 0');
});
