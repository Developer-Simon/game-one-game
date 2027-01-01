import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from './mishaps.js';
import { minutes, PLAN } from './rundown.js';
import { simulate } from './testcrew.js';

test('Balance: jede Crewgröße hat es ähnlich schwer, jede Stufe ist spürbar', () => {
  const table = {};
  for (const level of Object.keys(LEVELS)) table[level] = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => simulate(n, level, 0.8));
  for (const [level, row] of Object.entries(table)) console.log(level.padEnd(7), row.map((r, i) => `${i + 1}: ${Math.round(r.survived * 100)}%/${Math.round(r.rating)}/${Math.round(r.events)}/${r.minutes.toFixed(1)}min/${r.breaks.toFixed(1)}`).join('  '));
  const normal = table.normal.slice(1).map((r) => r.rating);
  assert.ok(Math.max(...normal) - Math.min(...normal) < 25, 'Quote schwankt zu stark mit der Spielerzahl');
  for (let i = 0; i < 8; i++) assert.ok(table.easy[i].average > table.normal[i].average && table.normal[i].average > table.hard[i].average);
  assert.equal(simulate(3, 'easy', 0, 5).survived, 0);
  // Zwei Rubriken: die mittlere Länge liegt nahe an der Schätzung von minutes()
  for (const [level, row] of Object.entries(table)) row.forEach((r, i) => { const want = minutes(PLAN, i + 1, level); assert.ok(Math.abs(r.minutes - want) <= 0.35 * want, `${level} mit ${i + 1} Leuten: ${r.minutes.toFixed(1)} statt ${want}`); });
});

// Zielbild: Wer alles richtig macht, liegt oben, wer die Hälfte schafft, liegt tief. Je Stufe und Fähigkeit ein Bereich
const TARGET = {
  1: { easy: (a) => a > 80, normal: (a) => a > 75, hard: (a) => a > 70 },
  0.8: { easy: (a) => a >= 60 && a <= 70, normal: (a) => a >= 50 && a <= 60, hard: (a) => a >= 40 && a <= 50 },
  0.5: { easy: (a) => a < 45, normal: (a) => a < 35, hard: (a) => a < 25 },
};
test('Balance: Zielbild je Spielerzahl 2 bis 8, je Stufe und Fähigkeit', () => {
  const misses = [];
  for (const skill of [1, 0.8, 0.5]) for (const level of ['easy', 'normal', 'hard']) {
    const cells = [2, 3, 4, 5, 6, 7, 8].map((n) => ({ n, ...simulate(n, level, skill, 20) }));
    console.log(`${String(skill).padEnd(4)} ${level.padEnd(7)}`, cells.map((r) => `${r.n}: ${Math.round(r.average)}/${r.grade}/${Math.round(r.survived * 100)}%`).join('  '));
    for (const r of cells) {
      const ok = skill === 1 ? TARGET[1][level](r.average) && r.grade?.startsWith('1')
        : skill === 0.5 && level === 'hard' ? TARGET[0.5].hard(r.average) || r.survived < 0.5
        : TARGET[skill][level](r.average);
      if (!ok) misses.push(`Fähigkeit ${skill}, ${level}, ${r.n} Leute: Schnitt ${Math.round(r.average)}, Note ${r.grade}, überlebt ${Math.round(r.survived * 100)} %`);
    }
  }
  assert.deepEqual(misses, []);
});
