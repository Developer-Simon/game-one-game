import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from './rules.js';
import { COLORS, LEVELS, MISHAPS, PROPS, SHOW, tuning } from './mishaps.js';
import * as L from './layout.js';

const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const crew = (n, seed = 7, level = 'normal', events = true) => {
  const g = createGame(rng(seed), { events });
  for (let i = 0; i < n; i++) g.join('p' + i, 'P' + i);
  g.setDifficulty(level);
  g.start();
  return g;
};
// Nur diese eine Panne, bereits im Gang
const only = (type, n = 3) => {
  const g = crew(n, 7, 'normal', false);
  g.spawn(type);
  const [m] = g.s.mishaps;
  while (m.phase === 'warn') g.tick(50);
  g.s.rating = 50;
  return [g, m];
};
const gone = (g, m) => !g.s.mishaps.includes(m);

test('jede Hauptaufgabe ist bei 1 bis 8 Leuten vergeben', () => {
  for (let n = 1; n <= 8; n++) assert.equal(new Set(crew(n).s.players.flatMap((p) => p.posts)).size, 3);
});

test('alle Bedienstellen und Startplätze sind zu Fuß erreichbar', () => {
  const free = (x, z) => { const p = L.collide({ x, z }); return Math.hypot(p.x - x, p.z - z) < 0.01; };
  const seen = new Set(), queue = [[5, 2]];
  while (queue.length) {
    const [x, z] = queue.pop(), key = `${x},${z}`;
    if (seen.has(key) || !free(x, z)) continue;
    seen.add(key);
    queue.push([x + 0.25, z], [x - 0.25, z], [x, z + 0.25], [x, z - 0.25]);
  }
  const spots = [...seen].map((k) => k.split(',').map(Number));
  assert.ok(spots.every(([x, z]) => x > -9 && x < 11 && z > -7 && z < 7), 'niemand kommt durch die Wand');
  const targets = [...L.CAMS, ...L.CUT_BUTTONS, L.QUIETER, L.LOUDER, L.BEEP, L.MANUAL, L.LEVER, L.EXTINGUISHER, L.STOVE,
    L.GOAT_SPOT, L.EXIT, L.COFFEE, L.LAUGH, L.SHELF, ...L.FUSES, ...L.PARCEL_SPOTS, ...L.SPAWNS.map(([x, z]) => ({ x, z }))];
  for (const t of targets) assert.ok(spots.some(([x, z]) => Math.hypot(x - t.x, z - t.z) < 1.4), JSON.stringify(t));
});

test('Ziege: packen und zur Tür führen', () => {
  const [g, m] = only('goat');
  while (L.distance(m, L.GOAT_SPOT) > 0.1) g.tick(50);
  g.move('p0', { x: 7.2, z: -0.8, yaw: 0 });
  g.act('p0', 'goat');
  assert.equal(m.holder, 'p0');
  g.move('p0', { x: 10.5, z: 0.75, yaw: 0 });
  for (let i = 0; i < 60 && !gone(g, m); i++) g.tick(50);
  assert.equal(g.s.news[0].text, MISHAPS.goat.good);
});

test('Ziege ignoriert: eine Kamera fällt aus und lässt sich reparieren', () => {
  const [g, m] = only('goat');
  while (!gone(g, m)) { g.s.rating = 50; g.tick(50); }
  const c = g.s.mishaps.find((x) => x.type === 'camera');
  assert.ok(g.s.cams[c.cam].broken);
  g.act('p1', 'cam' + c.cam);
  assert.ok(!g.s.cams[c.cam].broken && gone(g, c));
});

test('Feuer geht nur mit Feuerlöscher aus', () => {
  const [g, m] = only('fire');
  g.act('p0', 'fire');
  assert.ok(!gone(g, m));
  g.act('p0', 'extinguisher'); g.act('p0', 'fire');
  assert.ok(gone(g, m) && g.s.news[0].good && !g.s.players[0].item);
});

