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
  for (let i = 0; i < 8; i++) assert.ok(table.easy[i].rating > table.normal[i].rating && table.normal[i].rating > table.hard[i].rating);
  assert.equal(simulate(3, 'easy', 0, 5).survived, 0);
  // Zwei Rubriken: die mittlere Länge liegt nahe an der Schätzung von minutes()
  for (const [level, row] of Object.entries(table)) row.forEach((r, i) => { const want = minutes(PLAN, i + 1, level); assert.ok(Math.abs(r.minutes - want) <= 0.35 * want, `${level} mit ${i + 1} Leuten: ${r.minutes.toFixed(1)} statt ${want}`); });
});
