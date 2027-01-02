import test from 'node:test';
import { readFileSync } from 'node:fs';
import { DARK, EXPLAIN } from './rehearsal.js';
import assert from 'node:assert/strict';
import { createGame } from './rules.js';
import { brew, dish, perform, priceOf, propOf, report, rng, whisper } from './testcrew.js';
import { needs } from './cooking.js';
import { ACTS } from './guest.js';
import { chefOf, CROWD_SEATED, CURTAIN, DEPOT, DESKS } from './layout.js';
import { arrive, freshHost } from './host.js';
import { EMOTES } from '../../core/gestures/emotes.js';

const THUMBS = EMOTES.findIndex((e) => e.id === 'thumbs');
const start = (id, n = 4, seen = []) => {
  const g = createGame(rng(2), { pre: true, events: false, rundown: ['intro', id, 'finale'] });
  for (let i = 0; i < n; i++) g.join('p' + i, 'P' + i, { level: 11, seen: ['basics', ...seen] });
  g.setComplexity(11); g.start();
  return g;
};
const until = (g, cond, ms = 120_000) => { for (let t = 0; t < ms && !cond(); t += 100) g.tick(100); assert.ok(cond()); };
const skip = (g) => g.s.players.forEach((p) => g.act(p.id, 'emote', THUMBS));
const RUBRICS = ['cooking', 'shopping', 'weather', 'quiz', 'outside', 'guest'];
const solveCooking = (g) => { const p = g.s.players.find((q) => q.id !== g.s.stage.who); dish(g, p, needs(g.s.stage)); };

for (const id of RUBRICS) test(`Probe ${id}: wartet ohne Uhr und Kosten, lässt sich überspringen, danach frischer Start`, () => {
  const g = start(id), real = JSON.stringify(g.s.rundown.map((x) => [x.id, x.from, x.until]));
  until(g, () => g.s.pre?.probe?.step === 'try');
  assert.equal(g.s.stage.kind, id === 'quiz' ? 'contest' : id);
  const hand = g.s.players.find((p) => ![g.s.stage.who].flat().includes(p.id));
  g.act(hand.id, 'tool0'); assert.equal(hand.item, 'can');
  for (let i = 0; i < 1200; i++) g.tick(100);
  assert.equal(g.s.pre.probe.step, 'try');
  assert.equal(g.s.rating, 50);
  assert.deepEqual(g.s.mishaps, []);
  skip(g);
  until(g, () => !g.s.pre);
  assert.equal(g.s.stage?.kind ?? null, null);
  assert.ok(g.s.t < 200);
  assert.equal(JSON.stringify(g.s.rundown.map((x) => [x.id, x.from, x.until])), real);
  assert.ok(g.s.players.every((p) => p.item === null));
});

for (const n of [1, 4]) test(`Probe Kochen mit ${n}: ein richtiger Schritt beendet sie`, () => {
  const g = start('cooking', n);
  until(g, () => g.s.pre?.probe?.step === 'try');
  const st = () => g.s.stage;
  if (st().phase === 'call') { g.move(st().who, { ...st().spot, yaw: 0 }); g.act(st().who, 'mark'); }
  until(g, () => st().phase === 'step' && !st().alone);
  solveCooking(g); // Zutat bringen oder rühren, wie dish() in testcrew.js
  until(g, () => g.s.pre?.probe?.step !== 'try', 5000);
});

test('geht jemand, auch der Gerufene, beginnt die Sendung trotzdem', () => {
  const g = start('cooking', 4);
  until(g, () => g.s.pre?.probe?.step === 'try');
  g.leave(g.s.stage.who);
  for (let i = 0; i < 100; i++) g.tick(100);
  skip(g);
  until(g, () => !g.s.pre);
});

test('ohne Vorlauf wird trotzdem geprobt, danach läuft nur der Countdown', () => {
  const g = createGame(rng(2), { pre: true, events: false, rundown: ['intro', 'cooking', 'finale'] });
  g.join('a', 'A', { level: 11, seen: ['basics'] }); g.setPlan({ count: 2, off: [], acts: [], pre: false }); g.start();
  until(g, () => g.s.pre?.probe);
  skip(g);
  until(g, () => !g.s.pre, 8000);
});