test('Niesen: wegschalten rettet, sonst ist die Linse schmutzig', () => {
  for (const cut of [true, false]) {
    const [g, m] = only('sneeze');
    g.act('p0', 'cut' + (cut ? (g.s.facing + 1) % 3 : g.s.facing));
    assert.equal(gone(g, m), cut, 'nach dem Umschalten niest er sofort');
    while (!gone(g, m)) g.tick(50);
    assert.equal(g.s.news[0].good, cut);
    assert.equal(g.s.cams.some((c) => c.dirty), !cut);
  }
});

test('Niesen: umschalten zählt schon beim Anlauf, und wer längst woanders ist, wartet nicht', () => {
  for (const early of [true, false]) {
    const g = crew(3, 7, 'normal', false);
    if (!early) g.act('p0', 'cut' + (g.s.facing + 1) % 3);
    g.spawn('sneeze');
    const [m] = g.s.mishaps;
    g.tick(500);
    assert.ok(!gone(g, m), 'ohne Umschalten kommt erst der Anlauf');
    if (early) g.act('p0', 'cut' + (g.s.facing + 1) % 3);
    else while (m.phase === 'warn') g.tick(50);
    g.tick(50);
    assert.ok(gone(g, m) && g.s.news[0].good && !g.s.cams.some((c) => c.dirty));
  }
});

test('Paket: nur das richtige Kabel', () => {
  for (const good of [true, false]) {
    const [g, m] = only('parcel');
    g.act('p0', 'cable' + COLORS.findIndex((c) => (c === m.answer) === good));
    assert.equal(g.s.news[0].good, good);
  }
});

test('Piepen zählt nur im Zeitfenster', () => {
  const [g, m] = only('curse');
  g.act('p0', 'beep', m.start + 0.05);
  assert.ok(g.s.news[0].good);
  g.act('p0', 'beep', 0.5);
  assert.equal(g.s.news[0].type, 'silly');
});

test('Chef: stillstehen gewinnt, laufen verliert, alles andere pausiert', () => {
  const [a, m] = only('boss');
  const level = a.s.level;
  while (!gone(a, m)) { assert.equal(a.s.level, level); a.tick(50); }
  assert.ok(a.s.news[0].good);
  const [b] = only('boss');
  for (let i = 0; i < 30; i++) b.tick(50);
  b.move('p1', { x: 0, z: 0, yaw: 0 }); b.tick(50);
  assert.match(b.s.news[0].text, /^P1 wurde/);
});

test('Schlussapplaus nur gemeinsam', () => {
  const [g, m] = only('applause');
  g.act('p0', 'clap'); g.tick(2000); g.act('p1', 'clap'); g.act('p2', 'clap');
  assert.ok(!gone(g, m));
  g.act('p0', 'clap');
  assert.ok(gone(g, m) && g.s.news[0].good);
});

test('Studiogast: Bild stimmt nur mit einer Kamera, die ihn zeigt', () => {
  const g = crew(2, 7, 'normal', false);
  g.s.t = 100_000;
  while (g.s.speaker === 'host') g.tick(50);
  g.act('p0', 'cut0'); for (let i = 0; i < 100; i++) g.tick(50);
  assert.ok(g.s.speaker === 'guest' && g.s.trouble.picture);
  g.act('p1', 'aim0'); g.tick(50);
  assert.ok(!g.s.trouble.picture);
  for (let i = 0; i < 900; i++) { g.tick(50); if (i > 40) assert.notEqual(g.s.facing, 0, 'er schaut nicht in die Gastkamera'); }
  g.act('p1', 'cam0');
  assert.equal(g.s.cams[0].aim, 'guest', 'Reparieren ändert den Schwenk nicht');
});

