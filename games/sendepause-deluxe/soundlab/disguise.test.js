import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS, applause, asPerson, disguise, hasVoice } from './disguise.js';

const RATE = 24_000;
// Künstliche Testperson: Tonlage und Mundraum frei wählbar
function person(pitch, size = 1, seconds = 0.8) {
  const d = new Float32Array(RATE * seconds);
  for (let h = 1; h * pitch < 5000; h++) {
    const f = h * pitch, loud = [700, 1200, 2500].reduce((s, r) => s + Math.exp(-(((f - r * size) / 160) ** 2)), 0.02);
    for (let i = 0; i < d.length; i++) d[i] += Math.sin(2 * Math.PI * f * i / RATE + h) * loud * 0.1;
  }
  return d;
}
function pitchOf(d) {
  const at = Math.floor(d.length * 0.35), n = 1600, scores = [];
  for (let l = Math.floor(RATE / 520); l < RATE / 55; l++) { let xy = 0, xx = 0, yy = 0; for (let i = at; i < at + n; i++) { xy += d[i] * d[i + l]; xx += d[i] ** 2; yy += d[i + l] ** 2; } scores.push([l, xy / Math.sqrt(xx * yy)]); }
  const top = Math.max(...scores.map((s) => s[1])), i = scores.findIndex((s, k) => s[1] > top * 0.93 && s[1] >= (scores[k + 1]?.[1] ?? 0));
  return RATE / scores[i][0];
}

test('Natürlicher Filter: jede Person landet mindestens drei Halbtöne neben ihrer echten Tonlage', () => {
  for (const real of [95, 120, 140, 220, 250]) for (const who of ['host', 'guest', 'fan']) {
    const heard = pitchOf(disguise(person(real), RATE, who)), off = 12 * Math.log2(heard / real), miss = 12 * Math.log2(heard / CHARACTERS[who].pitch);
    assert.ok(Math.abs(off) > 3 && Math.abs(miss) < 8.5, `${real} Hz als ${who}: ${heard.toFixed(0)} Hz`);
  }
});
test('Die echte Tonlage ist weg: verschiedene Personen klingen gleich hoch', () => {
  for (const person1 of [95, 140, 220]) for (const who of ['host', 'guest']) {
    const heard = pitchOf(disguise(person(person1), RATE, who, 0, 'strong')), want = CHARACTERS[who].pitch;
    assert.ok(Math.abs(12 * Math.log2(heard / want)) < 1.5, `${person1} Hz als ${who}: ${heard.toFixed(0)} statt ${want} Hz`);
  }
});
test('Kein Rest des Originals im Ergebnis', () => {
  const d = person(131);
  for (const style of ['natural', 'strong']) for (const who of Object.keys(CHARACTERS)) {
    const out = disguise(d, RATE, who, 0, style);
    let best = 0;
    for (let lag = 0; lag < 600; lag++) { let xy = 0, xx = 0, yy = 0; for (let i = 0; i < d.length - 600; i++) { xy += d[i] * out[i + lag]; xx += d[i] ** 2; yy += out[i + lag] ** 2; } best = Math.max(best, Math.abs(xy) / Math.sqrt(xx * yy)); }
    assert.ok(best < 0.35, `${who} ${style}: Ähnlichkeit ${best.toFixed(2)}`);
    assert.ok(out.every(Number.isFinite) && out.some((x) => Math.abs(x) > 1e-4), `${who} klingt nicht`);
  }
});
test('Loop-Spuren: abwechselnd tief und hoch, Stimme wird von Klatschen unterschieden', () => {
  const d = person(140), low = pitchOf(asPerson(d, RATE, 0, 'strong')), high = pitchOf(asPerson(d, RATE, 1, 'strong'));
  assert.ok(low < 175 && high > 175, `${low} und ${high} Hz`);
  const claps = new Float32Array(RATE * 2);
  for (let at = 2000; at < claps.length - 3000; at += 9000) for (let i = 0; i < 2000; i++) claps[at + i] = (Math.random() * 2 - 1) * Math.exp(-i / 300);
  assert.equal(hasVoice(d, RATE), true);
  assert.equal(hasVoice(claps, RATE), false);
});
test('Natürlicher Filter bleibt nirgends hängen: Pausen zwischen Silben bleiben Pausen', () => {
  const d = new Float32Array(RATE * 4);
  for (let k = 0; k < 10; k++) d.set(person(80 + k * 7, 1, 0.2).map((x) => x + (Math.random() - 0.5) * 0.02), Math.floor(k * 0.4 * RATE));
  const out = disguise(d, RATE, 'host'), loud = (x, s) => Math.sqrt(x.subarray(s * RATE, (s + 0.08) * RATE).reduce((a, b) => a + b * b, 0));
  for (let k = 0; k < 10; k++) assert.ok(loud(out, k * 0.4 + 0.28) < loud(out, k * 0.4 + 0.06) * 0.2, `Silbe ${k + 1}`);
});
test('Sehr tiefe Stimmen und Rauschen ergeben gültige Werte, ungefiltert bleibt alles gleich', () => {
  const low = person(66).map((x, i) => x * (i % 7000 < 5000) + (Math.random() - 0.5) * 0.05);
  for (const style of ['natural', 'strong', 'none']) assert.ok(disguise(low, RATE, 'host', 0, style).every(Number.isFinite), style);
  assert.deepEqual(disguise(low, RATE, 'crowd', 0, 'none'), low);
});
test('Stille bleibt still, Applaus behält die Länge', () => {
  assert.ok(disguise(new Float32Array(RATE), RATE, 'host').every((x) => Math.abs(x) < 1e-6));
  assert.equal(applause(person(100), RATE).length, person(100).length);
});