// Die Crew spielt die Züge, bis die Probe den Schritt schafft. Höchstens zehn Sekunden Spielzeit
const probe = (g) => g.s.pre?.probe;
// Gelöst heißt: genau diese Probe geht auf „dark“, nicht nur weg von „try“ (ein Neustart fiele sonst auch durch)
const leaves = (g, move = () => {}, budget = 10_000) => {
  const t0 = g.s.t, now = probe(g);
  assert.equal(now.step, 'try');
  while (now.step === 'try' && g.s.t - t0 < budget) { move(); g.tick(100); }
  assert.equal(now.step, 'dark', 'die Probe ist nicht in zehn Sekunden gelöst');
  until(g, () => !g.s.pre);
};
const sitDesks = (g) => g.s.stage.who.forEach((id, k) => {
  if (id === 'lady' || !g.s.players.some((q) => q.id === id)) return;
  g.move(id, { ...DESKS[k], yaw: Math.PI }); g.act(id, 'desk');
});

test('Grundlagen: Kamera, Pegel und Hebel', () => {
  const g = createGame(rng(2), { pre: true, events: false, rundown: ['intro', 'finale'] });
  for (let i = 0; i < 4; i++) g.join('p' + i, 'P' + i, { level: 11, seen: [] });
  g.setComplexity(11); g.start();
  until(g, () => probe(g)?.step === 'try');
  assert.equal(probe(g).id, 'basics');
  const p = g.s.players[0];
  g.act(p.id, 'cut1'); g.act(p.id, 'quieter'); g.act(p.id, 'quieter'); g.act(p.id, 'lever');
  leaves(g);
});

test('Einkauf: Produkt, Hand an den Moderator, richtiger Preis', () => {
  const g = start('shopping');
  until(g, () => probe(g)?.step === 'try');
  const p = g.s.players[0], want = g.s.stage.want;
  g.act(p.id, propOf(want)); g.act(p.id, 'host'); g.act(p.id, priceOf(g));
  leaves(g);
});

test('ein Fehler in der Probe kostet nichts und die Probe läuft weiter', () => {
  const g = start('shopping');
  until(g, () => probe(g)?.step === 'try');
  const p = g.s.players[0], want = g.s.stage.want;
  g.act(p.id, propOf(want)); g.act(p.id, 'host'); g.act(p.id, priceOf(g, false));
  for (let i = 0; i < 20; i++) g.tick(100);
  assert.equal(g.s.rating, 50);
  assert.equal(probe(g).step, 'try');
});

test('Wetter: die verlangten Effekte, danach ist die Probe geschafft', () => {
  const g = start('weather');
  until(g, () => probe(g)?.step === 'try');
  const p = g.s.players[0];
  brew(g, p, g.s.stage.needs);
  leaves(g);
});

test('Quiz: beide Kandidaten am Pult, das richtige Zeichen', () => {
  const g = start('quiz');
  until(g, () => probe(g)?.step === 'try');
  const p = g.s.players.find((q) => !g.s.stage.who.includes(q.id));
  leaves(g, () => { sitDesks(g); whisper(g, p, true); });
});

test('Außenreporter: Mikro und Kamera, dann die richtige Person fragen', () => {
  const g = start('outside');
  until(g, () => probe(g)?.step === 'try');
  const p = g.s.players[0];
  report(g, p, 'gear', true);
  leaves(g, () => { report(g, p, 'ask', true); report(g, p, 'turn', true); });
});

for (const act of Object.keys(ACTS)) test(`Gast ${act}: Aufruf, Sessel, Auftritt bis zum Schluss`, () => {
  const g = start('guest', 4, Object.keys(ACTS).filter((a) => a !== act).map((a) => 'act:' + a));
  until(g, () => probe(g)?.step === 'try');
  assert.equal(probe(g).act, act);
  const p = g.s.players.find((q) => q.id !== g.s.stage.who);
  leaves(g, () => { perform(g, p, 'call'); perform(g, p, act); });
});

test('Probe Straße: ein Interview mit falschem Mikro beendet sie nicht, erst ein richtiges', () => {
  const g = start('outside');
  const p = g.s.players[0];
  until(g, () => { if (probe(g)?.step === 'try' && g.s.stage?.phase === 'call') report(g, p, 'gear', true); return probe(g)?.step === 'try' && g.s.stage?.phase === 'find'; });
  const st = g.s.stage; // bleibt nach dem Schließen lesbar
  report(g, p, 'ask', true); // die richtige Person, aber niemand dreht das Mikro: die Antwort kommt vom Falschen
  until(g, () => st.log.length > 0 || probe(g).step !== 'try', 120_000);
  assert.deepEqual(st.log, [false]);
  assert.equal(probe(g).step, 'try');
  for (let t = 0; t < 120_000 && probe(g).step === 'try'; t += 100) { report(g, p, 'ask', true); report(g, p, 'turn', true); g.tick(100); }
  assert.equal(probe(g).step, 'dark');
});