test('High five braucht beide, Weitergeben und Schubsen brauchen Nähe', () => {
  const g = crew(2, 7, 'normal', false), [a, b] = g.s.players, last = () => g.s.social.at(-1)?.type;
  g.move('p0', { x: 3, z: 2, yaw: 0 }); g.move('p1', { x: 4, z: 2, yaw: 0 });
  g.act('p0', 'five', 'p1'); assert.equal(last(), 'offer');
  g.tick(3500); g.act('p1', 'five', 'p0'); assert.equal(last(), 'offer');
  g.act('p0', 'five', 'p1'); assert.equal(last(), 'five');
  assert.ok(a.boost > g.s.t && b.boost > g.s.t);
  a.item = 'fish'; g.act('p0', 'give', 'p1');
  assert.ok(b.item === 'fish' && !a.item);
  g.act('p0', 'push', 'p1'); assert.deepEqual([last(), g.s.social.at(-1).dx], ['push', 1]);
  const n = g.s.social.at(-1).id;
  g.act('p0', 'push', 'p1'); g.tick(2000); g.act('p0', 'push', 'p0'); g.act('p0', 'push', 'weg');
  g.move('p1', { x: 9, z: 2, yaw: 0 }); g.act('p0', 'push', 'p1');
  assert.equal(g.s.social.at(-1).id, n);
});

test('Emotes gehen auch in der Lobby, vor dem Chef sind sie eine schlechte Idee', () => {
  const g = createGame();
  g.join('a', 'A'); g.act('a', 'emote', 0); g.act('a', 'emote', 99); g.act('a', 'emote', 'length');
  assert.deepEqual(g.s.social.map((e) => e.type), ['wave']);
  const [b, m] = only('boss');
  b.act('p0', 'emote', 2); assert.ok(!gone(b, m), 'kurze Schonfrist');
  b.tick(1500); b.act('p0', 'emote', 2);
  assert.ok(gone(b, m) && !b.s.news[0].good);
  const [c] = [crew(2, 7, 'normal', false)];
  c.s.mood = 0.3; c.move('p0', { x: 3, z: -3, yaw: 0 }); c.act('p0', 'emote', 2); c.act('p0', 'emote', 2);
  assert.ok(Math.abs(c.s.mood - 0.55) < 0.01);
});

test('unsinnige Nachrichten werfen keinen Fehler', () => {
  const g = crew(2);
  for (const x of [null, 5, {}, 'cut9', 'cam', 'aim', 'five', 'emote', 'constructor', '']) g.act('p0', x);
  g.move('p0', { x: NaN }); g.move('p0'); g.move('weg', { x: 1, z: 1, yaw: 0 });
  assert.ok(Number.isFinite(g.s.players[0].x));
});

test('Stromausfall: zwei Sicherungen kurz nacheinander, allein mit mehr Zeit', () => {
  const [g, m] = only('blackout');
  g.act('p0', 'fuse0'); g.tick(3000); g.act('p1', 'fuse1');
  assert.ok(!gone(g, m));
  g.act('p0', 'fuse0');
  assert.ok(gone(g, m) && g.s.news[0].good);
  const [solo, x] = only('blackout', 1);
  solo.act('p0', 'fuse0'); solo.tick(9000); solo.act('p0', 'fuse1');
  assert.ok(gone(solo, x));
});

test('Requisite: falsche kostet etwas, richtige löst', () => {
  const [g, m] = only('prop');
  const right = PROPS.findIndex((p) => p.id === m.want), wrong = (right + 1) % 4;
  g.act('p0', 'prop' + wrong); g.act('p0', 'host');
  assert.ok(!gone(g, m) && g.s.news[0].type === 'silly' && !g.s.players[0].item);
  g.act('p0', 'prop' + right); g.act('p0', 'host');
  assert.ok(gone(g, m) && g.s.news[0].good && !g.s.players[0].item);
});

test('Superfan läuft durch kein Hindernis, dreht um und ist fangbar', () => {
  const [g, m] = only('fan');
  g.s.players.forEach((p) => g.move(p.id, { x: -8, z: -3, yaw: 0 }));
  for (let i = 0; i < 300; i++) {
    g.tick(50);
    const c = L.collide({ x: m.x, z: m.z }, 0.2);
    assert.ok(Math.hypot(c.x - m.x, c.z - m.z) < 0.01, `steckt bei ${m.x.toFixed(1)}, ${m.z.toFixed(1)}`);
  }
  const goal = L.FAN_PATH[m.next], d = L.distance(m, goal), dir = m.dir;
  g.move('p0', { x: m.x + (goal.x - m.x) / d * 1.2, z: m.z + (goal.z - m.z) / d * 1.2, yaw: 0 });
  g.tick(50);
  assert.equal(m.dir, -dir);
  g.act('p0', 'fan');
  assert.ok(gone(g, m) && g.s.news[0].good);
});

test('Kaffee und Lacher haben eine Pause', () => {
  const g = crew(2, 7, 'normal', false);
  g.s.mood = 0.2;
  g.act('p0', 'laugh'); g.act('p0', 'laugh'); g.act('p1', 'coffee'); g.act('p0', 'coffee');
  assert.ok(Math.abs(g.s.mood - 0.55) < 1e-9 && g.s.laughs === 1 && g.s.players[1].boost > 0 && !g.s.players[0].boost);
});

test('mehr Leute und höhere Stufe heißt mehr Arbeit', () => {
  for (const level of Object.keys(LEVELS)) for (let n = 2; n <= 8; n++) assert.ok(tuning(n, level).every < tuning(n - 1, level).every);
  for (let n = 1; n <= 8; n++) assert.ok(tuning(n, 'hard').every < tuning(n, 'normal').every && tuning(n, 'normal').every < tuning(n, 'easy').every);
  const g = crew(2); g.setDifficulty('hard'); assert.equal(g.s.difficulty, 'normal', 'nicht während der Sendung');
  g.s.phase = 'over'; g.setDifficulty('constructor'); assert.equal(g.s.difficulty, 'normal');
});