// Ein Gast braucht drei Leute am Tisch, sonst gibt es keine Bühne. Die Probe darf dann nicht offen bleiben
const custom = (ids, n, seen = []) => {
  const g = createGame(rng(2), { pre: true, events: false, rundown: ['intro', ...ids, 'finale'] });
  for (let i = 0; i < n; i++) g.join('p' + i, 'P' + i, { level: 11, seen: ['basics', ...seen] });
  g.setComplexity(11); g.start();
  return g;
};
const otherActs = (act) => Object.keys(ACTS).filter((a) => a !== act).map((a) => 'act:' + a);

test('Gast-Probe mit drei Leuten: geht der Gerufene, beginnt die Sendung ohne Abstimmung', () => {
  const g = start('guest', 3, otherActs(Object.keys(ACTS)[0]));
  until(g, () => probe(g)?.step === 'try');
  assert.equal(probe(g).id, 'guest');
  g.leave(g.s.stage.who);
  until(g, () => !g.s.pre, 120_000);
});

test('Crew fällt auf zwei, während die Gast-Probe noch wartet: sie wird übersprungen', () => {
  const g = custom(['cooking', 'guest'], 3, otherActs(Object.keys(ACTS)[0]));
  until(g, () => probe(g)?.step === 'try');
  assert.equal(probe(g).id, 'cooking');
  const st = () => g.s.stage;
  if (st().phase === 'call') { g.move(st().who, { ...st().spot, yaw: 0 }); g.act(st().who, 'mark'); }
  const spare = g.s.players.find((q) => q.id !== st().who && q.id !== g.s.stage.who);
  g.leave(spare.id);
  until(g, () => st().phase === 'step' && !st().alone, 120_000);
  solveCooking(g);
  until(g, () => probe(g)?.step !== 'try', 5000);
  const seen = [];
  until(g, () => { if (probe(g)) seen.push(probe(g).id); return !g.s.pre; }, 120_000);
  assert.ok(!seen.includes('guest'));
});

test('Abstimmung: Alle verbleibenden Daumen hoch beenden die Probe, auch wenn einer vorher ging', () => {
  const g = start('shopping', 2);
  until(g, () => probe(g)?.step === 'try');
  const [a, b] = g.s.players;
  g.act(a.id, 'emote', THUMBS);
  g.leave(b.id);
  until(g, () => probe(g)?.step === 'dark', 2000);
});

test('ohne Vorlauf steht der Moderator beim Start schon in der Studio', () => {
  const g = createGame(rng(2), { pre: true, events: false, rundown: ['intro', 'cooking', 'finale'] });
  g.join('a', 'A', { level: 11, seen: ['basics'] }); g.setPlan({ count: 2, off: [], acts: [], pre: false }); g.start();
  const ref = { ...freshHost() };
  arrive(ref, CROWD_SEATED);
  assert.deepEqual([g.s.host.x, g.s.host.z], [ref.x, ref.z]);
  assert.equal(g.s.host.moving, ref.moving);
});

const speech = JSON.parse(readFileSync(new URL('./speech/lines.json', import.meta.url)));

test('Probensätze: je Probe eine Ansage in der Reihenfolge von EXPLAIN, sechs Kommentare, sechs Mal Lob', () => {
  assert.equal(speech.hostProbe.length, Object.keys(EXPLAIN).length);
  assert.equal(speech.hostProbeOops.length, 6);
  assert.equal(speech.hostProbeDone.length, 6);
});

for (const id of ['shopping', 'quiz']) test(`Probe ${id}: Der Moderator sagt sie an`, () => {
  const g = start(id);
  until(g, () => probe(g));
  assert.deepEqual([g.s.line.pool, g.s.line.i], ['hostProbe', Object.keys(EXPLAIN).indexOf(id)]);
});

const wrongPrice = () => {
  const g = start('shopping');
  until(g, () => probe(g)?.step === 'try');
  const p = g.s.players[0], want = g.s.stage.want;
  g.act(p.id, propOf(want)); g.act(p.id, 'host');
  return { g, p, miss: () => g.act(p.id, priceOf(g, false)), hit: () => g.act(p.id, priceOf(g)) };
};
const wait = (g, ms) => { for (let t = 0; t < ms; t += 100) g.tick(100); };