// Spielt Sendungen mit n Leuten, die je eine Sache gleichzeitig machen, dafür Laufzeit brauchen und Fehler machen
const DURATION = { goat: 9, fire: 9, parcel: 10, camera: 6, prop: 11, aim: 6, blackout: 7, fan: 8, sneeze: 3, curse: 3, cut: 3.5, level: 3, mood: 4, dirty: 6 };
const simulate = (n, level, skill, runs = 40) => {
  let survived = 0, rating = 0, events = 0;
  for (let seed = 1; seed <= runs; seed++) {
    const g = crew(n, seed * 97 + n, level), z = rng(seed * 31 + n), jobs = new Map(), ids = new Set();
    const finish = (job, ok) => {
      const m = job.m, p = g.s.players[0];
      if (!m) {
        if (!ok) return;
        if (job.key === 'cut') g.act('p0', 'cut' + (g.s.speaker === 'guest' ? Math.max(0, g.s.cams.findIndex((c) => c.aim === 'guest')) : g.s.facing));
        if (job.key === 'aim') g.act('p0', 'aim' + (g.s.facing + 1) % 3);
        if (job.key === 'level') g.act('p0', g.s.level > 0 ? 'quieter' : 'louder');
        if (job.key === 'mood') g.act('p0', 'lever');
        if (job.key === 'dirty') g.act('p0', 'cam' + g.s.cams.findIndex((c) => c.dirty || c.broken));
        return;
      }
      if (!g.s.mishaps.includes(m)) return;
      const to = (q) => g.move('p0', { x: q.x, z: q.z, yaw: 0 });
      if (!ok && !['curse', 'parcel', 'sneeze'].includes(m.type)) return;
      ({ goat() { to(m); g.act('p0', 'goat'); to(L.EXIT); }, fire() { g.act('p0', 'extinguisher'); g.act('p0', 'fire'); },
        parcel() { g.act('p0', 'cable' + COLORS.findIndex((c) => (c === m.answer) === ok)); }, camera() { g.act('p0', 'cam' + m.cam); },
        prop() { g.act('p0', 'prop' + PROPS.findIndex((x) => x.id === m.want)); g.act('p0', 'host'); }, blackout() { g.act('p0', 'fuse0'); g.act('p0', 'fuse1'); },
        fan() { to(m); g.act('p0', 'fan'); }, sneeze() { g.act('p0', 'cut' + (g.s.facing + (ok ? 1 : 0)) % 3); }, curse() { g.act('p0', 'beep', ok ? m.start + 0.05 : 0); } })[m.type]?.();
      if (p.item) p.item = null;
    };
    while (g.s.phase === 'running') {
      g.tick(100);
      if (g.s.phase !== 'running') break;
      g.s.mishaps.forEach((m) => ids.add(m.id));
      if (g.s.mishaps.some((m) => m.type === 'boss' && m.phase === 'on')) continue;
      for (const [key, j] of jobs) if ((j.left -= 100) <= 0) { jobs.delete(key); finish(j, z() < skill); if (g.s.phase !== 'running') break; }
      if (g.s.phase !== 'running') break;
      const open = g.s.mishaps.filter((m) => m.phase === 'on' && DURATION[m.type]).map((m) => ({ key: m.id, m, need: m.type === 'blackout' && n > 1 ? 2 : 1 }));
      const sneezing = g.s.mishaps.some((m) => m.type === 'sneeze');
      const shown = g.s.cams.findIndex((c) => c.aim === 'guest');
      if (g.s.t > 97_000 && g.s.t < 162_000 && shown < 0) open.push({ key: 'aim' });
      if (g.s.live !== (g.s.speaker === 'guest' ? shown : g.s.facing) && !sneezing) open.push({ key: 'cut' });
      if (Math.abs(g.s.level) > 0.3) open.push({ key: 'level' });
      if (g.s.mood < 0.4) open.push({ key: 'mood' });
      if (g.s.cams.some((c, i) => (c.dirty || c.broken) && !g.s.mishaps.some((m) => m.cam === i))) open.push({ key: 'dirty' });
      let busy = [...jobs.values()].reduce((sum, j) => sum + (j.need ?? 1), 0);
      for (const j of open) {
        if (jobs.has(j.key) || busy + (j.need ?? 1) > n) continue;
        busy += j.need ?? 1;
        jobs.set(j.key, { ...j, left: DURATION[j.m?.type ?? j.key] * 1000 * (0.8 + z() * 0.5) });
      }
      for (const m of g.s.mishaps) if (m.type === 'applause' && m.left < 5000 && !m.tried) { m.tried = true; if (z() < skill) g.s.players.forEach((q) => g.act(q.id, 'clap')); }
    }
    events += ids.size / runs;
    rating += g.s.rating / runs;
    if (g.s.rating > 0) survived += 1 / runs;
  }
  return { survived, rating, events };
};

test('Balance: jede Crewgröße hat es ähnlich schwer, jede Stufe ist spürbar', () => {
  const table = {};
  for (const level of Object.keys(LEVELS)) table[level] = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => simulate(n, level, 0.8));
  for (const [level, row] of Object.entries(table)) console.log(level.padEnd(7), row.map((r, i) => `${i + 1}: ${Math.round(r.survived * 100)}%/${Math.round(r.rating)}/${Math.round(r.events)}`).join('  '));
  const normal = table.normal.slice(1).map((r) => r.rating);
  assert.ok(Math.max(...normal) - Math.min(...normal) < 25, 'Quote schwankt zu stark mit der Spielerzahl');
  for (let i = 0; i < 8; i++) assert.ok(table.easy[i].rating > table.normal[i].rating && table.normal[i].rating > table.hard[i].rating);
  assert.equal(simulate(3, 'easy', 0, 5).survived, 0);
});