test('Fehler in der Probe: Er kommentiert reihum, ohne sich ins Wort zu fallen', () => {
  const { g, miss } = wrongPrice();
  wait(g, 4000);
  miss();
  const first = { ...g.s.line };
  assert.deepEqual([first.pool, first.i], ['hostProbeOops', 0]);
  wait(g, 3100); // Der Preis ist drei Sekunden gesperrt, sein Satz läuft noch
  miss();
  assert.equal(g.s.line.id, first.id);
  wait(g, 3100);
  miss();
  assert.deepEqual([g.s.line.pool, g.s.line.i], ['hostProbeOops', 1]);
});

test('geschaffte Probe: ironisches Lob, und der Umbau wartet, bis es gesagt ist', () => {
  const { g, hit } = wrongPrice();
  hit();
  assert.equal(probe(g).step, 'try');
  g.tick(100);
  assert.equal(probe(g).step, 'dark');
  assert.deepEqual([g.s.line.pool, g.s.line.i], ['hostProbeDone', 0]);
  wait(g, 4000);
  assert.equal(probe(g)?.step, 'dark');
});

test('übersprungene Probe: kein Lob, kurzer Umbau', () => {
  const g = start('shopping');
  until(g, () => probe(g)?.step === 'try');
  skip(g);
  assert.notEqual(g.s.line?.pool, 'hostProbeDone');
  until(g, () => !probe(g), DARK + 200);
});

test('die erste Probe fällt ihm nicht ins Wort, und vorher beginnt die Sendung nicht', () => {
  const g = start('shopping');
  until(g, () => g.s.pre.at >= CROWD_SEATED);
  assert.equal(probe(g), null);
  assert.equal(g.s.line.pool, 'hostWarm');
  skip(g);
  g.tick(100);
  assert.equal(g.s.pre.go, false);
  until(g, () => probe(g));
  assert.ok(g.s.pre.at >= 22_000);
});

test('nach der Kochprobe bleibt kein Kantinenkoch im Bild', () => {
  const g = start('cooking', 1);
  let chef = null;
  const frame = () => { chef = chefOf(chef, g.s); };
  until(g, () => { frame(); return g.s.pre?.probe?.step === 'try'; });
  assert.ok(chef, 'während der Probe kocht der Kantinenkoch');
  skip(g);
  until(g, () => { frame(); return !g.s.pre; });
  assert.equal(chef, null);
});

const newToChange = (n = 2) => {
  const g = createGame(rng(2), { pre: true, events: false, rundown: ['intro', 'cooking', 'change', 'shopping', 'finale'] });
  for (let i = 0; i < n; i++) g.join('p' + i, 'P' + i, { level: 11, seen: ['basics', 'cooking', 'shopping'] });
  g.setComplexity(11); g.start();
  return g;
};

test('Probe Umbau: Vorhang auf, eine Kulisse an ihren Platz, danach steht alles wie vorher', () => {
  const g = newToChange();
  assert.deepEqual(g.s.probes, [{ id: 'change' }]);
  const before = JSON.stringify(g.s.sets);
  until(g, () => g.s.pre?.probe?.step === 'try');
  assert.equal(g.s.change.phase, 'on');
  for (let i = 0; i < 1200; i++) g.tick(100);
  assert.equal(g.s.pre.probe.step, 'try');
  assert.equal(g.s.change.left, g.s.change.total);
  g.move('p0', { x: CURTAIN.x - 0.5, z: CURTAIN.z, yaw: 0 }); g.act('p0', 'curtain');
  assert.equal(g.s.curtain.open, true);
  const old = g.s.sets.find((k) => k.id === g.s.change.old);
  g.move('p0', { x: old.x - 1.5, z: old.z, yaw: 0 }); g.act('p0', 'grab', old.id);
  assert.equal(old.holders.length, 1);
  Object.assign(old, DEPOT[old.id]); // geschoben, bis sie auf ihrem Platz im Lager steht
  g.move('p0', { x: old.x - old.holders[0].dx, z: old.z - old.holders[0].dz, yaw: 0 });
  until(g, () => g.s.pre?.probe?.step !== 'try', 3000);
  until(g, () => !g.s.pre);
  assert.equal(g.s.change, null);
  assert.equal(g.s.curtain.open, false);
  assert.equal(JSON.stringify(g.s.sets), before);
});

test('Probe Umbau: nur wenn umgebaut wird und jemand ihn nicht kennt', () => {
  const g = createGame(rng(2), { pre: true, events: false, rundown: ['intro', 'cooking', 'finale'] });
  g.join('a', 'A', { level: 11, seen: ['basics', 'cooking'] }); g.start();
  assert.deepEqual(g.s.probes, []);
});
