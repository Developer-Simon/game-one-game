import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVER, roars } from './layout.js';
import { createGame } from './rules.js';
import { worth } from './rating.js';
import { crew, priceOf, propOf, rng } from './testcrew.js';
import { COLORS, LEVELS, MISHAPS, PROPS, rescueMishap, tuning } from './mishaps.js';
import { aged, allowed, cleanPlan, drawRundown, minutes, RUBRICS, segmentAt, showTime } from './rundown.js';
import { CLIPS } from './clip.js';
import * as L from './layout.js';
import { CALL, onChair } from './guest.js';
import { inShot, TIME, WARN } from './spot.js';
import { behind, FOV, framed, freshCams, onScreen, opOf, poseFor, sees, shooting, shows, STICK_SPEED } from './cameras.js';
import { QUESTIONS } from './quiz.js';
import { heldBy, place } from './change.js';
import { curtainBox, exposed } from './curtain.js';
import { clinging, near, tick as grope } from './fan.js';
import { HOLD, LASTS, PLACES, running } from './weather.js';
import { atDesk, CALL as DESK_CALL, card as contestCard, LADY, QUESTIONS as RIDDLES } from './contest.js';
import { EMOTES } from '../../core/gestures/emotes.js';
import { needs, SMOKE, TASTE } from './cooking.js';
import { unlocked, UNLOCKS } from './progress.js';
import { CALL as MARK_CALL, front, onMark } from './actor.js';
import { card as standCard, hurt, presenter, WHY } from './standin.js';
import { openDoors } from './doors.js';
import { callOf } from './juggle.js';
import { ANSWERS, answerOf, board as streetBoard, card as outCard, doorOpen, PEOPLE, QUESTIONS as STREET_QUESTIONS, wanted } from './outside.js';
import * as sandbox from './sandbox.js';
import { overdue } from './overtime.js';
import { createRig } from './rig.js';
import { createProgress, PARTS } from './loading.js';
import { stageOf } from './stages.js';
import { readFile } from 'node:fs/promises';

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
// Die Crew erledigt, was überfällig ist
const catchUp = (g) => {
  const { s } = g, c = s.change;
  if (c?.phase === 'on' && c.left < 0) for (const k of s.sets) Object.assign(k, k.id === c.next ? { ...L.SET_SPOT, at: 'stage' } : { ...L.DEPOT[k.id], at: 'depot' }, { holders: [] });
  s.mishaps = s.mishaps.filter((m) => !(m.left < 0));
  if (s.standin?.left < 0) { s.standin = null; s.leaving = null; }
  const task = stageOf(s)?.task?.(s); // eine überfällige Rubrik ist fertig, der Wartende geht
  if (task?.left < 0 && s.stage.kind === 'contest' && s.stage.phase === 'call') s.stage.ready = s.stage.who.map((id, k) => s.stage.ready[k] || !!id); // die Kandidaten kommen ans Pult
  else if (task?.left < 0 && s.stage.kind === 'contest') s.stage.who.forEach((id) => g.act(id, 'answer' + (s.stage.right + 1) % 3)); // falsch geraten, die nächste Frage kommt
  else if (task?.left < 0) { s.stage.phase = 'done'; if (s.stage.chef) s.stage.chef.until = s.t; }
  s.cams.forEach((k) => { if (!s.mishaps.some((m) => m.type === 'camera')) k.broken = false; });
};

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
  assert.ok(spots.every(([x, z]) => x > -9 && x < 18.2 && z > -7 && z < 7 && (x < 13.2 || z < -0.5)), 'niemand kommt durch die Wand');
  assert.ok(!spots.some(([x, z]) => L.isHall(x, z) || L.isStreet(x, z)), 'die braune Tür ist zu');
  const targets = [...L.CAMS, ...L.CUT_BUTTONS, L.QUIETER, L.LOUDER, L.BEEP, L.MANUAL, L.LEVER, L.EXTINGUISHER, L.STOVE,
    L.GOAT_SPOT, L.EXIT, L.COFFEE, L.LAUGH, L.SHELF, ...L.FUSES, ...L.PARCEL_SPOTS, ...L.SPAWNS.map(([x, z]) => ({ x, z })), ...L.PRICES, L.SEAT, ...L.SIGNS, L.GUEST_OUT, L.GUEST, L.SET_SPOT, ...Object.values(L.DEPOT), L.SUN, L.THUNDER, L.WIND, ...L.TOOL_SPOTS];
  for (const t of targets) assert.ok(spots.some(([x, z]) => Math.hypot(x - t.x, z - t.z) < 1.4), JSON.stringify(t));
});

test('Ziege: packen und zur Tür führen', () => {
  const [g, m] = only('goat');
  while (L.distance(m, L.GOAT_SPOT) > 0.1) g.tick(50);
  g.move('p0', { x: 7.2, z: -0.8, yaw: 0 });
  g.act('p0', 'goat');
  assert.equal(m.holder, 'p0');
  g.move('p0', { ...L.EXIT, yaw: 0 });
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
  g.s.t = 88_000;
  while (g.s.speaker === 'host') g.tick(50);
  g.act('p0', 'cut0'); for (let i = 0; i < 170 && g.s.speaker === 'guest'; i++) g.tick(50);
  assert.ok(g.s.speaker === 'guest' && g.s.trouble.picture);
  Object.assign(g.s.cams[0], poseFor(0, onScreen(g.s, 'guest'))); g.tick(50);
  assert.ok(!g.s.trouble.picture);
  for (let i = 0; i < 900; i++) { g.tick(50); if (i > 40) assert.notEqual(g.s.facing, 0, 'er schaut nicht in die Gastkamera'); }
  g.act('p1', 'cam0');
  assert.equal(g.s.cams[0].yaw, poseFor(0, onScreen(g.s, 'guest')).yaw, 'Reparieren ändert den Schwenk nicht');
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

test('Requisite: der Moderator hält die richtige acht Sekunden lang in der freien Hand', () => {
  const [g, m] = only('prop');
  const right = PROPS.findIndex((p) => p.id === m.want), wrong = (right + 1) % 4;
  g.act('p0', 'prop' + wrong); g.act('p0', 'host');
  assert.equal(g.s.handed, null, 'falsche Requisite wird nicht gehalten');
  g.act('p0', 'prop' + right); g.act('p0', 'host');
  assert.deepEqual(g.s.handed, { item: m.want, until: g.s.t + 8000 });
  g.tick(7000); assert.equal(g.s.handed?.item, m.want, 'noch nicht nach sieben Sekunden');
  g.tick(1100); assert.equal(g.s.handed, null, 'nach acht Sekunden zurück ins Regal');
});

test('Requisite: Frau Krawuttke bringt die Requisite in der Werbepause, der Moderator hält sie', () => {
  const g = crew(2, 7, 'normal', false, ['intro', 'finale']);
  g.spawn('prop');
  const m = g.s.mishaps.find((x) => x.type === 'prop');
  const ctx = { s: g.s, score() {}, fail() {}, say() {}, tune: { bad: 1 } };
  rescueMishap(ctx, m);
  assert.deepEqual(g.s.handed, { item: m.want, until: g.s.t + 8000 });
  assert.ok(!g.s.mishaps.includes(m));
});

test('Superfan rennt zum Moderator, klammert sich fest und lässt sich wegziehen', () => {
  for (const spot of [HOSTS.kitchen, HOSTS.stand, HOSTS.weather, L.HOST]) {
    const [g, m] = only('fan'); g.s.players.forEach((p) => g.move(p.id, { x: -8, z: -3, yaw: 0 }));
    Object.assign(g.s.host, { x: spot.x, z: spot.z }); let t = 0;
    for (; t < 9000 && !m.cling; t += 50) {
      g.tick(50); Object.assign(g.s.host, { x: spot.x, z: spot.z });
      const c = L.collide({ x: m.x, z: m.z }, 0.15, [L.setBox(L.SET_SPOT)]); assert.ok(L.distance(c, m) < 0.02, `steckt bei ${m.x.toFixed(1)}, ${m.z.toFixed(1)}`);
    }
    assert.ok(m.cling && t < 6000 && L.distance(m, spot) < 0.8);
  }
  const [g, m] = only('fan'); g.s.players.forEach((p) => g.move(p.id, { x: -8, z: -3, yaw: 0 })); for (let i = 0; i < 200 && !m.cling; i++) g.tick(50);
  assert.ok(m.cling && clinging(g.s)); let cost = 0; grope({ s: g.s, tune: { bad: 1 }, score: (n) => { cost += n; } }, m, 1000); assert.ok(Math.abs(cost + 0.6) < 1e-9);
  g.move('p0', { x: 0, z: 3, yaw: 0 }); g.act('p0', 'fan'); assert.ok(g.s.mishaps.includes(m), 'zu weit weg');
  g.move('p0', { x: m.x, z: -3.4, yaw: 0 }); g.act('p0', 'fan'); assert.ok(m.holders.includes('p0') && !gone(g, m), 'packen reicht nicht');
  for (let t = 0; t < 9000 && !gone(g, m); t += 50) { g.move('p0', { x: L.EXIT.x, z: L.EXIT.z, yaw: 0 }); g.tick(50); if (t % 2000 === 0) g.act('p0', 'fan'); }
  assert.ok(gone(g, m) && g.s.news[0].good, 'an der braunen Tür');
});

// Superfan im Griff: packen, führen, loslassen. Spuren neben dem Tisch, damit niemand im Weg steht
const gripped = () => {
  const [g, m] = only('fan'); g.s.players.forEach((p) => g.move(p.id, { x: -8, z: -3, yaw: 0 }));
  Object.assign(m, { x: L.FAN_WAY[1].x, z: L.FAN_WAY[1].z, node: 1, off: false, startled: 0 });
  g.move('p0', { x: m.x, z: m.z + 0.5, yaw: 0 }); g.act('p0', 'fan');
  return [g, m];
};
test('Superfan: packen löst ihn nicht, gelöst wird er erst an der braunen Tür', () => {
  const [g, m] = gripped();
  assert.ok(!gone(g, m) && m.holders.includes('p0') && !g.s.news.some((n) => n.good && n.type === 'fan'), 'gepackt, aber nicht gelöst');
  g.move('p0', { x: L.EXIT.x, z: L.EXIT.z, yaw: 0 });
  for (let t = 0; t < 8000 && !gone(g, m); t += 50) { g.tick(50); if (t % 1000 === 0) g.act('p0', 'fan'); }
  assert.ok(gone(g, m) && g.s.news[0].good && g.s.news[0].type === 'fan', 'an der Tür gelöst');
});
test('Superfan: allein reißt er sich nach drei Sekunden los und läuft zurück zum Moderator', () => {
  const [g, m] = gripped();
  g.move('p0', { x: -8, z: -3, yaw: 0 });
  for (let t = 0; t < 2900; t += 50) g.tick(50);
  assert.deepEqual(m.holders, ['p0'], 'noch im Griff');
  for (let t = 0; t < 300; t += 50) g.tick(50);
  assert.deepEqual(m.holders, [], 'gerissen');
  const spot = near(g.s.host), d0 = L.distance(m, spot);
  for (let t = 0; t < 4000; t += 50) g.tick(50);
  assert.ok(!gone(g, m) && L.distance(m, spot) < d0, 'läuft zurück');
});
test('Superfan: wer ihn im Griff hat, erneuert ihn mit E, dann hält er', () => {
  const [g, m] = gripped();
  for (let i = 0; i < 8; i++) { for (let t = 0; t < 2000; t += 50) g.tick(50); g.act('p0', 'fan'); }
  assert.deepEqual(m.holders, ['p0']); assert.ok(!gone(g, m));
});
test('Superfan: zu zweit reißt er sich nie los', () => {
  const [g, m] = gripped();
  g.move('p1', { x: m.x, z: m.z + 0.5, yaw: 0 }); g.act('p1', 'fan');
  for (let t = 0; t < 20_000; t += 50) g.tick(50);
  assert.deepEqual([...m.holders].sort(), ['p0', 'p1']); assert.ok(!gone(g, m));
});
test('Superfan: geht der Führende, lässt er los, und der Griff am Moderator löst sich', () => {
  const [g, m] = gripped();
  Object.assign(m, { cling: true, held: 5000 });
  g.move('p0', { x: m.x, z: m.z + 0.5, yaw: 0 }); g.act('p0', 'fan');
  assert.ok(!m.cling && m.held === 0 && !clinging(g.s), 'packen lässt den Moderator los');
  g.leave('p0'); g.tick(50);
  assert.deepEqual(m.holders, []); assert.ok(!gone(g, m));
});
test('Superfan: in der Werbepause reißt er sich nicht los', () => {
  const [g, m] = gripped();
  g.move('p0', { x: -8, z: -3, yaw: 0 });
  g.s.ad = { phase: 'on', left: 0, total: 0, ready: [] };
  for (let t = 0; t < 10_000; t += 50) g.tick(50);
  assert.deepEqual(m.holders, ['p0'], 'in der Pause noch im Griff');
  g.s.ad = null;
  for (let t = 0; t < 3200; t += 50) g.tick(50);
  assert.deepEqual(m.holders, [], 'danach reißt er sich los');
});

test('Superfan: er folgt dem Moderator, hält ihn fest und stutzt, wenn jemand im Weg steht', () => {
  const [g, m] = only('fan'); g.s.players.forEach((p) => g.move(p.id, { x: -8, z: -3, yaw: 0 })); g.tick(50);
  g.move('p0', { x: m.x + (L.FAN_WAY[0].x - m.x) * 0.3, z: m.z + (L.FAN_WAY[0].z - m.z) * 0.3, yaw: 0 }); m.startled = -5000; const at = { ...m };
  g.tick(50); g.tick(500); assert.ok(L.distance(m, at) < 0.01, 'stutzt'); g.move('p0', { x: -8, z: -3, yaw: 0 });
  for (let i = 0; i < 200 && !m.cling; i++) g.tick(50); assert.ok(m.cling);
  Object.assign(g.s.host, { x: HOSTS.weather.x, z: HOSTS.weather.z }); g.tick(50); assert.ok(!m.cling); for (let i = 0; i < 200 && !m.cling; i++) { g.tick(50); Object.assign(g.s.host, { x: HOSTS.weather.x, z: HOSTS.weather.z }); }
  assert.ok(L.distance(m, HOSTS.weather) < 0.8, 'läuft hinterher');
  const w = rebuild(2, ['shopping', 'change', 'cooking', 'finale']).g; w.s.host.at = 'stand'; w.s.host.way = 2; w.s.mishaps = [{ type: 'fan', phase: 'on', cling: true, node: 2, off: true, startled: 0, left: 9000, total: 9000, x: near(w.s.host).x, z: -5.4 }]; w.tick(50); const x = w.s.host.way; w.tick(50); assert.ok(w.s.host.way === x && !w.s.host.moving, 'hält ihn fest');
});

test('Vorhang: zu versperrt er das Tor, offen darf er nicht auf Sendung sein', () => {
  const { g, set } = rebuild(), k = set('kitchen'), stand = { x: L.CURTAIN.x - 0.6, z: L.CURTAIN.z, yaw: 0 };
  const pull = (id = 'p1') => { g.move(id, stand); g.act(id, 'curtain'); };
  g.move('p1', { x: 5, z: 0, yaw: 0 }); g.act('p1', 'curtain'); assert.ok(g.s.curtain.open, 'zu weit weg');
  pull(); assert.ok(!g.s.curtain.open && curtainBox(g.s).length === 1);
  g.move('p0', { x: 7, z: -4.5, yaw: 0 }); g.act('p0', 'grab', 'kitchen'); walkTo(g, 'p0', 11.4, -4.2); assert.ok(k.x < 12.2, 'kommt nicht durch');
  pull(); assert.ok(g.s.curtain.open); g.move('p0', { x: k.x - 1.3, z: k.z, yaw: 0 }); g.act('p0', 'grab', 'kitchen'); walkTo(g, 'p0', 11.8, -4.2);
  assert.ok(Math.abs(k.x - L.GATE.x) < 0.9); pull(); assert.ok(g.s.curtain.open && g.s.news[0].type === 'silly', 'die Kulisse steht im Tor');
  const h = rebuild().g; h.s.level = 0; h.s.live = 0; Object.assign(h.s.cams[0], poseFor(0, { x: L.GATE.x, z: -4 }), { fov: 30 });
  assert.ok(exposed(h.s)); h.s.rating = 50; h.s.mood = 1; for (let i = 0; i < 60; i++) h.tick(50);
  assert.equal(h.s.news.filter((x) => x.type === 'curtain').length, 1); h.s.live = 2; assert.ok(!exposed(h.s)); h.s.live = 0; h.s.curtain.open = false; assert.ok(!exposed(h.s));
});

test('Kaffee und Lacher haben eine Pause', () => {
  const g = crew(2, 7, 'normal', false);
  g.s.mood = 0.2;
  g.act('p0', 'laugh'); g.act('p0', 'laugh'); g.act('p1', 'coffee'); g.act('p0', 'coffee');
  assert.ok(Math.abs(g.s.mood - 0.55) < 1e-9 && g.s.laughs === 1 && g.s.players[1].boost > 0 && !g.s.players[0].boost);
});

test('Lacher: genau auf die Pointe gibt es Punkte, Dauerlachen nutzt sich ab, im Vorlauf darf geübt werden', () => {
  const g = crew(2, 7, 'normal', false), hit = (v) => { const r = g.s.rating; g.act('p0', 'laugh', v); return Math.round(g.s.rating - r); };
  assert.equal(hit(1), 2); assert.ok(g.s.news[0].good); assert.equal(hit(1), 0, 'Pause');
  run(g, 3.1); g.s.mood = 0.5; assert.equal(hit(1), 0, 'die nächste Prämie erst später'); assert.ok(g.s.laughs === 2 && g.s.mood < 0.6);
  run(g, 3.1); assert.equal(hit(-1), -1); run(g, 15); assert.equal(hit(0), 0); run(g, 3.1); assert.equal(hit(1), 2);
  const h = createGame(rng(3), { events: false, pre: true }); h.join('a', 'A'); h.start();
  h.act('a', 'laugh', 1); run(h, 3.1); h.act('a', 'laugh', 1); assert.equal(h.s.laughs, 2); assert.equal(h.s.rating, 50);
});

test('Ablauf: jede Sendung zwei wechselnde Rubriken mit Umbau, keine fehlt lange', () => {
  const z = rng(5), slots = Object.keys(RUBRICS).filter((id) => RUBRICS[id].slot), ids = (r) => r.map((g) => g.id).join();
  const seen = new Set();
  let ages = {}, clips = 0, late = 0;
  for (let i = 0; i < 600; i++) {
    const next = drawRundown(z, ages, 4), has = (id) => next.some((g) => g.id === id);
    ages = aged(ages, next);
    assert.equal(slots.filter(has).length, 2);
    assert.ok(Math.max(...Object.values(ages)) <= 3, 'keine fehlt viermal');
    late += Math.max(...Object.values(ages)) > 2;
    assert.ok(next.filter((g) => RUBRICS[g.id].stars).length < 2, 'nicht zweimal Leute aus der Crew vor der Kamera');
    assert.equal(next[0].id, 'intro'); assert.equal(next.at(-1).id, 'finale'); assert.equal(next.at(-3).id, 'change');
    next.forEach((g, k) => assert.equal(g.from, k ? next[k - 1].until : 0));
    if (has('clip')) { clips++; assert.ok([0, 1, 2].includes(next[2].clip)); }
    assert.equal(next.at(-3).until - next[1].until, 30_000, 'gleich viel Zeit mit und ohne Einspieler');
    seen.add(ids(next));
  }
  assert.ok(late < 6, 'jede ist fast immer spätestens in der dritten Sendung dran');
  assert.ok(clips > 220 && clips < 380, `${clips} von 600 mit Einspieler`);
  assert.ok(seen.size >= 12);
  assert.equal(drawRundown(z, {}, 2).at(-3).until - drawRundown(z, {}, 2)[1].until > 0, true);
  const g = crew(2), first = ids(g.s.rundown);
  g.s.phase = 'over'; g.start();
  assert.notEqual(ids(g.s.rundown), first);
});

test('Pannen passen zur Rubrik: keine neuen im Einspieler, keine Requisite ins Teleshopping hinein', () => {
  for (let seed = 1; seed < 40; seed++) {
    const g = crew(8, seed * 13, 'hard'), known = new Set();
    while (g.s.phase === 'running') {
      catchUp(g); g.tick(100); g.s.rating = 80;
      if (g.s.stage?.kind === 'clip' && g.s.stage.phase === 'black') g.act('p0', 'film');
      for (const m of g.s.mishaps) {
        if (known.has(m.id)) continue;
        known.add(m.id);
        if (m.type === 'camera') continue; // kann auch die Folge der Ziege sein
        assert.notEqual(segmentAt(g.s.rundown, g.s.t).id, 'clip');
        if (m.type === 'prop') assert.ok(!g.s.rundown.some((x) => x.id === 'shopping' && x.until > g.s.t && x.from < g.s.t + m.total - 100));
      }
    }
  }
});

test('mehr Leute und höhere Stufe heißt mehr Arbeit', () => {
  for (const level of Object.keys(LEVELS)) for (let n = 2; n <= 8; n++) assert.ok(tuning(n, level).every < tuning(n - 1, level).every);
  for (let n = 1; n <= 8; n++) assert.ok(tuning(n, 'hard').every < tuning(n, 'normal').every && tuning(n, 'normal').every < tuning(n, 'easy').every);
  const g = crew(2); g.setDifficulty('hard'); assert.equal(g.s.difficulty, 'normal', 'nicht während der Sendung');
  g.s.phase = 'over'; g.setDifficulty('constructor'); assert.equal(g.s.difficulty, 'normal');
});

const shop = (n = 3, level = 'normal') => { const g = crew(n, 7, level, false, ['shopping', 'finale']); g.tick(50); g.s.rating = 50; return g; };

test('Teleshopping: richtiges Produkt, richtiger Preis', () => {
  const g = shop();
  assert.equal(g.s.stage.count, 3); assert.equal(g.s.stage.total, 22_100);
  assert.equal(new Set(g.s.stage.options).size, 3);
  g.act('p1', priceOf(g)); assert.equal(g.s.stage.phase, 'offer', 'erst das Produkt');
  g.act('p0', propOf(g.s.stage.want)); assert.equal(g.s.stage.carrier, null, 'erst beim Übergeben');
  g.act('p0', 'host'); assert.ok(g.s.stage.delivered && g.s.stage.carrier === 'p0' && !g.s.players[0].item);
  const before = g.s.rating; g.act('p1', priceOf(g));
  assert.ok(Math.abs(g.s.rating - before - 7) < 1e-9 && g.s.news[0].good && g.s.stage.phase === 'pause');
  const first = g.s.stage.want;
  for (let i = 0; i < 42; i++) g.tick(50);
  assert.ok(g.s.stage.phase === 'offer' && g.s.stage.n === 2 && g.s.stage.want !== first);
});

test('Teleshopping: Fehler kosten, sperren kurz und sind wiederholbar', () => {
  const g = shop(), wrong = PROPS.find((x) => x.id !== g.s.stage.want).id;
  g.act('p0', propOf(wrong)); g.act('p0', 'host');
  assert.ok(g.s.rating === 47 && !g.s.players[0].item && !g.s.stage.delivered);
  g.act('p0', propOf(g.s.stage.want)); g.act('p1', propOf(g.s.stage.want));
  assert.equal(g.s.players[1].item, null, 'jedes Produkt gibt es nur einmal');
  g.act('p0', 'host'); g.act('p1', priceOf(g, false)); assert.equal(g.s.rating, 44);
  g.act('p1', priceOf(g)); assert.equal(g.s.stage.phase, 'offer', 'Knöpfe sind gesperrt');
  for (let i = 0; i < 61; i++) g.tick(50);
  g.act('p1', priceOf(g)); assert.equal(g.s.stage.phase, 'pause');
});

test('Teleshopping: Zeit abgelaufen, Anzahl der Angebote, Träger geht', () => {
  const g = shop();
  g.act('p2', propOf(g.s.stage.want)); g.leave('p2');
  g.act('p0', propOf(g.s.stage.want)); assert.equal(g.s.players[0].item, g.s.stage.want);
  for (let i = 0; i < 600; i++) { g.tick(50); g.s.rating = 50; }
  assert.ok(g.s.stage.phase === 'offer' && g.s.stage.left < 0 && g.s.players[0].item === g.s.stage.want, 'das Angebot wartet auf den Verkauf, der Träger bleibt');
  assert.equal(shop(2).s.stage.count, 2); assert.equal(shop(2).s.stage.total, 32_500);
  assert.equal(shop(5, 'easy').s.stage.count, 2);
  assert.equal(shop(5, 'hard').s.stage.total, 14_450);
  const wants = new Set(), h = shop(), seller = h.s.players[0];
  for (let i = 0; i < 1200 && h.s.stage; i++) {
    const st = h.s.stage;
    if (st.phase === 'offer') { wants.add(st.want); if (st.delivered) h.act(seller.id, priceOf(h)); else { h.act(seller.id, propOf(st.want)); h.act(seller.id, 'host'); } }
    h.tick(50); h.s.rating = 80;
  }
  assert.equal(wants.size, 3);
  assert.equal(h.s.news.filter((x) => x.type === 'shop').length, 3, 'jedes offene Angebot wird genau einmal gewertet');
});

const film = () => { const g = crew(3, 7, 'normal', false, ['clip', 'finale']); g.tick(50); g.s.rating = 50; return g; };
const until = (g, phase) => { for (let i = 0; i < 500 && g.s.stage?.phase !== phase; i++) g.tick(50); assert.equal(g.s.stage?.phase, phase); };

test('Einspieler: pünktlich zurück bringt Quote, aber nur einmal', () => {
  const g = film();
  g.act('p0', 'film'); assert.equal(g.s.stage.phase, 'run');
  Object.assign(g.s, { mood: 0, level: 1 });
  const before = g.s.rating;
  while (g.s.stage.left > 1400) g.tick(50);
  assert.equal(g.s.rating, before, 'nicht auf Sendung kostet nichts');
  assert.ok(!Object.values(g.s.trouble).some(Boolean));
  g.act('p0', 'film'); assert.equal(g.s.stage.phase, 'back'); assert.equal(g.s.rating, before + 7);
  g.act('p0', 'film'); g.act('p1', 'film'); assert.equal(g.s.rating, before + 7);
});

test('Einspieler: verschlafen, zu früh, Schwarzbild', () => {
  const a = film(); for (let i = 0; i < 200; i++) a.tick(50); assert.equal(a.s.stage.phase, 'wait', 'der Film startet nie von allein'); assert.ok(a.s.rating >= 49.9 && a.s.stage.left < 0);
  a.act('p0', 'film'); assert.equal(a.s.stage.phase, 'run');
  const b = film(); b.act('p0', 'film'); b.act('p0', 'film'); assert.ok(b.s.stage.phase === 'back' && b.s.rating === 47);
  const c = film(); c.act('p0', 'film'); until(c, 'over'); c.act('p0', 'film'); assert.equal(c.s.rating, 57);
  const d = film(); d.act('p0', 'film'); until(d, 'black'); const r = d.s.rating;
  for (let i = 0; i < 20; i++) d.tick(50);
  assert.ok(d.s.rating > r - 1 && d.s.stage.left < 0, 'ohne festen Abzug, nur die Überziehung'); d.act('p0', 'film'); assert.equal(d.s.stage.phase, 'back');
  const e = film(); e.act('p0', 'film'); until(e, 'black'); e.s.rating = 0.1;
  for (let i = 0; i < 400 && e.s.phase === 'running'; i++) e.tick(50);
  assert.equal(e.s.phase, 'over'); assert.equal(e.s.stage, null);
});

test('Sitzplatz: einer passt hinein, arbeiten geht erst nach dem Aufstehen', () => {
  const g = crew(3, 7, 'normal', false), [a] = g.s.players;
  g.move('p0', { x: 5, z: 0, yaw: 0 }); g.act('p0', 'sit'); assert.equal(g.s.seat, null, 'zu weit weg');
  for (const p of ['p0', 'p1']) g.move(p, { ...L.SEAT_OUT, yaw: 0 });
  g.act('p0', 'sit'); g.act('p1', 'sit');
  assert.ok(g.s.seat === 'p0' && a.x === L.SEAT.x && a.z === L.SEAT.z);
  g.move('p0', { x: 0, z: 0, yaw: 1 }); assert.ok(a.x === L.SEAT.x && a.yaw === 1);
  g.act('p0', 'cut0'); assert.equal(g.s.live, 1);
  const n = g.s.social.length; g.act('p1', 'push', 'p0'); assert.equal(g.s.social.length, n, 'Schubsen wirkt nicht');
  g.act('p1', 'five', 'p0'); g.act('p0', 'five', 'p1'); assert.equal(g.s.social.at(-1).type, 'five');
  g.act('p0', 'stand'); assert.ok(g.s.seat === null && a.z === L.SEAT_OUT.z);
  g.act('p1', 'sit'); assert.equal(g.s.seat, 'p1'); g.leave('p1'); assert.equal(g.s.seat, null);
});

test('Chef: Sitzende sind sicher, Springen, Ducken und Aufstehen fallen auf', () => {
  const watched = (before) => { const [g, m] = only('boss'); before?.(g); for (let i = 0; i < 30; i++) g.tick(50); assert.ok(!gone(g, m)); return [g, m]; };
  const near = (g) => g.move('p0', { ...L.SEAT_OUT, yaw: 0 });
  const [a, am] = watched((g) => { near(g); g.act('p0', 'sit'); });
  a.act('p0', 'emote', 0); a.tick(50); assert.ok(!gone(a, am));
  a.act('p0', 'stand'); a.tick(50); assert.ok(gone(a, am) && !a.s.news[0].good);
  for (const how of [{ y: 0.3 }, { low: true }]) {
    const [g, m] = watched(), p = g.s.players[1];
    g.move('p1', { x: p.x, z: p.z, yaw: 0, ...how }); g.tick(50);
    assert.ok(gone(g, m) && !g.s.news[0].good);
  }
  const [c, cm] = watched(near); c.act('p0', 'sit'); assert.ok(gone(c, cm), 'Hinsetzen vor seinen Augen');
});

test('Bewegung: unsinnige Werte ändern nichts', () => {
  const g = crew(1), p = g.s.players[0];
  g.move('p0', { x: 1, z: 1, yaw: 0, y: 'x', low: {} }); assert.ok(p.y === 0 && p.low === false && p.x === 1);
  g.move('p0', { x: 1, z: 1, yaw: 0, y: 1e9, low: true }); assert.ok(p.y === 0.6 && p.low === true);
  g.move('p0', { x: 1, z: 1, yaw: 0 }); assert.ok(p.y === 0 && p.low === false);
});

const contest = (n = 5, level = 'normal') => {
  const g = crew(n, 7, level, false, ['quiz', 'finale']); g.tick(50); g.s.rating = 50;
  return [g, g.s.stage, () => g.s.stage.who.forEach((id, k) => { if (id !== LADY) { g.move(id, { ...L.DESKS[k], yaw: Math.PI }); g.act(id, 'desk'); } })];
};
const free = (g) => g.s.players.find((p) => !g.s.stage.who.includes(p.id));

test('Quiz: Kandidaten je nach Crew, Fragenzahl, Pult hält fest', () => {
  for (const [n, humans, count, time] of [[2, 1, 2, 27_300], [3, 1, 2, 27_300], [4, 2, 2, 27_300], [8, 2, 3, 18_200]]) {
    const [, st] = contest(n);
    assert.equal(st.who.filter((w) => w !== LADY).length, humans); assert.deepEqual([st.count, st.time], [count, time]);
  }
  assert.equal(contest(5, 'easy')[1].count, 2); assert.equal(contest(5, 'hard')[1].time, 11_900);
  const [g, st, seat] = contest(), p = g.s.players.find((q) => q.id === st.who[0]);
  g.move(p.id, { x: 0, z: 0, yaw: 0 }); g.act(p.id, 'desk'); assert.ok(!atDesk(g.s, p.id), 'zu weit weg');
  const other = free(g); g.move(other.id, { ...L.DESKS[0], yaw: 0 }); g.act(other.id, 'desk'); assert.ok(!atDesk(g.s, other.id), 'nicht sein Pult');
  seat(); g.move(p.id, { x: 0, z: 0, yaw: 1 }); assert.ok(p.x === L.DESKS[0].x && p.yaw === 1);
  g.act(p.id, 'cut2'); assert.equal(g.s.live, 1);
  const n = g.s.social.length; g.move(other.id, { x: 7, z: -5.35, yaw: 0 }); g.act(other.id, 'push', p.id); assert.equal(g.s.social.length, n);
  g.tick(50); assert.equal(st.phase, 'ask');
});

test('Quiz: Neben jeder Antwort steht ein Emote, das richtige Zeichen gehört zur richtigen Antwort', () => {
  for (let seed = 1; seed < 40; seed++) {
    const g = crew(5, seed, 'normal', false, ['quiz', 'finale']); g.tick(50); const st = g.s.stage;
    st.who.forEach((id, k) => { g.move(id, { ...L.DESKS[k], yaw: Math.PI }); g.act(id, 'desk'); }); g.tick(50);
    assert.ok(new Set(st.signs).size === 3 && st.signs[st.right] === st.sign && st.signs.every((i) => EMOTES[i]));
  }
});
test('Quiz: Nur die Kandidaten sehen die Zuordnung, nur die Regie das Zeichen', () => {
  const [g, st, seat] = contest(), helper = free(g); seat(); g.tick(50);
  const of = (id, here) => contestCard(g.s, id, here).text, marks = st.signs.map((i, k) => `${'ABC'[k]}: ${RIDDLES[st.q].answers[k]} ${EMOTES[i].icon} ${EMOTES[i].name}`);
  for (const id of st.who) for (const m of marks) assert.ok(of(id, 'studio').includes(m), m);
  assert.ok(of(helper.id, 'control').includes(EMOTES[st.sign].name));
  for (const i of st.signs) { assert.ok(!of(helper.id, 'studio').includes(EMOTES[i].name)); if (i !== st.sign) assert.ok(!of(helper.id, 'control').includes(EMOTES[i].name)); }
});
test('Quiz: Die Punkte fürs Vorsagen bekommt, wer zuletzt das richtige Zeichen gezeigt hat', () => {
  const [g, st, seat] = contest(), [a, b] = g.s.players.filter((p) => !st.who.includes(p.id)); seat(); g.tick(50);
  for (const p of [a, b]) g.move(p.id, { x: 5, z: 2.8, yaw: 0 });
  g.act(st.who[0], 'emote', st.sign); assert.equal(st.by, null, 'Kandidaten sagen nicht vor');
  g.act(a.id, 'emote', st.sign); g.act(b.id, 'emote', st.sign); g.act(a.id, 'emote', st.signs[(st.right + 1) % 3]); assert.equal(st.by, b.id);
});
test('Quiz: im laufenden Bild fliegt der Vorsager auf, geduckt nicht', () => {
  const [g, st, seat] = contest(), helper = free(g); seat(); g.tick(50); g.act(helper.id, 'cut0');
  const before = st.sign, r = g.s.rating, spot = { x: 4, z: -3, yaw: 0 };
  g.move(helper.id, spot); assert.ok(inShot(g.s, helper));
  g.act(helper.id, 'emote', st.sign); assert.ok(g.s.rating === r - 4 && st.sign !== before && st.by === null && st.signs[st.right] === st.sign);
  g.move(helper.id, { ...spot, low: true }); g.act(helper.id, 'emote', st.sign); assert.ok(g.s.rating === r - 4 && st.by === helper.id);
});

test('Quiz: richtig, falsch, niemand, Quizmeister und Gleichstand', () => {
  const [g, st, seat] = contest(); seat(); g.tick(50); g.s.rating = 50;
  g.act(st.who[0], 'answer' + (st.right + 1) % 3); assert.ok(g.s.rating === 47 && st.out[0] && st.phase === 'ask');
  g.act(st.who[0], 'answer' + st.right); assert.equal(st.phase, 'ask', 'gesperrt');
  g.act(st.who[1], 'answer' + st.right); assert.ok(g.s.rating === 54 && st.phase === 'pause' && st.points.join() === '0,1');
  while (st.phase === 'pause') g.tick(50);
  // Niemand weiß es: beide daneben, und erst dann ist die Frage zu
  const n = st.n; g.s.rating = 50; g.act(st.who[0], 'answer' + (st.right + 1) % 3); g.act(st.who[1], 'answer' + (st.right + 1) % 3);
  assert.ok(g.s.rating < 42 && st.phase === 'pause' && st.n === n && !g.s.news.find((x) => x.type === 'quiz').good);
  const wrongAll = (h, y) => { if (y.phase === 'ask') y.who.forEach((id) => h.act(id, 'answer' + (y.right + 1) % 3)); };
  while (st.phase !== 'done') { g.s.rating = 50; wrongAll(g, st); g.tick(50); }
  assert.match(g.s.master, new RegExp('Quizmeister: P\\d mit 1')); assert.ok(!atDesk(g.s, st.who[1]));
  while (g.s.phase === 'running') { g.s.rating = 50; g.tick(50); } assert.equal(g.s.newspaper.master, g.s.master);
  const [h, x, sit] = contest(); sit(); while (x.phase !== 'done') { h.s.rating = 50; wrongAll(h, x); h.tick(50); } assert.match(h.s.master, /Ziege/);
});

test('Quiz: wer fehlt oder geht, wird ersetzt, und nichts bleibt hängen', () => {
  const [g, st] = contest(); while (st.left > -5000) g.tick(50);
  assert.ok(st.phase === 'call' && st.who[0] !== LADY, 'wer nicht kommt, bleibt gerufen');
  g.leave(st.who[0]); g.tick(50); assert.ok(st.who[0] === LADY && st.phase === 'call', 'Frau Krawuttke springt ein, der Zweite muss noch kommen');
  g.leave(st.who[1]); g.tick(50); assert.ok(st.who[1] === null && st.out[1] && st.phase === 'ask');
  for (let i = 0; i < 80 && st.phase === 'ask'; i++) { g.s.rating = 50; g.tick(50); }
  assert.notEqual(st.phase, 'ask', 'sie antwortet nach drei Sekunden');
  while (st.phase !== 'done') { g.s.rating = 50; catchUp(g); g.tick(50); }
  const [h, x, seat] = contest(); seat(); h.tick(50); h.s.rating = 50; h.leave(x.who[1]); h.tick(50);
  assert.ok(x.who[1] === LADY && h.s.rating > 49);
  while (h.s.phase === 'running') { h.s.rating = 50; catchUp(h); h.tick(50); }
  const [c, y, sit] = contest(3); sit(); c.tick(50); let lady = 0;
  while (y.phase !== 'done') { c.s.rating = 50; catchUp(c); c.tick(50); if (y.phase === 'ask' && y.out[1]) lady++; assert.ok(y.phase !== 'ask' || !y.out[1] || y.left <= 0, 'sie wartet, bis die Zeit um ist'); }
});

test('Quiz: ohne Kandidaten, die gehen, bleibt keine Frage offen, und Frau Krawuttke antwortet binnen drei Sekunden', () => {
  const [g, st, seat] = contest(); seat(); g.tick(50); assert.equal(st.phase, 'ask');
  g.leave(st.who[0]); g.leave(st.who[1]); g.tick(50);
  assert.ok(st.who[0] === LADY && st.who[1] === null && st.out[1] && st.left > 0);
  let ms = 0; while (st.phase === 'ask' && ms < 4000) { g.s.rating = 50; g.tick(50); ms += 50; }
  assert.notEqual(st.phase, 'ask'); assert.ok(ms <= 3100, `${ms} ms`);
});

test('Quiz: Frau Krawuttke wartet, bis die Zeit um ist, und antwortet dann nach drei Sekunden', () => {
  const [g, st, seat] = contest(2), k = st.who.indexOf(LADY); seat(); g.tick(50);
  assert.equal(st.phase, 'ask');
  while (st.left > 0) { g.s.rating = 50; g.tick(50); assert.ok(st.phase === 'ask' && !st.out[k], 'sie wartet, bis die Zeit um ist'); }
  let ms = 0; while (st.phase === 'ask' && !st.out[k] && ms < 5000) { g.s.rating = 50; g.tick(50); ms += 50; }
  assert.ok(ms >= 2900 && ms <= 3150, `${ms} ms`);
});
test('Quiz: ist der Mensch schon raus, zählt Frau Krawuttke ihre drei Sekunden sofort', () => {
  const [g, st, seat] = contest(2), k = st.who.indexOf(LADY), human = 1 - k; seat(); g.tick(50);
  g.act(st.who[human], 'answer' + (st.right + 1) % 3);
  assert.ok(st.out[human] && st.left > 0 && st.phase === 'ask');
  let ms = 0; while (st.phase === 'ask' && !st.out[k] && ms < 5000) { g.s.rating = 50; g.tick(50); ms += 50; }
  assert.ok(ms >= 2900 && ms <= 3150 && st.left > 0, `${ms} ms`);
});

test('Quiz: der Chef hält alles an, Kandidaten sind sicher', () => {
  const [g, st, seat] = contest(); seat(); g.tick(50); g.spawn('boss'); const m = g.s.mishaps[0];
  while (m.phase === 'warn') g.tick(50);
  for (let i = 0; i < 30; i++) g.tick(50);
  const left = st.left; g.act(st.who[0], 'emote', 0); g.act(st.who[0], 'answer' + st.right); g.tick(50);
  assert.ok(!gone(g, m) && st.left === left && st.phase === 'ask');
});

test('Quiz: Fragen stehen genauso in lines.json', async () => {
  const lines = JSON.parse(await readFile(new URL('./speech/lines.json', import.meta.url)));
  assert.deepEqual(lines.hostContest, RIDDLES.map((q) => q.text)); assert.equal(lines.hostWeather.length, PLACES.length);
  assert.ok(RIDDLES.every((q) => new Set(q.answers).size === 3));
});

test('Sätze der Einspieler stehen genauso in lines.json, jede Rubrik hat Moderatorentexte', async () => {
  const lines = JSON.parse(await readFile(new URL('./speech/lines.json', import.meta.url)));
  CLIPS.forEach((c, i) => assert.deepEqual(lines[`clip${i + 1}`], c.lines.map((l) => l.text)));
  for (const r of Object.values(RUBRICS)) assert.ok(lines[r.lines]?.length >= 2, r.lines);
});

test('Studiogast: kommt durch die Tür, sitzt, geht wieder und läuft durch nichts hindurch', () => {
  const g = { from: 32_000, until: 97_000 }, at = (t) => L.guestAt(g, t);
  assert.equal(at(29_000), null);
  assert.ok(at(32_000).x > 13.2 && !at(32_000).seated, 'beginnt vor der Tür');
  assert.ok(at(40_000).seated, 'sitzt, bevor das Gespräch beginnt');
  assert.ok(at(96_999).seated && !at(97_100).seated);
  assert.equal(at(106_000), null, 'ist wieder draußen');
  for (let t = 32_000; t < 106_000; t += 50) {
    const p = at(t);
    if (!p || p.x > 12.6) continue; // in der Tür
    const free = L.collide({ x: p.x, z: p.z });
    assert.ok(L.distance(free, p) < 1e-6, `stößt an bei ${p.x.toFixed(2)}/${p.z.toFixed(2)}`);
    assert.ok(L.distance(p, L.BOSS_SPOT) > 0.8, 'Platz für den Chef');
  }
});

test('Quiz: Frau Krawuttke kommt an beide Pulte, ohne etwas zu streifen', () => {
  for (const k of [0, 1]) for (let t = 0; t < 16_000; t += 50) {
    const p = L.guestAt({ from: 0, until: 1e6 }, t, L.deskPath(k)); if (!p || p.x > 12.6) continue;
    const free = L.collide({ x: p.x, z: p.z }, 0.25, [L.setBox(L.SET_SPOT)]); assert.ok(L.distance(free, p) < 1e-6, `stößt an bei ${p.x.toFixed(2)}/${p.z.toFixed(2)}`);
    if (t > 12_000) assert.ok(L.distance(p, L.DESKS[k]) < 0.01);
  }
});

test('Ladebildschirm: zählt nur vorwärts, wartet auf alle Gruppen und bleibt nicht an Fehlern hängen', async () => {
  const seen = [], p = createProgress({ a: { share: 1, text: 'A' }, b: { share: 3, text: 'B' } }, (x) => seen.push(x));
  assert.deepEqual(p.progress(), { value: 0, text: 'A', done: false });
  await p.loadAll('b', [Promise.resolve(), Promise.resolve()]);
  assert.deepEqual(p.progress(), { value: 0.75, text: 'A', done: false });
  const warn = console.warn; console.warn = () => {};
  await p.loadAll('a', [Promise.reject(new Error('weg')), Promise.resolve()]);
  console.warn = warn;
  assert.deepEqual(p.progress(), { value: 1, text: '', done: true });
  assert.ok(seen.every((x, i) => !i || x.value >= seen[i - 1].value));
  await p.loadAll('b', [Promise.resolve(), Promise.resolve()]); // das Klanglabor lädt Aufnahmen neu
  assert.ok(p.progress().done);
  const empty = createProgress({ a: { share: 1, text: 'A' } });
  await empty.loadAll('a', []);
  assert.ok(empty.progress().done);
  for (const part of Object.values(PARTS)) assert.ok(part.share > 0 && part.text);
});

const show = (act, n = 4, level = 'normal', seat = true) => {
  const g = crew(n, 7, level, false, ['guest', 'finale'], act);
  g.tick(50); g.s.rating = 50;
  const who = g.s.stage.who;
  if (seat) { g.move(who, { ...L.GUEST_OUT, yaw: 0 }); g.act(who, 'chair'); }
  return { g, st: g.s.stage, who, crewmates: g.s.players.filter((p) => p.id !== who).map((p) => p.id) };
};
const pass = (g, ms, keep) => { for (let t = 0; t < ms; t += 50) { g.tick(50); if (keep) g.s.rating = 50; } };

test('Studiogast: wird ausgelost, nie zweimal derselbe, muss zum Sessel', () => {
  const { g, st, who } = show('quiz', 4, 'normal', false);
  assert.ok(st.phase === 'call' && st.total === Math.round(CALL * LEVELS.normal.time) && g.s.lady === null);
  g.move(who, { x: 9, z: 3, yaw: 0 }); g.act(who, 'chair'); assert.equal(onChair(g.s), null, 'zu weit weg');
  const other = g.s.players.find((p) => p.id !== who).id;
  g.move(other, { ...L.GUEST_OUT, yaw: 0 }); g.act(other, 'chair'); assert.equal(onChair(g.s), null, 'nur der Aufgerufene');
  g.move(who, { ...L.GUEST_OUT, yaw: 0 }); g.act(who, 'chair');
  assert.ok(onChair(g.s) === who && st.phase === 'show');
  const p = g.s.players.find((q) => q.id === who);
  g.move(who, { x: 0, z: 0, yaw: 2 }); assert.ok(p.x === L.GUEST.x && p.yaw === 2);
  g.act(who, 'cut0'); assert.equal(g.s.live, 1, 'arbeiten geht nicht');
  const n = g.s.social.length; g.move(other, { ...L.GUEST_OUT, yaw: 0 }); g.act(other, 'push', who); assert.equal(g.s.social.length, n);
  g.s.phase = 'over'; g.start(); g.tick(50); assert.notEqual(g.s.stage.who, who);
});

test('Studiogast: bis zwei Leute kommt Frau Krawuttke, sonst springt sie ein', () => {
  const two = crew(2, 7, 'normal', false, ['guest', 'finale'], 'quiz'); two.tick(50);
  assert.ok(two.s.stage === null && two.s.lady.from === 0);
  const { g, st } = show('quiz', 3, 'normal', false);
  pass(g, Math.round(CALL * LEVELS.normal.time) + 50);
  assert.ok(st.phase === 'call' && st.left < 0 && !g.s.lady, 'der Gast kommt noch, also springt niemand ein');
  g.leave(st.who); g.tick(50);
  assert.ok(st.phase === 'sub' && g.s.lady.from >= Math.round(CALL * LEVELS.normal.time) && g.s.lady.until === 65_000 && !g.s.news[0].good);
  let spoke = false; for (let i = 0; i < 800; i++) { g.tick(50); g.s.rating = 50; spoke ||= g.s.speaker === 'guest'; }
  assert.ok(spoke, 'das Gespräch läuft trotzdem');
});

test('Studiogast: Verlassen, Publikumsplatz und Ziege machen keinen Ärger', () => {
  for (const seat of [true, false]) {
    const { g, st, who } = show('quiz', 4, 'normal', seat), r = g.s.rating;
    g.leave(who); g.tick(50);
    assert.ok(st.phase === 'done' && onChair(g.s) === null && Math.abs(g.s.rating - r) < 0.1);
    pass(g, 70_000); assert.equal(g.s.stage, null);
  }
  const g = crew(3, 7, 'normal', false, ['intro', 'guest', 'finale'], 'quiz');
  for (const p of g.s.players) p.item = 'extinguisher';
  g.s.seat = 'p0'; g.s.cast = ['p1']; g.spawn('goat');
  const goat = g.s.mishaps[0]; Object.assign(goat, { phase: 'on', left: 90_000, total: 90_000, holder: 'p2', x: 4, z: 2 });
  while (!g.s.stage) { g.tick(50); g.s.rating = 50; }
  const who = g.s.stage.who, p = g.s.players.find((q) => q.id === who);
  assert.ok(p.item === null && g.s.seat !== who && goat.holder !== who);
});

test('Kreuzverhör: Schild holen, hochhalten, vorlesen', () => {
  const { g, st, who, crewmates: [a, b] } = show('quiz');
  assert.ok(st.count === 3 && st.total === 19_500 && new Set(st.signs).size === 3 && st.signs.includes(st.right));
  const right = st.signs.indexOf(st.right), wrong = (right + 1) % 3, holder = g.s.players.find((p) => p.id === a);
  g.act(who, 'sign' + right); assert.ok(!g.s.players.some((p) => p.item), 'der Gast holt nichts');
  g.act(a, 'sign' + right); assert.equal(holder.item, 'sign:' + st.right);
  g.act(b, 'sign' + right); assert.equal(g.s.players.find((p) => p.id === b).item, null, 'jedes Schild gibt es einmal');
  g.move(a, { x: -2.4, z: 6, yaw: 0 }); g.act(who, 'read', a); assert.equal(st.step, 'ask', 'zu weit weg');
  g.act(a, 'stow'); g.act(a, 'sign' + wrong); g.move(a, { x: 1, z: 1, yaw: 0 }); let r = g.s.rating;
  g.act(who, 'read', a); assert.ok(g.s.rating === r - 3 && st.step === 'ask' && holder.item === null);
  g.act(a, 'sign' + right); r = g.s.rating; g.act(b, 'read', a); assert.equal(st.step, 'ask', 'nur der Gast liest');
  g.act(who, 'read', a); assert.ok(g.s.rating === r + 7 && st.step === 'pause' && holder.item === null);
  const topic = st.topic; pass(g, 1600); assert.ok(st.step === 'ask' && st.n === 2 && st.topic !== topic);
  pass(g, 19_550, true); assert.ok(st.step === 'ask' && st.left < 0, 'die Antwort bleibt offen, nichts wird abgezogen');
  g.act(who, 'read', 'nix'); g.act(who, 'read', {}); g.act(a, 'sign9');
  pass(g, 20_000, true); assert.ok(st.step === 'ask' && st.phase === 'show' && onChair(g.s) === who);
  g.leave(who); g.tick(50); assert.ok(st.phase === 'done' && onChair(g.s) === null);
});

test('Studiogast: der Senderchef hält den Auftritt an und lässt den Gast in Ruhe', () => {
  const { g, st, who, crewmates: [a] } = show('quiz');
  g.act(a, 'sign' + st.signs.indexOf(st.right)); g.move(a, { x: 1, z: 1, yaw: 0 });
  g.spawn('boss'); const m = g.s.mishaps[0]; while (m.phase === 'warn') g.tick(50);
  pass(g, 1500); const left = st.left;
  g.act(who, 'emote', 0); g.act(who, 'read', a); g.move(who, { x: 0, z: 0, yaw: 1 }); g.tick(50);
  assert.ok(g.s.mishaps.includes(m) && st.left === left && st.step === 'ask');
  assert.equal(show('quiz', 3).st.count, 2); assert.equal(show('quiz', 6, 'easy').st.count, 2); assert.equal(show('quiz', 6, 'hard').st.total, 12_750);
});

const onAir = (n = 2, rundown = ['cooking', 'finale']) => { const g = crew(n, 7, 'normal', false, rundown, null, true); g.tick(50); g.s.rating = 50; return g; };
const IN = { ...L.STAGE_SPOT, yaw: 0 };

test('Im Bild: Kamera sieht den Tisch, aber keine Arbeitswege', () => {
  const cams = freshCams(), on = (i, at) => ({ ...cams[i], ...poseFor(i, at) });
  assert.ok(sees(1, cams[1], L.HOST.x, L.HOST.z) && sees(0, on(0, L.GUEST), L.GUEST.x, L.GUEST.z) && sees(1, cams[1], IN.x, IN.z));
  const paths = [[-0.4, 2.2], [-2.2, 0], [-2.4, 3.4], [-2.4, 4.6], [1.1, 3.7], [5, 2], [8.2, 2.3], [-1.9, 1.6], [-1.9, -1.6]];
  for (const cam of [0, 1, 2]) for (const at of [cams[cam], on(cam, L.GUEST), on(cam, L.SET_SPOT)]) for (const [x, z] of paths) assert.ok(!sees(cam, at, x, z), `Kamera ${cam + 1} sieht ${x}/${z}`);
  const g = onAir(), p = g.s.players[0];
  g.move('p0', IN); assert.ok(inShot(g.s, p));
  g.s.cams[1].broken = true; assert.ok(!inShot(g.s, p));
  g.move('p0', { x: -4, z: -3, yaw: 0 }); g.s.cams[1].broken = false; g.s.live = 2; assert.ok(!inShot(g.s, p), 'nicht durch die Wand');
});

test('Im Bild: Hinweis nach einer halben Sekunde, Ansprache nach zwei, im Praktikum später', () => {
  assert.equal(WARN, 500);
  assert.deepEqual(['easy', 'normal', 'hard'].map((x) => LEVELS[x].caught), [3500, 2000, 2000]);
  const g = onAir(); g.move('p0', IN); pass(g, 1900); assert.ok(!g.s.spot); pass(g, 200); assert.equal(g.s.spot?.who, 'p0');
});

test('Im Bild: Warnung, Aufruf, Emote auf der Bühne', () => {
  const g = onAir(), p = g.s.players[0];
  g.move('p0', IN); pass(g, WARN); assert.ok(p.shot >= WARN && !g.s.spot);
  g.move('p0', { ...IN, low: true }); pass(g, 1000); assert.ok(p.shot < 100, 'geduckt unsichtbar');
  g.move('p0', IN); pass(g, LEVELS.normal.caught + 100); assert.ok(g.s.spot.who === 'p0' && g.s.spot.total === Math.round(TIME * LEVELS.normal.time));
  const r = g.s.rating, want = g.s.spot.emote;
  g.act('p0', 'emote', (want + 1) % EMOTES.length); g.act('p1', 'emote', want); assert.ok(g.s.spot);
  g.move('p0', { x: 5, z: 2, yaw: 0 }); g.act('p0', 'emote', want); assert.ok(g.s.spot, 'nur vor dem Tisch');
  g.move('p0', IN); g.act('p0', 'emote', want); assert.ok(!g.s.spot && g.s.rating === r + 7);
  pass(g, 10_000); assert.ok(!g.s.spot && p.shot === 0, 'danach ist Ruhe');
});

test('Im Bild: Sprung fällt sofort auf, Nichtstun kostet, Weggehen beendet es', () => {
  const g = onAir();
  g.move('p0', { ...IN, y: 0.3 }); g.tick(50); assert.equal(g.s.spot?.who, 'p0');
  pass(g, Math.round(TIME * LEVELS.normal.time) + 50); assert.ok(!g.s.spot && !g.s.news[0].good);
  const h = onAir(); h.move('p0', { ...IN, y: 0.3 }); h.tick(50); h.leave('p0'); h.tick(50); assert.equal(h.s.spot, null);
  const k = onAir(); k.s.spots = 2; k.move('p0', IN); pass(k, 6000); assert.ok(!k.s.spot && k.s.players[0].shot === 0, 'höchstens zweimal');
  const f = onAir(2, ['clip', 'finale']); f.act('p1', 'film'); f.move('p0', IN); pass(f, 5000); assert.ok(!f.s.spot, 'nicht im Einspieler');
});

test('Im Bild: Arbeit wird nicht bestraft', () => {
  const calm = (change, rundown) => { const g = onAir(3, rundown); change(g); g.move('p0', IN); for (let i = 0; i < 120; i++) { change(g); g.tick(50); g.s.rating = 50; } assert.ok(!g.s.spot, change.toString()); };
  calm((g) => { if (!g.s.mishaps.length) g.spawn('fire'); Object.assign(g.s.mishaps[0], { phase: 'on', left: 9000 }); g.s.players[0].item = 'extinguisher'; });
  calm((g) => { if (!g.s.mishaps.length) g.spawn('fire'); g.s.mishaps[0].phase = 'on'; g.s.mishaps[0].left = 9000; });
  calm((g) => { if (g.s.stage) { g.s.stage.phase = 'offer'; g.s.stage.left = 9000; } g.s.players[0].item = 'duck'; }, ['shopping', 'finale']);
});

test('Zaubertrick: ablenken, geduckt schmuggeln, ziehen', () => {
  const { g, st, who, crewmates: [a, b] } = show('magic');
  const p = g.s.players.find((q) => q.id === a), under = { ...L.UNDER, z: -3.3, yaw: 0, low: true };
  assert.ok(st.count === 2 && st.want && !st.hidden);
  g.act(who, propOf(st.want)); assert.ok(!g.s.players.some((q) => q.item));
  g.act(a, propOf(st.want)); assert.equal(p.item, st.want);
  g.move(a, under); g.act(a, 'hide'); assert.ok(!st.hidden, 'erst ablenken');
  g.act(who, 'emote', 0); g.move(a, { ...under, low: false }); g.act(a, 'hide'); assert.ok(!st.hidden, 'nur geduckt');
  g.move(a, under); g.act(b, 'pull'); g.act(who, 'pull'); assert.equal(st.step, 'ask');
  g.act(a, 'hide'); assert.ok(st.hidden && !p.item);
  const r = g.s.rating; g.act(a, 'pull'); assert.equal(st.step, 'ask', 'nur der Gast zieht');
  g.act(who, 'pull'); assert.ok(g.s.rating === r + 7 && st.step === 'pause' && st.shown);
  const first = st.want; pass(g, 1600); assert.ok(st.step === 'ask' && st.want !== first && !st.hidden);
  const wrong = PROPS.find((x) => x.id !== st.want).id;
  g.act(a, propOf(wrong)); g.act(who, 'emote', 0); const q = g.s.rating; g.act(a, 'hide'); assert.ok(g.s.rating === q - 3 && !p.item && !st.hidden);
  assert.equal(show('magic', 5).st.count, 3);
});

test('Zaubertrick: aufrecht im Bild fliegt der Trick auf', () => {
  const { g, st, crewmates: [a] } = show('magic'), p = g.s.players.find((q) => q.id === a);
  g.s.live = 1; g.s.cams[1] = freshCams()[1];
  g.act(a, propOf(st.want)); g.move(a, { ...IN, low: true }); pass(g, 1500); assert.equal(p.item, st.want);
  g.move(a, IN); pass(g, 800); assert.ok(p.item === null && !g.s.news[0].good);
});

test('Turm: Reihenfolge, Kippen, Halten', () => {
  const { g, st, who, crewmates: [a] } = show('tower'), p = g.s.players.find((q) => q.id === a);
  const bring = (id) => { g.move(a, { ...L.GUEST_OUT, yaw: 0 }); g.act(a, propOf(id)); g.act(a, 'stack'); };
  let r = g.s.rating; bring(st.order[1]); assert.ok(g.s.rating === r - 3 && !st.tower.length && !p.item);
  r = g.s.rating; bring(st.order[0]); assert.ok(g.s.rating === r + 2 && st.tower.length === 1);
  g.act(a, propOf(st.order[0])); assert.equal(p.item, null, 'steckt schon im Turm');
  bring(st.order[1]); g.act(a, 'drop'); assert.equal(st.tower.length, 2, 'nur der Gast lässt fallen');
  r = g.s.rating; g.act(who, 'drop'); g.act(who, 'drop'); assert.ok(st.tower.length === 1 && g.s.rating === r - 3, 'nicht zweimal auf einmal');
  g.act(who, 'lean', 0.5); assert.equal(st.lean, 0.5); g.act(who, 'lean', 'x'); g.act(who, 'lean', 99); assert.equal(st.lean, 1);
  for (const id of st.order.slice(1)) bring(id);
  assert.equal(st.tower.length, 4); r = g.s.rating; pass(g, 4100); assert.ok(g.s.rating > r + 6 && st.phase === 'done');
  const late = show('tower'); pass(late.g, 61_000, true); assert.ok(late.st.phase === 'show' && late.st.left < 0, 'der Turm bleibt offen');
});

test('Jonglieren: Wunsch fangen, fallen lassen, oben halten', () => {
  const { g, st, who, crewmates: [a] } = show('juggle'), p = g.s.players.find((q) => q.id === a);
  const toss = (id) => { g.move(a, { x: 1, z: -1, yaw: 0 }); g.act(a, propOf(id)); g.act(a, 'toss'); };
  assert.ok(st.air.length === 1 && st.wish && !st.air.includes(st.wish));
  g.act(who, 'drop'); assert.equal(st.air.length, 1, 'eine bleibt immer');
  const wrong = PROPS.find((x) => x.id !== st.wish && !st.air.includes(x.id)).id;
  let r = g.s.rating; toss(wrong); assert.ok(st.flight.kind === 'wrong' && st.flight.item === wrong && callOf(st)); assert.ok(g.s.rating === r - 3 && !p.item && st.air.length === 1);
  r = g.s.rating; toss(st.wish); assert.ok(g.s.rating === r + 3 && st.air.length === 2);
  r = g.s.rating; g.act(who, 'drop'); assert.ok(st.air.length === 1 && g.s.rating === r - 2);
  while (st.air.length < 4) toss(st.wish);
  assert.ok(st.wish === null && st.flight.kind === 'catch' && callOf(st) === ''); r = g.s.rating; pass(g, 6100); assert.ok(g.s.rating > r + 7 * worth(r) - 0.5 && st.phase === 'done');
});

test('Geschick: Turm kippt ohne Gegenlenken, Takt will getroffen werden', () => {
  const run = (act, st, play) => { const sent = []; let t = 0; const rig = createRig((what) => sent.push(what), () => t / 625); for (; t < 20_000; t += 16) play(rig, rig.step({ act, ...st }, 0.016, t, ...(rig.want ?? [0, 0])), t); return sent.filter((x) => x === 'drop').length; };
  const four = { tower: [1, 2, 3, 4], air: [1, 2, 3, 4] };
  assert.ok(run('tower', four, () => {}) > 0);
  assert.equal(run('tower', four, (rig, x) => { rig.want = [x > 0.02, x < -0.02]; }), 0);
  assert.ok(run('juggle', four, () => {}) > 0);
  let beat = -1; assert.equal(run('juggle', four, (rig, x, t) => { const k = Math.round(t / 625); if (k !== beat && Math.abs(t / 625 - k) < 0.05) { beat = k; rig.key(k % 2 ? 1 : -1); } }), 0);
});

test('Sätze für die Gastauftritte stehen in lines.json', async () => {
  const lines = JSON.parse(await readFile(new URL('./speech/lines.json', import.meta.url)));
  PLACES.forEach((name, i) => assert.ok(lines.hostWeather[i].includes(name), name));
  assert.deepEqual(lines.hostQuiz, QUESTIONS.flat());
  for (const [pool, n] of Object.entries({ hostCall: 4, hostMissing: 2, hostMagic: 3, hostTower: 3, hostJuggle: 3, hostSpot: 4, hostPraise: 3 })) assert.equal(lines[pool]?.length, n, pool);
});

// Zwei Rubriken mit Umbau dazwischen, der Umbau hat gerade begonnen
const rebuild = (n = 3, ids = ['cooking', 'change', 'shopping', 'finale']) => {
  const g = crew(n, 7, 'normal', false, ids);
  g.s.t = g.s.rundown[0].until - 50; g.tick(50); g.s.rating = 50; g.s.news = []; g.s.curtain.open = true;
  return { g, c: g.s.change, set: (id) => g.s.sets.find((k) => k.id === id) };
};
// Geht zu Fuß zum Ziel und schiebt, was er festhält
const walkTo = (g, id, x, z, speed = 1.9) => {
  const p = g.s.players.find((q) => q.id === id);
  for (let i = 0; i < 600 && L.distance(p, { x, z }) > 0.05; i++) { const d = L.distance(p, { x, z }), m = Math.min(d, speed * 0.05); g.move(id, { x: p.x + (x - p.x) / d * m, z: p.z + (z - p.z) / d * m, yaw: 0 }); g.tick(50); g.s.rating = 50; }
};

test('Umbau: am Anfang steht die richtige Kulisse auf der Bühne', () => {
  const at = (ids) => place(ids.map((id, n) => ({ id, n }))).filter((k) => k.at === 'stage').map((k) => k.id);
  assert.deepEqual(at(['intro', 'cooking', 'change', 'guest', 'finale']), ['kitchen']);
  assert.deepEqual(at(['intro', 'shopping', 'change', 'cooking', 'finale']), ['stand']);
  assert.deepEqual(at(['intro', 'guest', 'change', 'cooking', 'finale']), []);
  for (const k of place([])) assert.ok(!L.hitsSolid(k), `${k.id} passt ins Lager`);
  assert.ok(!L.hitsSolid(L.SET_SPOT));
});

test('Umbau: alte hinaus, neue hinein, dann geht es sofort weiter', () => {
  const { g, c, set } = rebuild(), end = showTime(g.s.rundown);
  assert.ok(c.phase === 'on' && c.old === 'kitchen' && c.next === 'stand' && g.s.stage === null);
  g.move('p0', { x: 7, z: -4.5, yaw: 0 }); g.act('p0', 'grab', 'kitchen'); assert.ok(heldBy(g.s, 'p0') && set('kitchen').at === 'way');
  walkTo(g, 'p0', 14, -4.5); assert.ok(set('kitchen').x > 14.5, 'passt durchs Tor');
  walkTo(g, 'p0', 14.6, -6.2); walkTo(g, 'p0', 15.5, -6.2);
  assert.ok(set('kitchen').at === 'depot' && !heldBy(g.s, 'p0'), 'rastet ein und lässt los');
  g.move('p0', { x: 15.2, z: -4.9, yaw: 0 }); g.act('p0', 'grab', 'kitchen'); assert.ok(!heldBy(g.s, 'p0'), 'was richtig steht, bleibt stehen');
  g.move('p0', { x: 15.7, z: -4.2, yaw: 0 }); g.act('p0', 'grab', 'stand');
  const r = g.s.rating; walkTo(g, 'p0', 7.2, -3.8);
  assert.ok(set('stand').at === 'stage' && set('stand').x === L.SET_SPOT.x);
  assert.ok(c.phase === 'done' && g.s.news[0].type === 'change' && g.s.news[0].good);
  assert.ok(showTime(g.s.rundown) < end); g.s.rundown.forEach((x, i) => assert.equal(x.from, i ? g.s.rundown[i - 1].until : 0));
  g.tick(50); assert.equal(g.s.stage?.kind, 'shopping');
  assert.ok(r > 0);
});

test('Umbau: zu zweit geht es schneller, wer zu weit weg ist, packt nicht an', () => {
  const far = (n) => { const { g, set } = rebuild(); g.move('p2', { x: 0, z: 0, yaw: 0 }); g.act('p2', 'grab', 'kitchen'); assert.ok(!heldBy(g.s, 'p2'));
    for (let i = 0; i < n; i++) { g.move('p' + i, { x: 7, z: -4.8 + i * 0.6, yaw: 0 }); g.act('p' + i, 'grab', 'kitchen'); }
    for (let i = 0; i < n; i++) g.move('p' + i, { x: 8.5, z: -4.8 + i * 0.6, yaw: 0 });
    for (let k = 0; k < 10; k++) g.tick(50);
    return set('kitchen').x; };
  assert.ok(far(2) > far(1));
});

test('Umbau: Loslassen, Weglaufen, Verlassen, Feuer', () => {
  const { g, set } = rebuild(), k = set('kitchen');
  const grab = (id) => { g.move(id, { x: k.x - 1.3, z: k.z, yaw: 0 }); g.act(id, 'grab', 'kitchen'); };
  grab('p0'); g.act('p0', 'letgo'); assert.equal(k.holders.length, 0);
  grab('p0'); g.move('p0', { x: 0, z: 3, yaw: 0 }); g.tick(50); assert.equal(k.holders.length, 0, 'losgerissen');
  grab('p0'); g.leave('p0'); g.tick(50); assert.equal(k.holders.length, 0);
  g.spawn('fire'); grab('p1'); assert.equal(k.holders.length, 0, 'erst löschen');
  const p1 = () => g.s.players.find((q) => q.id === 'p1');
  g.s.mishaps = []; p1().item = 'extinguisher'; grab('p1'); assert.equal(k.holders.length, 1); assert.equal(p1().item, null);
  g.act('p1', 'grab', 'quatsch'); g.act('p1', 'grab'); g.act('p1', 'letgo');
});

test('Umbau: zu langsam wartet die Crew, die Zeit läuft über, nichts räumt sich selbst auf, im Einspieler läuft die Zeit schon', () => {
  const { g, c, set } = rebuild(); g.s.level = 0;
  while (c.left >= -30_000) { g.s.rating = 50; g.tick(50); }
  g.s.rating = 50; g.tick(50);
  assert.ok(g.s.rating < 50 && c.phase === 'on' && c.left < 0, 'Überziehen kostet, der Umbau bleibt offen');
  assert.ok(set('stand').at === 'depot' && set('kitchen').at === 'stage', 'nichts wird von selbst umgestellt');
  Object.assign(set('stand'), { ...L.SET_SPOT, at: 'stage' }); Object.assign(set('kitchen'), { ...L.DEPOT.kitchen, at: 'depot' });
  g.s.rating = 50; g.tick(50);
  assert.equal(c.phase, 'done');
  g.tick(50);
  assert.equal(g.s.stage.kind, 'shopping');
  const d = rebuild(3, ['cooking', 'clip', 'change', 'guest', 'finale']);
  assert.ok(d.g.s.stage.kind === 'clip' && d.c.phase === 'on' && d.c.next === null && d.c.total === 39_000);
  Object.assign(d.set('kitchen'), { ...L.DEPOT.kitchen, at: 'depot' }); d.g.tick(50);
  assert.equal(d.c.phase, 'done');
  const change = d.g.s.rundown.find((x) => x.id === 'change'); assert.equal(change.until, change.from, 'entfällt ganz');
  while (d.g.s.stage?.kind === 'clip') { d.g.s.rating = 50; d.g.tick(50); if (['wait', 'black'].includes(d.g.s.stage?.phase)) d.g.act('p0', 'film'); }
  assert.ok(segmentAt(d.g.s.rundown, d.g.s.t).id === 'guest');
});

test('Umbau: im laufenden Bild schieben kostet einmal, auf die Bühne holt einen niemand', () => {
  const { g, c, set } = rebuild(), k = set('kitchen');
  g.act('p1', 'cut0'); const spot = [[5, -3], [4, -3], [6, -3.2], [7, -3.4]].map(([x, z]) => ({ x, z })).find((q) => sees(0, g.s.cams[0], q.x, q.z));
  g.move('p0', { x: 7, z: -4.5, yaw: 0 }); g.act('p0', 'grab', 'kitchen');
  k.holders[0].dx = k.x - spot.x; k.holders[0].dz = k.z - spot.z;
  g.move('p0', { ...spot, yaw: 0 }); g.tick(50);
  assert.ok(c.seen && g.s.news[0].type === 'silly'); const n = g.s.news.length;
  pass(g, 500, true); assert.ok(g.s.news.length === n && !g.s.players[0].shot);
});

test('Kulissen schieben Leute zur Seite, aber nie durch eine Wand', () => {
  const box = [L.setBox(L.SET_SPOT)], p = L.collide({ x: 8.3, z: -4.2 }, 0.3, box);
  assert.ok(p.z >= -3.71);
  const q = L.collide({ x: 17.9, z: -6.9 }, 0.3, [L.setBox(L.DEPOT.kitchen)]);
  assert.ok(q.x <= 17.91 && q.z >= -6.71);
});

const sky = (n = 4, level = 'normal') => { const g = crew(n, 11, level, false, ['weather', 'finale']); g.tick(50); g.s.rating = 50; g.s.players.forEach((p, i) => g.move(p.id, { x: 5 + i * 0.5, z: 3, yaw: 0 })); return g; };

test('Wetter: beide Effekte zugleich, dann der nächste Ort', () => {
  const g = sky(), st = g.s.stage, first = st.place;
  assert.ok(st.count === 3 && st.time === 20_800 && st.map.length === 5 && st.needs.length === 2);
  assert.equal(new Set(st.map.map((m) => m.place)).size, 5);
  st.needs = ['sun', 'thunder'];
  g.act('p0', 'sun'); pass(g, HOLD + 200, true); assert.equal(st.phase, 'ask', 'einer allein reicht nicht');
  g.act('p1', 'thunder'); g.s.rating = 50; pass(g, HOLD + 50); assert.ok(st.phase === 'pause' && g.s.rating > 56.5 && g.s.news[0].good);
  pass(g, 2600, true); assert.ok(st.phase === 'ask' && st.n === 2 && st.place !== first && !running(st, g.s.t).length);
});

test('Wetter: falscher Effekt kostet und muss auslaufen, Zeit um kostet mehr', () => {
  const g = sky(), st = g.s.stage; st.needs = ['sun', 'thunder'];
  g.act('p0', 'wind'); assert.equal(g.s.rating, 47); g.act('p0', 'wind'); assert.equal(g.s.rating, 47, 'nur einmal, solange er läuft');
  g.act('p0', 'sun'); g.act('p1', 'thunder'); pass(g, HOLD + 200, true); assert.equal(st.phase, 'ask', 'der Wind stört');
  pass(g, LASTS - HOLD, true); g.act('p0', 'sun'); g.act('p1', 'thunder'); pass(g, HOLD + 100, true); assert.equal(st.phase, 'pause');
  const h = sky(5), r = h.s.stage; for (let i = 0; i < 600; i++) { h.s.rating = 50; h.tick(50); }
  assert.ok(r.phase === 'ask' && r.left < 0, 'die Zeit um kostet nichts, das Wetter wartet');
});

test('Wetter: Gießkanne und Eimer holen, am Tisch ausleeren, Ducken lohnt sich', () => {
  const g = sky(), st = g.s.stage, [p] = g.s.players; st.needs = ['rain', 'snow'];
  g.act('p0', 'pour'); assert.deepEqual(st.on, {});
  g.act('p0', 'tool0'); g.act('p1', 'tool0'); assert.ok(p.item === 'can' && !g.s.players[1].item);
  g.act('p0', 'pour'); assert.deepEqual(st.on, {}, 'zu weit weg');
  g.act('p0', 'cut1'); g.move('p0', { x: 5, z: -2.9, yaw: 0 }); assert.ok(inShot(g.s, p));
  g.act('p0', 'pour'); assert.ok(g.s.rating === 48 && running(st, g.s.t)[0] === 'rain');
  g.act('p0', 'pour'); assert.equal(g.s.rating, 48, 'nur einmal je Ort');
  pass(g, 6000, true); assert.ok(p.shot === 0 && !g.s.spot, 'niemand holt ihn auf die Bühne');
  const h = sky(); h.s.stage.needs = ['rain', 'snow']; h.act('p0', 'tool1'); h.act('p0', 'cut1'); h.move('p0', { x: 5, z: -2.9, yaw: 0, low: true }); h.act('p0', 'pour'); assert.equal(h.s.rating, 50);
  while (h.s.stage) { catchUp(h); h.s.rating = 50; h.tick(50); } assert.equal(h.s.players[0].item, 'bucket', 'die Hand behält den Eimer über den Wechsel');
});

test('Wetter: allein immer nur ein Effekt, Stufen und Unsinn', () => {
  assert.ok(sky(1).s.stage.map.every((m) => m.needs.length === 1)); assert.equal(sky(2).s.stage.count, 2);
  assert.equal(sky(5, 'easy').s.stage.count, 2); assert.equal(sky(5, 'hard').s.stage.time, 13_600);
  const g = sky(); g.act('p0', 'tool7'); assert.equal(g.s.players[0].item, null);
  const on = sky(); on.act('p0', on.s.stage.needs.includes('sun') ? 'sun' : 'wind'); const [e] = running(on.s.stage, on.s.t), left = on.s.stage.on[e] - on.s.t;
  on.spawn('boss'); while (on.s.mishaps[0]?.phase === 'warn') on.tick(50); assert.ok(left <= LASTS);
});

test('Umbau: der Chef hält auch den Umbau an', () => {
  const { g, c, set } = rebuild(), k = set('kitchen'), end = showTime(g.s.rundown), total = c.total;
  g.spawn('boss'); const m = g.s.mishaps[0]; while (m.phase === 'warn') g.tick(50);
  const left = g.s.rundown.find((x) => x.id === 'change').until - g.s.t, before = showTime(g.s.rundown);
  g.move('p0', { x: 7, z: -4.5, yaw: 0 }); g.act('p0', 'grab', 'kitchen'); assert.equal(k.holders.length, 0);
  let n = 0; while (g.s.mishaps.length && n++ < 100) { g.tick(50); if (g.s.mishaps.length) assert.ok(Math.abs(g.s.rundown.find((x) => x.id === 'change').until - g.s.t - left) < 1); }
  assert.ok(before === end && showTime(g.s.rundown) > end + 1000 && c.phase === 'on' && c.total === total);
});

test('Quiz: Punkte gehen nicht auf den Ersatz über', () => {
  const [g, st, seat] = contest(); seat(); g.tick(50); g.act(st.who[0], 'answer' + st.right); assert.equal(st.points[0], 1);
  g.leave(st.who[0]); g.tick(50); assert.ok(st.points[0] === 0 && st.who[0] === LADY);
});

const slotsOf = (g) => g.s.rundown.filter((x) => RUBRICS[x.id].slot).map((x) => x.id);

test('Regieplan: Länge und Auswahl bestimmen den Ablauf', () => {
  const z = rng(11);
  for (let count = 2; count <= 12; count++) for (const off of [[], ['guest', 'quiz'], ['cooking', 'shopping', 'weather']]) for (let i = 0; i < 30; i++) {
    const r = drawRundown(z, {}, 1 + i % 8, { count, off, acts: [] }), ids = r.filter((g) => RUBRICS[g.id].slot).map((g) => g.id), open = allowed({ off }, 1 + i % 8);
    assert.equal(ids.length, count); assert.ok(ids.every((id) => open.includes(id)));
    if (open.length > 1) { ids.forEach((id, k) => assert.notEqual(id, ids[k - 1])); assert.equal(r.filter((g) => g.id === 'change').length, count - 1); }
    const often = open.map((id) => ids.filter((x) => x === id).length); assert.ok(Math.max(...often) - Math.min(...often) <= 1, 'gerecht verteilt');
    const clips = r.filter((g) => g.id === 'clip'); assert.ok(clips.length <= 3 && new Set(clips.map((g) => g.clip)).size === clips.length);
    r.forEach((g, k) => { assert.equal(g.n, k); assert.equal(g.from, k ? r[k - 1].until : 0); if (g.id === 'clip') assert.equal(r[k + 1].id, 'change'); });
  }
  const one = drawRundown(z, {}, 4, { count: 5, off: ['cooking', 'shopping', 'guest', 'quiz', 'outside'], acts: [] });
  assert.equal(one.map((g) => g.id).join(), 'intro,weather,weather,weather,weather,weather,finale');
  assert.equal(minutes({ count: 2, off: [] }), 4); assert.ok(minutes({ count: 12, off: [] }) >= 18 && minutes({ count: 12, off: [] }) <= 20);
  assert.deepEqual(allowed({ off: ['cooking', 'shopping', 'guest', 'weather'] }, 1).includes('quiz'), false, 'allein gibt es kein Quiz');
});

test('Regieplan: Unsinn wird aussortiert, geändert wird nur zwischen den Sendungen', () => {
  assert.deepEqual(cleanPlan(null), { count: 2, off: [], acts: [], pre: true });
  assert.deepEqual(cleanPlan({ count: 99, off: ['quiz', 'constructor', 7], acts: 'x' }, ['quiz']), { count: 12, off: ['quiz'], acts: [], pre: true });
  assert.deepEqual(cleanPlan({ count: '4.4', off: Object.keys(RUBRICS), acts: ['tower'] }, ['tower', 'quiz']), { count: 4, off: [], acts: ['tower'], pre: true });
  assert.equal(cleanPlan({ pre: false }).pre, false);
  const g = crew(3); g.setPlan({ count: 9 }); assert.equal(g.s.plan.count, 2);
  g.s.phase = 'over'; g.setPlan({ count: 9, off: ['guest'] }); g.start(); assert.equal(slotsOf(g).length, 9); assert.ok(!slotsOf(g).includes('guest'));
  for (let seed = 1; seed < 20; seed++) { const h = crew(4, seed, 'normal', true, null, undefined, false, { count: 2, off: ['cooking', 'shopping', 'weather', 'quiz', 'outside'], acts: ['quiz', 'magic', 'tower'] }); while (!h.s.stage) { catchUp(h); h.tick(100); h.s.rating = 50; } assert.equal(h.s.stage.act, 'juggle'); }
});

test('Lange Sendung: jede Rubrik beginnt neu, jeder Umbau zählt einzeln, alle kommen dran', () => {
  const g = crew(6, 5, 'normal', false, null, undefined, false, { count: 12, off: [], acts: [] }), stages = new Set(), changes = new Set(), stars = [], asked = [];
  while (g.s.phase === 'running') {
    catchUp(g); g.tick(100); g.s.rating = 60;
    if (g.s.stage?.kind === 'clip' && g.s.stage.phase === 'black') g.act('p0', 'film');
    if (g.s.change) changes.add(g.s.change.n);
    if (g.s.change?.phase === 'on') assert.ok(segmentAt(g.s.rundown, g.s.t).n <= g.s.change.n);
    const st = g.s.stage; if (!st || stages.has(st)) { if (st?.phase === 'ask' && st.kind === 'contest' && asked.at(-1) !== st.q) asked.push(st.q); continue; }
    stages.add(st);
    if (['guest', 'contest', 'outside'].includes(st.kind)) stars.push(...[st.who].flat());
    if (st.kind !== 'clip') assert.equal(g.s.sets.find((k) => k.at === 'stage')?.id, RUBRICS[segmentAt(g.s.rundown, g.s.t).id].set, 'die richtige Kulisse steht');
    g.s.rundown.forEach((x, i) => assert.ok(Math.abs(x.from - (i ? g.s.rundown[i - 1].until : 0)) < 1e-6));
  }
  assert.ok(changes.size === 11 && stages.size >= 9, `${changes.size} ${stages.size}`);
  assert.equal(new Set(stars.slice(0, 6)).size, Math.min(6, stars.length), 'erst alle einmal');
  assert.ok(asked.length > 2 && new Set(asked).size === asked.length, 'keine Frage doppelt');
});

test('Frau Krawuttke erzählt bei jedem Besuch etwas anderes', () => {
  const g = crew(2, 5, 'normal', false, null, undefined, false, { count: 3, off: ['cooking', 'shopping', 'weather', 'quiz', 'outside'], acts: [] }), talks = [];
  while (g.s.phase === 'running') { g.tick(100); g.s.rating = 60; if (g.s.lady && talks.at(-1) !== g.s.lady.talk) { talks.push(g.s.lady.talk); assert.equal(g.s.speaker, 'host'); } }
  assert.deepEqual(talks, [0, 1, 2]);
});

const HOSTS = { desk: L.HOST, stand: L.HOST_PATHS.stand.at(-1), weather: L.HOST_PATHS.weather.at(-1), kitchen: L.HOST_PATHS.kitchen.at(-1) };

test('Kameras: am Anfang zeigen alle den Tisch, für alles andere muss man schwenken', () => {
  const cams = freshCams(), guest = onScreen({}, 'guest'), who = (at) => [0, 1, 2].filter((i) => shows(i, cams[i], at));
  assert.deepEqual(who(HOSTS.desk), [0, 1, 2]);
  for (const at of [guest, HOSTS.stand, HOSTS.weather]) assert.deepEqual(who(at), []);
  for (const i of [0, 1, 2]) for (const at of [...Object.values(HOSTS), guest]) { const pose = poseFor(i, at); assert.ok(shows(i, { ...cams[i], ...pose }, at), `Kamera ${i + 1} findet ${at.x}`); assert.ok(!shows(i, { ...cams[i], ...pose, dirty: true }, at)); }
  assert.ok(!shows(0, { ...cams[0], yaw: poseFor(0, HOSTS.stand).yaw, fov: FOV.max }, HOSTS.stand), 'zu klein im Bild');
});

test('Kameras: von Hand schnell, per Joystick langsam, an der Kamera hat man Vorrang', () => {
  const g = crew(3, 7, 'normal', false), c = g.s.cams[0], y0 = c.yaw, at = (id, p) => g.move(id, { ...p, yaw: 0 });
  g.act('p0', 'grip0'); assert.ok(!opOf(g.s, 'p0'), 'zu weit weg');
  at('p0', behind(0, c.yaw)); g.act('p0', 'grip0'); at('p1', behind(0, c.yaw)); g.act('p1', 'grip0'); assert.ok(opOf(g.s, 'p0') && !opOf(g.s, 'p1'));
  g.act('p0', 'steer', [1, 0, 0]); for (let i = 0; i < 10; i++) g.tick(50); const hand = y0 - c.yaw; assert.ok(hand > 0.4, 'D schwenkt nach rechts');
  g.act('p0', 'steer', [0, 1, 0]); const f = c.fov; for (let i = 0; i < 10; i++) g.tick(50); assert.ok(c.fov < f * 0.7 && c.yaw === y0 - hand);
  for (const bad of [null, 'x', [1], [1, 0], [NaN, 0, 0], [Infinity, 0, 0], {}]) g.act('p0', 'steer', bad); g.act('p0', 'steer', [-99, 0, 0]); assert.equal(opOf(g.s, 'p0').turn, -1);
  g.act('p2', 'stick'); assert.ok(!opOf(g.s, 'p2')); at('p2', { x: -4.2, z: -4.7 }); g.act('p2', 'stick'); g.act('p2', 'pick0'); g.act('p2', 'steer', [1, 0, 0]); g.act('p0', 'steer', [0, 0, 0]);
  const y1 = c.yaw; g.tick(500); assert.equal(c.yaw, y1, 'gegen die Hand kommt der Joystick nicht an');
  g.act('p0', 'drop'); c.fov = 24; c.yaw = 0; g.act('p2', 'pick9'); g.tick(500); assert.ok(Math.abs(-c.yaw - 0.8 * STICK_SPEED * 0.5) < 1e-9);
  for (let i = 0; i < 400; i++) g.tick(50); assert.ok(c.yaw >= -1.36, 'mit Anschlag');
  at('p2', { x: -5, z: 3 }); g.tick(50); assert.equal(g.s.ops.length, 0, 'Weggehen lässt los');
  at('p0', behind(1, 0)); g.act('p0', 'grip1'); g.s.cams[1].broken = true; g.tick(50); assert.ok(!opOf(g.s, 'p0'));
  at('p0', behind(2, 1)); g.act('p0', 'grip2'); g.leave('p0'); g.tick(50); assert.equal(g.s.ops.length, 0);
});

test('Moderator: läuft zur Kulisse, wenn sie steht, und danach zurück', () => {
  const g = crew(3, 7, 'normal', false, ['cooking', 'change', 'weather', 'change', 'guest', 'finale']), set = (id) => g.s.sets.find((k) => k.id === id), h = g.s.host, go = (ms) => { for (let i = 0; i < ms / 50; i++) { g.tick(50); g.s.rating = 50; } };
  go(5000); assert.ok(h.at === 'kitchen' && !h.moving && L.distance(h, HOSTS.kitchen) < 0.01); g.s.t = g.s.rundown[0].until - 50; go(5000); assert.ok(h.at === 'desk' && !h.moving && L.distance(h, L.HOST) < 0.01, 'zum Umbau geht er an den Tisch');
  while (g.s.change.phase === 'on') { catchUp(g); g.tick(50); }
  go(500); assert.ok(h.moving && h.at === 'weather' && set('weather').at === 'stage'); go(6000); assert.ok(!h.moving && L.distance(h, HOSTS.weather) < 0.01);
  const boxes = [L.setBox(L.SET_SPOT)]; for (const path of Object.values(L.HOST_PATHS)) path.forEach((b, i) => { for (let k = 0; i && k <= 1; k += 0.1) { const a = path[i - 1], p = { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }, q = L.collide({ ...p }, 0.2, boxes); assert.ok(L.distance(p, q) < 1e-6, `stößt an bei ${p.x}/${p.z}`); } });
});

test('Moderator: schaut nur in Kameras, die ihn zeigen, sonst wartet er und beschwert sich', () => {
  const g = crew(3, 7, 'normal', false, ['shopping', 'finale']), go = (ms) => { for (let i = 0; i < ms / 50; i++) { g.tick(50); g.s.rating = 50; } };
  go(2000); assert.ok(g.s.host.moving && !g.s.trouble.picture, 'unterwegs gibt es noch keinen Ärger');
  go(9000); assert.ok(g.s.trouble.picture && g.s.line.pool === 'hostLost'); const id = g.s.line.id; go(9000); assert.equal(g.s.line.id, id, 'nicht andauernd');
  Object.assign(g.s.cams[2], poseFor(2, HOSTS.stand)); go(2000); assert.equal(g.s.facing, 2); g.act('p0', 'cut2'); go(200); assert.ok(!g.s.trouble.picture);
  Object.assign(g.s.cams[0], poseFor(0, HOSTS.stand)); go(20_000); assert.equal(g.s.facing, 2, 'an der Kulisse bleibt er bei seiner Kamera');
  assert.deepEqual(shooting(g.s), [0, 2]);
});

// Kochen mit n Leuten. at lässt den Koch gleich an den Herd gehen
const kitchen = (n = 5, level = 'normal', at = true) => {
  const g = crew(n, 7, level, false, ['cooking', 'finale'], null, false, null, true), go = (ms) => { for (let i = 0; i < ms / 50; i++) { g.tick(50); g.s.rating = 50; } };
  go(50); const st = g.s.stage;
  if (at && st.who) { g.move(st.who, { x: 8.3, z: -5.8, yaw: 0 }); g.act(st.who, 'mark'); }
  if (at && st.chef) go(5600);
  return { g, st, go, crewmate: g.s.players.find((p) => p.id !== st.who) };
};
const NEAR = { x: 8.3, z: -3.6, yaw: 0 };
// Macht den verlangten Schritt richtig und wartet auf den nächsten
const cookStep = ({ g, st, go, crewmate }) => {
  const what = needs(st);
  if (st.alone) return go(4500);
  if (what.startsWith('stir')) g.act(st.who, what);
  else { g.act(crewmate.id, propOf(what)); g.move(crewmate.id, NEAR); g.act(crewmate.id, 'feed'); if (st.who) g.act(st.who, 'throw'); }
  go(1000);
};

test('Kochen: die Crew bringt, der Koch wirft ein und rührt, am Ende probiert der Moderator', () => {
  const k = kitchen(), { g, st, go } = k;
  assert.ok(onMark(g.s) === st.who && st.phase === 'step' && st.time === 14_300 && st.recipe.length === 4 && g.s.speaker === 'host'); go(50); assert.equal(g.s.speaker, 'star');
  assert.equal(new Set(st.recipe.filter((x) => !x.startsWith('stir'))).size, st.recipe.filter((x) => !x.startsWith('stir')).length, 'keine Zutat doppelt');
  g.move(st.who, { x: 0, z: 0, yaw: 0 }); assert.equal(L.distance(g.s.players.find((p) => p.id === st.who), L.COOK), 0, 'der Koch bleibt am Herd');
  g.act(st.who, propOf('duck')); assert.ok(!g.s.players.some((p) => p.item), 'er holt nichts selbst');
  while (st.phase !== 'taste') cookStep(k);
  assert.deepEqual(st.log, [true, true, true, true]); go(50); assert.equal(g.s.speaker, 'host');
  go(3000); assert.ok(g.s.host.at === 'kitchen' && g.s.line.pool === 'hostTaste' && g.s.line.i >= 4 && g.s.news[0].good);
  go(TASTE); assert.ok(st.phase === 'done' && onMark(g.s) === null);
});

test('Kochen: Falsches kostet, Trödeln kostet mehr, zu weit weg geht nichts', () => {
  const { g, st, go, crewmate } = kitchen(), cook = g.s.players.find((p) => p.id === st.who), rate = (f) => { g.s.rating = 50; f(); return g.s.rating; };
  st.recipe = ['fish', 'stir1', 'duck', 'stir0'];
  g.act(crewmate.id, propOf('duck')); g.move(crewmate.id, { x: 2, z: 0, yaw: 0 }); g.act(crewmate.id, 'feed'); assert.equal(cook.item, null, 'zu weit weg');
  g.move(crewmate.id, NEAR); g.act(crewmate.id, 'feed'); assert.ok(cook.item === 'duck' && !crewmate.item);
  assert.equal(rate(() => g.act(cook.id, 'throw')), 47); assert.ok(!cook.item && st.log.length === 0);
  assert.equal(rate(() => g.act(cook.id, 'stir0')), 47); assert.equal(rate(() => g.act(cook.id, 'stir7')), 50); assert.equal(rate(() => g.act(crewmate.id, 'stir1')), 50);
  st.left = 40; assert.equal(rate(() => g.tick(50)), 50, 'Trödeln kostet nichts, der Schritt bleibt offen'); assert.ok(st.phase === 'step' && st.left < 0 && st.log.length === 0); go(1000);
  assert.ok(st.phase === 'step' && st.log.length === 0);
  g.act(crewmate.id, propOf('fish')); g.move(crewmate.id, NEAR); g.act(crewmate.id, 'feed');
  assert.equal(rate(() => g.act(cook.id, 'throw')), 54); assert.deepEqual(st.log, [true]); go(1000);
  assert.equal(rate(() => g.act(cook.id, 'stir1')), 54); assert.deepEqual(st.log, [true, true]);
  assert.equal(rate(() => g.act(cook.id, 'cool')), 49, 'ohne Not heruntergedreht');
});

test('Kochen: der Topf wird zu heiß, dann brennt es, und beim Löschen steht das Rezept still', () => {
  const { g, st, go } = kitchen(); st.calm = 100; go(200); assert.ok(st.hot > 0);
  g.act(st.who, 'cool'); assert.ok(!st.hot && st.calm >= 12_000);
  st.calm = 10; go(SMOKE); assert.ok(st.hot); for (let i = 0; i < 200 && !g.s.mishaps.length; i++) { st.left = 9000; go(50); }
  assert.equal(g.s.mishaps[0].type, 'fire'); const left = st.left; go(4000); assert.ok(st.left === left && g.s.mishaps[0].phase === 'on');
  g.act(g.s.players.find((p) => p.id !== st.who).id, 'extinguisher'); g.act(g.s.players.find((p) => p.item).id, 'fire'); go(500); assert.ok(st.left < left);
});

test('Kochen: zu dritt kommt der fremde Koch, er rührt selbst', () => {
  const k = kitchen(3), { g, st, go, crewmate } = k; assert.ok(st.chef && !st.who && st.time === 18_200 && st.phase === 'step' && g.s.speaker === 'star');
  assert.ok(L.distance(L.guestAt(st.chef, g.s.t, L.CHEF_PATH), L.COOK) < 0.5, 'er steht am Herd');
  while (st.phase !== 'taste') { if (!st.alone && st.log.length === 1) { g.move(crewmate.id, NEAR); st.hot = 10; g.act(crewmate.id, 'cool'); assert.equal(st.hot, 0, 'die Crew dreht die Hitze'); } cookStep(k); }
  assert.deepEqual(st.log, [true, true, true, true]); go(TASTE + 100); assert.ok(st.chef.until <= g.s.t);
  const free = L.CHEF_PATH.at(-1); assert.ok(L.distance(L.collide({ ...free }, 0.25, [L.setBox(L.SET_SPOT)]), free) < 1e-6);
});

test('Kochen: geht der Koch nach dem letzten Schritt oder beim Probieren, wird einmal probiert', () => {
  const full = kitchen(); while (full.st.log.length < 4) cookStep(full);
  full.st.phase = 'pause'; full.st.left = 600; full.g.leave(full.st.who); full.go(100); assert.ok(full.st.phase === 'taste' && !full.st.chef);
  const k = kitchen(), { g, st, go } = k; while (st.phase !== 'taste') cookStep(k);
  go(3000); const news = g.s.news.length, rating = g.s.rating; g.leave(st.who); go(TASTE); assert.ok(st.phase === 'done' && !st.chef && g.s.rating <= rating && g.s.news.length <= news + 1);
});

test('Kochen: während es brennt, holen die anderen weiter Zutaten und reichen sie an', () => {
  const { g, st } = kitchen(), helper = g.s.players.find((p) => p.id !== st.who && p.item !== 'extinguisher').id;
  g.spawn('fire'); while (g.s.mishaps[0].phase !== 'on') g.tick(50);
  g.act(helper, 'prop', 0);
  assert.ok(g.s.players.find((p) => p.id === helper).item, 'das Regal ist offen');
});

test('Kochen: kurz vor Schluss der Rubrik wird der Topf nicht mehr heiß', () => {
  const { g, st, go } = kitchen(); st.log = st.recipe.slice(1).map(() => true); st.calm = 10; go(1000); assert.equal(st.hot, 0);
});

test('Koch, Verkäufer, Wetterfrosch: wer nicht kommt oder geht, wird ersetzt', () => {
  const late = kitchen(5, 'normal', false); assert.ok(late.st.phase === 'call' && late.g.s.speaker === 'host'); late.g.act(late.st.who, 'mark'); assert.equal(late.st.phase, 'call', 'erst hingehen');
  late.go(Math.round(MARK_CALL * LEVELS.normal.time) + 100); assert.ok(late.st.phase === 'call' && late.st.who && late.st.left < 0, 'wer nicht kommt, bleibt gerufen');
  late.g.leave(late.st.who); late.go(50); assert.ok(late.st.chef && late.st.phase === 'wait' && !late.st.who); late.go(5600); assert.equal(late.st.phase, 'step');
  const gone = kitchen(); cookStep(gone); gone.g.leave(gone.st.who); gone.go(50); assert.ok(gone.st.chef && gone.st.log.length === 1); gone.go(5600); assert.ok(gone.st.phase === 'step' && gone.st.log.length === 1);
  const seen = { shopping: [0, 0], weather: [0, 0] };
  for (const kind of ['shopping', 'weather']) for (let seed = 1; seed <= 24; seed++) {
    const g = crew(6, seed * 31, 'normal', false, [kind, 'finale'], null, false, null, true), go = (ms) => { for (let i = 0; i < ms / 50; i++) { g.tick(50); g.s.rating = 50; } };
    go(50); const st = g.s.stage, star = st.phase === 'call'; seen[kind][+star]++;
    if (!star) continue;
    const who = st.who; g.move(who, { ...st.spot, yaw: 0 });
    if (seed % 2) { g.act(who, 'mark'); go(50); assert.ok(g.s.speaker === 'star' && front(g.s) === st.spot && ['offer', 'ask'].includes(st.phase) && st.n === 1); assert.equal(g.s.line.pool === 'hostWeather', false); g.leave(who); go(50); } else { g.leave(who); go(50); }
    assert.ok(!st.who && ['offer', 'ask'].includes(st.phase) && st.n === 1 && front(g.s) === g.s.host && g.s.speaker === 'host'); go(6000); assert.equal(g.s.host.at, kind === 'shopping' ? 'stand' : 'weather');
  }
  for (const n of Object.values(seen).flat()) assert.ok(n > 4, JSON.stringify(seen));
  const small = crew(5, 7, 'normal', false, ['shopping', 'finale'], null, false, null, true); small.tick(50); assert.equal(small.s.stage.phase, 'offer');
});

test('Texte: jede Regel spricht nur Sätze, die es gibt', async () => {
  const lines = JSON.parse(await readFile(new URL('./speech/lines.json', import.meta.url)));
  for (const [pool, n] of Object.entries({ hostLost: 3, hostChef: 2, hostCookCall: 2, hostSeller: 2, hostFrog: 2, hostTaste: 6, hostAd: 2, hostAdBack: 2, hostWait: 3 })) assert.equal(lines[pool]?.length, n, pool);
});

// ---------- Einspringen ----------
const run = (g, seconds) => { for (let i = 0; i < seconds * 20; i++) g.tick(50); };
const hold = (g, seconds) => { for (let i = 0; i < seconds * 20; i++) { g.s.rating = 50; g.tick(50); } };
const ready = (n, rundown = ['intro', 'cooking', 'finale'], options = {}) => {
  const g = createGame(rng(5), { events: false, rundown, act: null, spots: false, acting: false, standins: true, ...options });
  for (let i = 0; i < n; i++) g.join('p' + i, 'P' + i);
  g.start();
  g.s.leaving = null;
  g.s.players.forEach((p) => g.move(p.id, { x: 5, z: 2.8, yaw: 0 }));
  run(g, 7);
  return g;
};
const leaves = (g, why = 'fire') => { hurt(g.s, why); g.tick(100); assert.equal(g.s.standin?.phase, 'call'); };
const takeOver = (g, id = 'p0') => { run(g, 2); g.move(id, { ...L.HOST, z: -5.6, yaw: 0 }); g.act(id, 'table'); assert.equal(g.s.standin.phase, 'play'); };

test('Einspringen: Er geht zur Tür, einer übernimmt, trifft fünf Gesten, und er kommt zurück', () => {
  const g = ready(3);
  leaves(g);
  g.move('p0', { ...L.HOST, yaw: 0 });
  g.act('p0', 'table');
  assert.equal(g.s.standin.phase, 'call', 'erst muss er weg sein');
  takeOver(g);
  assert.deepEqual([g.s.players[0].x, g.s.players[0].z], [L.HOST.x, L.HOST.z]);
  g.move('p0', { x: 0, z: 0, yaw: 0 });
  assert.equal(g.s.players[0].x, L.HOST.x, 'steht fest am Tisch');
  g.tick(100);
  assert.equal(g.s.speaker, 'sub');
  for (let i = 0; i < 5; i++) {
    const before = g.s.rating;
    g.act('p1', 'emote', g.s.standin.emote);
    assert.ok(!(g.s.standin.gap > 0), 'andere zählen nicht');
    g.act('p0', 'emote', g.s.standin.emote);
    assert.equal(g.s.rating, before + 3 * worth(before));
    run(g, 1);
  }
  assert.equal(g.s.standin.phase, 'back');
  assert.equal(presenter(g.s), null);
  run(g, 6);
  assert.equal(g.s.standin, null);
  assert.deepEqual([g.s.host.at, g.s.host.x, g.s.speaker], ['desk', L.HOST.x, 'host']);
  assert.equal(g.s.line.pool, 'hostBack');
  hurt(g.s, 'fan'); run(g, 3);
  assert.equal(g.s.standin, null, 'höchstens einmal je Sendung');
});
test('Einspringen: falsche und verpasste Gesten, dann geht der Ersatz ganz', () => {
  const g = ready(2);
  leaves(g); takeOver(g);
  g.act('p0', 'emote', (g.s.standin.emote + 1) % 6);
  assert.deepEqual(g.s.standin.log, [false]);
  g.act('p0', 'emote', g.s.standin.emote);
  assert.equal(g.s.standin.log.length, 1, 'ein Versuch je Geste');
  run(g, 5.2);
  assert.deepEqual(g.s.standin.log, [false], 'die offene Geste wartet, sie zählt nicht als verpasst');
  g.leave('p0');
  g.tick(100);
  assert.equal(g.s.standin.phase, 'back');
  run(g, 6);
  assert.equal(g.s.standin, null);
});
test('Einspringen: Kommt niemand, wartet der Tisch, und die Zeit läuft über', () => {
  const g = ready(3), before = g.s.rating;
  leaves(g); run(g, 30); // ohne feste Quote, sonst sieht man den Abzug nicht
  assert.equal(g.s.standin.phase, 'call');
  assert.ok(g.s.rating < before - 2 && g.s.standin.left < 0);
  assert.equal(g.s.phase, 'running');
});
test('Einspringen: Der Tisch wartet auf den Ersatz, und eine offene Geste wartet auch', () => {
  const g = ready(3);
  leaves(g); hold(g, 60); assert.equal(g.s.standin.phase, 'call');
  takeOver(g);
  const n = g.s.standin.n; hold(g, 60);
  assert.equal(g.s.standin.phase, 'play'); assert.equal(g.s.standin.n, n);
});
test('Einspringen: Die Rubrik dauert länger, er ist vor der nächsten zurück, und kein Senderchef stört', () => {
  const g = ready(4);
  run(g, 20);
  const until = g.s.rundown[0].until;
  leaves(g);
  run(g, 10.2 + 14 + 6);
  assert.equal(g.s.standin, null);
  assert.ok(g.s.rundown[0].until > until + 15_000 && g.s.rundown[1].from === g.s.rundown[0].until);
  assert.equal(segmentAt(g.s.rundown, g.s.t).id, 'intro');
});
test('Einspringen: wartet auf Begrüßung, Umbau oder Finale und auf einen freien Moderator', () => {
  const g = ready(4);
  g.spawn('sneeze'); hurt(g.s, 'fan'); run(g, 1);
  assert.equal(g.s.standin, null);
  g.s.mishaps = [];
  run(g, 27);
  if (g.s.standin) return;
  run(g, 30);
  assert.equal(g.s.standin, null, 'nicht mitten im Kochen');
});
test('Einspringen: Ist der Umbau schon fertig, geht es nach der Rückkehr sofort weiter', () => {
  const g = ready(4, ['intro', 'cooking', 'change', 'shopping', 'finale']), seg = g.s.rundown[2];
  while (g.s.t < seg.from + 500 || g.s.host.at !== 'desk') { g.s.rating = 90; g.tick(100); }
  leaves(g); takeOver(g);
  g.s.sets.forEach((k) => { k.at = k.id === 'stand' ? 'stage' : 'depot'; });
  g.tick(100);
  assert.equal(g.s.change.phase, 'done');
  assert.equal(segmentAt(g.s.rundown, g.s.t).id, 'change');
  g.leave('p0');
  run(g, 6);
  assert.equal(g.s.standin, null);
  assert.equal(segmentAt(g.s.rundown, g.s.t).id, 'shopping');
});
test('Einspringen: Superfan, Suppe und Feuer kränken ihn', () => {
  const g = ready(3);
  g.spawn('fire'); run(g, 40);
  assert.ok(g.s.leaving?.why === 'fire' || g.s.standin?.why === 'fire');
  const h = ready(3), m = { type: 'fan', x: 0, z: 0, held: 0, cling: true };
  h.s.mishaps.push(m);
  Object.assign(m, near(h.s.host));
  for (let i = 0; i < 101; i++) grope({ s: h.s, score() {}, tune: { bad: 1 } }, m, 100);
  assert.equal(h.s.leaving.why, 'fan');
});
test('Einspringen: Wer sieht was? Die Geste steht nur in der Regie, sonst spät auf dem Teleprompter', () => {
  const g = ready(3);
  leaves(g); takeOver(g);
  const e = EMOTES[g.s.standin.emote].name, text = (id, here) => standCard(g.view(), id, here).text;
  assert.ok(text('p1', 'control').includes(e) && !text('p0', 'studio').includes(e) && !text('p1', 'studio').includes(e));
  g.move('p1', { x: -6, z: -3, yaw: 0 });
  run(g, 2.5);
  assert.ok(!text('p0', 'studio').includes(e), 'die Regie ist besetzt');
  g.move('p1', { x: 5, z: 2, yaw: 0 });
  assert.ok(text('p0', 'studio').includes(e));
});
test('Einspringen: Die Sätze stehen in lines.json', async () => {
  const lines = JSON.parse(await readFile(new URL('./speech/lines.json', import.meta.url)));
  assert.equal(lines.hostOut.length, Object.keys(WHY).length);
  assert.equal(lines.hostBack.length, 6);
});

// ---------- Außenreporter ----------
const street = (n, seed = 5) => {
  const g = createGame(rng(seed), { events: false, rundown: ['intro', 'outside', 'finale'], act: null, spots: false, acting: false, standins: false });
  for (let i = 0; i < n; i++) g.join('p' + i, 'P' + i);
  g.start();
  while (!g.s.stage) { g.tick(100); g.s.rating = 50; }
  return g;
};
const go = (g, id, at, yaw = 0) => g.move(id, { x: at.x, z: at.z, yaw });
const gearUp = (g) => {
  const { rep, op } = g.s.stage;
  go(g, rep, L.CASE); g.act(rep, 'mic'); g.tick(50); assert.equal(g.s.stage.phase, 'call', 'erst muss das Mikro nach draußen'); go(g, rep, { x: L.FIELD_HOME.x - 2, z: 2.4 });
  if (op) { go(g, op, L.CAM_RACK, Math.PI); g.act(op, 'shoulder'); g.tick(50); assert.equal(g.s.stage.phase, 'call', 'erst muss die Kamera nach draußen'); go(g, op, L.FIELD_HOME, Math.PI); }
  g.tick(50);
  return g.s.stage;
};
const beside = (i) => ({ x: L.PASSERS[i].x - 0.85, z: L.PASSERS[i].z - 0.3 });
const stop = (g, i = wanted(g.s.stage)) => { go(g, g.s.stage.rep, beside(i)); g.act(g.s.stage.rep, 'ask' + i); };
// Die Kameraperson stellt sich passend hin
const aimAt = (g) => { const st = g.s.stage, at = L.PASSERS[st.asked ?? wanted(st)]; if (st.op) { go(g, st.op, { x: at.x - 0.4, z: 1.4 }, Math.PI); g.s.field.yaw = Math.PI; } };

test('Außenreporter: Die Tafel in der Regie zeigt, wer gesucht wird und was er gefragt wird', () => {
  const g = street(5), st = g.s.stage;
  assert.deepEqual(streetBoard(st), { title: 'Gleich: Außenreporter', lines: [] });
  gearUp(g);
  assert.equal(st.phase, 'find');
  assert.deepEqual(streetBoard(st), { title: `Interview 1 von ${st.rounds}`, lines: [`Gesucht: ${PEOPLE[st.people[st.order[0]]].text}`, `Frage: ${STREET_QUESTIONS[st.questions[0]]}`] });
  for (const phase of ['home', 'done']) assert.equal(streetBoard({ ...st, phase }), null);
  for (const other of [null, undefined, { kind: 'weather', phase: 'ask' }]) assert.equal(streetBoard(other), null);
  assert.match(outCard(g.s, 'x', 'control').text, /Schalte auf Kamera 4/);
  g.act('p0', 'cut3');
  assert.match(outCard(g.s, 'x', 'control').text, /Tafel/);
});

test('Außenreporter: Die offene Tür führt auf die Straße, und alle Plätze dort sind erreichbar', () => {
  const free = (x, z) => { const p = L.collide({ x, z }, 0.3, [], ['studio', 'dressing']); return Math.hypot(p.x - x, p.z - z) < 0.01; };
  const seen = new Set(), queue = [[9, 0.75]];
  while (queue.length) { const [x, z] = queue.pop(), key = `${x},${z}`; if (seen.has(key) || !free(x, z)) continue; seen.add(key); queue.push([x + 0.25, z], [x - 0.25, z], [x, z + 0.25], [x, z - 0.25]); }
  const spots = [...seen].map((k) => k.split(',').map(Number)), road = spots.filter(([x, z]) => L.isStreet(x, z));
  assert.ok(road.length > 200 && road.every(([x, z]) => x < L.KIOSK[2] + 0.3 && z < 6.3), 'niemand läuft auf die Fahrbahn');
  assert.ok(spots.some(([x, z]) => L.isHall(x, z)) && L.PASSERS.every((p) => L.distance(p, L.EXIT) > 9), 'erst kommt der Flur, dann die Straße');
  // Vom Studio aus sieht man keinen Fleck Straße: Jede Sichtlinie durch die Tür endet an einer Wand
  const blocked = (a, b) => { for (let i = 1; i < 400; i++) { const x = a[0] + (b[0] - a[0]) * i / 400, z = a[1] + (b[1] - a[1]) * i / 400; if (L.WALLS.some(([x1, z1, x2, z2]) => x > x1 && x < x2 && z > z1 && z < z2)) return true; } return false; };
  for (let z = -6; z <= 6; z += 0.5) for (const x of [4, 8, 12.9]) for (let q = 3.8; q < 5.25; q += 0.1) assert.ok(blocked([x, z], [L.FRONT, q]), `${x}/${z} sieht hinaus`);
  assert.ok(L.roomOf(L.CASE.x, L.CASE.z) === 'booth' && L.roomOf(L.CAM_RACK.x, L.CAM_RACK.z) === 'control');
  for (const t of [L.FIELD_HOME, ...L.PASSERS, { x: L.PASSERS[1].x + L.PRANK.dx, z: L.PRANK.z }]) assert.ok(road.some(([x, z]) => Math.hypot(x - t.x, z - t.z) < 1), JSON.stringify(t));
  const g = street(3);
  assert.ok(doorOpen(g.s));
  g.s.stage = null; assert.ok(!doorOpen(g.s));
  const out = { x: 14, z: 0.75 }, barred = () => L.distance(L.collide({ x: 13.1, z: 0.75 }, 0.3, [], openDoors(g.s)), { x: 13.1, z: 0.75 }) > 0.1;
  Object.assign(g.s.host, L.HOST); go(g, 'p0', { x: 12, z: 0.75 }); g.act('p0', 'doorstudio'); assert.ok(barred());
  go(g, 'p0', out); g.act('p0', 'doorstudio'); assert.ok(!barred(), 'niemand wird ausgesperrt');
  go(g, 'p0', { x: 13.1, z: 0.75 }); g.act('p0', 'doorstudio'); assert.ok(g.s.doors.studio, 'nicht, solange jemand in der Tür steht');
  go(g, 'p0', { x: 5, z: 0 }); g.act('p0', 'doorstudio'); assert.ok(g.s.doors.studio, 'zu weit weg');
  go(g, 'p0', { x: 12, z: 0.75 }); g.act('p0', 'doorstudio'); assert.ok(barred());
});
test('Außenreporter: drei gute Interviews mit Kameraperson', () => {
  const g = street(5), first = g.s.stage;
  assert.ok(first.rep && first.op && first.rep !== first.op);
  g.act(first.rep, 'mic'); assert.ok(!g.s.players.some((p) => p.item), 'zu weit weg');
  const st = gearUp(g);
  assert.equal(st.phase, 'find'); assert.equal(g.s.speaker === 'field' || st.speaker === 'field', true);
  g.act('p0', 'cut3'); assert.equal(g.s.live, 3);
  for (let n = 1; n <= 3; n++) {
    assert.equal(st.n, n);
    aimAt(g); stop(g); aimAt(g);
    assert.equal(st.phase, 'talk');
    run(g, 0.5); assert.ok(shooting(g.s).includes(3), 'gutes Bild'); assert.ok(!g.s.trouble.picture);
    assert.equal(g.s.line.pool, 'ask', 'der Reporter fragt mit eigener Stimme'); assert.equal(g.s.line.i, st.questions[n - 1] * 4 + g.s.players.find((p) => p.id === st.rep).voice);
    while (st.turn === 'rep') g.tick(50);
    assert.equal(g.s.line.pool, 'street'); assert.equal(g.s.line.i, answerOf(st));
    g.act(st.rep, 'turn');
    if (st.prank) { const q = g.s.players.find((p) => ![st.rep, st.op].includes(p.id)); go(g, q.id, st.prank); g.act(q.id, 'shoo'); assert.equal(st.prank, null); }
    while (st.phase === 'talk') g.tick(50);
    assert.equal(st.log.at(-1), true, `Interview ${n}: ${st.wrong} ${st.off}`);
    assert.equal(g.s.line.pool, 'hostStreetReply', 'der Moderator reagiert'); assert.equal(g.s.line.i, answerOf(st));
    while (st.phase === 'pause') g.tick(50);
  }
  assert.equal(st.phase, 'home');
  const before = g.s.rating;
  g.act('p0', 'cut1'); g.tick(50);
  assert.ok(g.s.rating > before + 1.5 && st.phase === 'done');
  while (g.s.stage) { g.tick(100); g.s.rating = 50; }
  assert.ok(g.s.players.every((p) => !p.item) && !g.s.field.by);
});
test('Außenreporter: falsche Person, Mikro beim Falschen, niemand gefragt', () => {
  const g = street(3), st = gearUp(g), wrong = [0, 1, 2].find((i) => i !== wanted(st));
  assert.equal(st.op, null, 'zu dritt steht sie auf dem Stativ');
  let before = g.s.rating;
  stop(g, wrong); assert.equal(g.s.rating, before - 3); assert.equal(st.phase, 'find');
  stop(g, wrong); assert.equal(g.s.rating, before - 3, 'nur einmal je Person');
  stop(g); assert.equal(st.phase, 'talk');
  while (st.phase === 'talk') g.tick(50);
  assert.equal(st.log[0], false, 'Mikro nie hinübergehalten'); assert.notEqual(g.s.line.pool, 'hostStreetReply', 'was man nicht hört, kommentiert er nicht');
  while (st.phase !== 'find') g.tick(50);
  for (let i = 0; i < 200; i++) g.tick(50);
  assert.equal(st.phase, 'find', 'niemand fragt nach, die Suche bleibt offen'); assert.ok(st.left < 0);
  assert.deepEqual(st.log, [false]);
});
test('Außenreporter: Das Stativ schwenkt von selbst auf das Gespräch', () => {
  const g = street(2), st = gearUp(g);
  g.act('p0', 'cut3');
  for (let n = 0; n < 3; n++) { stop(g); run(g, 2.5); assert.ok(framed(g.s), `Platz ${st.asked}`); g.act(st.rep, 'turn'); while (st.phase === 'talk') g.tick(50); assert.equal(st.log[n], true); while (st.phase === 'pause') g.tick(50); }
});
test('Außenreporter: Kommt niemand, bleibt die Crew gerufen, und geht der Reporter, springt Frau Krawuttke ein', () => {
  const g = street(5), { rep } = g.s.stage;
  for (let i = 0; i < 340; i++) { g.tick(100); g.s.rating = 50; }
  const st = g.s.stage;
  assert.equal(st.rep, rep); assert.equal(st.phase, 'call'); assert.ok(st.left < 0, 'wer nicht kommt, bleibt gerufen');
  g.leave(rep); g.tick(50);
  assert.equal(st.rep, 'lady'); assert.equal(st.op, null); assert.equal(st.phase, 'find');
  while (['find', 'talk', 'pause'].includes(st.phase)) { g.tick(50); g.s.rating = 50; }
  assert.deepEqual(st.log, [false, false, false]);
  while (g.s.stage) { g.tick(50); g.s.rating = 50; }
});
const onChairOrBound = (g, id) => { const p = g.s.players.find((q) => q.id === id), x = p.x; g.move(id, { x: x + 1, z: p.z, yaw: 0 }); return p.x === x; };
test('Außenreporter: Reporter oder Kameraperson verlassen das Spiel mitten im Gespräch', () => {
  const g = street(5), st = gearUp(g);
  stop(g); aimAt(g); run(g, 1);
  g.leave(st.op); run(g, 0.2);
  assert.equal(st.op, null); assert.equal(g.s.field.by, null);
  g.leave(st.rep); run(g, 1);
  assert.equal(st.rep, 'lady');
  while (g.s.stage) { g.tick(50); g.s.rating = 50; }
  const h = street(4); h.leave(h.s.stage.rep); h.tick(50);
  assert.equal(h.s.stage.rep, 'lady'); assert.equal(h.s.stage.phase, 'find');
});
test('Außenreporter: Der Bus macht es laut und danach zu leise', () => {
  const g = street(3), st = gearUp(g);
  while (st.n - 1 !== st.busAt) { if (st.phase === 'find') stop(g); g.tick(50); }
  g.s.level = 0; stop(g); run(g, 1);
  assert.ok(g.s.level > 0.45, `${g.s.level}`);
  g.s.level = 0; run(g, 5.4);
  assert.ok(g.s.level < -0.3, `${g.s.level}`);
  assert.equal(st.bus, null);
});
test('Außenreporter: Der Störenfried kostet, wenn er auf Sendung winkt', () => {
  const g = street(2, 9), st = gearUp(g);
  g.act('p0', 'cut3');
  while (st.n - 1 !== st.prankAt) { if (st.phase === 'find') stop(g); g.tick(50); }
  stop(g); assert.ok(st.prank);
  const before = g.s.news[0]?.id;
  while (st.prank && st.phase === 'talk') g.tick(50);
  assert.ok(g.s.news.some((x) => x.id > before && x.text.includes('Mutter')), 'er war im Bild');
});
test('Außenreporter: Kamera 4 gibt es nur in dieser Rubrik, danach fällt sie aus', () => {
  const g = street(3);
  gearUp(g); g.act('p0', 'cut3'); assert.equal(g.s.live, 3);
  while (g.s.stage) { g.s.rating = 50; catchUp(g); g.tick(50); }
  assert.equal(g.s.live, 1);
  g.act('p0', 'cut3'); assert.equal(g.s.live, 1);
});
test('Außenreporter: Nur die Regie weiß, wer befragt wird', () => {
  const g = street(4), st = gearUp(g);
  g.act('p0', 'cut3');
  const text = PEOPLE[st.people[wanted(st)]].text, of = (id, here) => outCard(g.view(), id, here)?.text ?? '';
  assert.ok(of('x', 'control').includes(text));
  for (const [id, here] of [[st.rep, 'street'], [st.op, 'street'], ['x', 'booth'], ['x', 'studio']]) assert.ok(!of(id, here).includes(text));
});
test('Außenreporter: Das Mikro lässt sich nicht weitergeben', () => {
  const g = street(3), { rep } = gearUp(g), q = g.s.players.find((p) => p.id !== rep);
  go(g, q.id, L.CASE); g.act(rep, 'give', q.id);
  assert.equal(q.item, null);
});
test('Außenreporter: Die Antworten stehen genauso in lines.json', async () => {
  const lines = JSON.parse(await readFile(new URL('./speech/lines.json', import.meta.url)));
  assert.deepEqual(lines.street, ANSWERS.flat());
  assert.equal(lines.hostStreetReply.length, lines.street.length, 'auf jede Antwort eine Reaktion');
  if (lines.ask) assert.deepEqual(lines.ask, STREET_QUESTIONS.flatMap((q) => Array(4).fill(q)));
  if (lines.askLady) assert.deepEqual(lines.askLady, STREET_QUESTIONS);
  assert.equal(lines.hostStreetCall.length, 2); assert.equal(lines.hostStreetEnd.length, 2);
});

// ---------- Testraum ----------
const testRoom = (id) => {
  const g = createGame(rng(5), { events: false, standins: true }), scene = sandbox.SCENES.find((x) => x.id === id);
  g.join(sandbox.ME, 'Ich'); sandbox.MATES.slice(0, 3).forEach((m) => g.join(m, m));
  sandbox.launch(g, scene);
  return { g, go(sec) { for (let t = 0; t < sec * 1000; t += 50) { sandbox.hold(g.s, 50); sandbox.help(g, sandbox.ME); g.tick(50); } } };
};
test('Testraum: Ohne Zeitdruck wartet jede Szene minutenlang, und nichts wird abgesetzt', () => {
  for (const scene of sandbox.SCENES) {
    const { g, go } = testRoom(scene.id);
    go(1);
    const kind = g.s.stage?.kind, who = JSON.stringify(g.s.stage?.who), step = g.s.stage?.phase;
    go(120);
    assert.equal(g.s.phase, 'running', scene.id);
    if (scene.id !== 'adbreak') assert.deepEqual(overdue(g.s), [], scene.id);
    if (scene.group === 'Studiogast') assert.equal(g.s.stage.phase, 'call', scene.id);
    if (['quiz', 'cooking', 'reporter', 'camera4'].includes(scene.id)) assert.deepEqual([g.s.stage.kind, JSON.stringify(g.s.stage.who), g.s.stage.phase], [kind, who, step], scene.id);
    if (scene.id === 'standin') assert.equal(g.s.standin.phase, 'call');
    if (scene.mishap && !['curse', 'boss', 'sneeze', 'fan'].includes(scene.mishap)) assert.ok(g.s.mishaps.some((m) => m.type === scene.mishap), scene.id);
  }
});
test('Testraum: Man selbst ist zuerst dran', () => {
  for (const id of ['magicAct', 'cooking']) { const { g, go } = testRoom(id); go(0.2); assert.equal(g.s.stage.who, sandbox.ME, id); }
  const { g, go } = testRoom('quiz'); go(0.2); assert.ok(g.s.stage.who.includes(sandbox.ME));
});
test('Testraum: In der Regie machen die Kollegen draußen das Interview allein', () => {
  const { g, go } = testRoom('control');
  go(3);
  assert.equal(g.s.stage.phase, 'find');
  g.act(sandbox.ME, 'cut3');
  go(54);
  assert.ok(g.s.stage.log.length >= 3 && g.s.stage.log.every(Boolean), JSON.stringify(g.s.stage.log));
});

test('Testraum: Notfall-Werbepause startet sofort, die Kollegen sind nach drei Sekunden bereit, man selbst nicht', () => {
  const { g, go } = testRoom('adbreak');
  assert.equal(g.s.stage.left, -6000, 'überzogen ab Start');
  g.act(sandbox.ME, 'adbreak'); assert.ok(g.s.ad, 'der Knopf geht sofort');
  go(2.9); assert.deepEqual(g.s.ad.ready, [], 'noch keine Daumen');
  go(0.2); assert.deepEqual(g.s.ad.ready, sandbox.MATES.slice(0, 3), 'Kollegen, nicht man selbst');
  go(2); assert.equal(g.s.ad.phase, 'on', 'nach der Ankündigung');
  g.act(sandbox.ME, 'emote', 1); assert.equal(g.s.ad.phase, 'count', 'alle bereit, Countdown');
  go(5.1); assert.equal(g.s.ad, null, 'Werbepause vorbei');
});
test('Testraum: Ohne Zeitdruck bleibt die Werbepause offen, bis man selbst Daumen hoch zeigt', () => {
  const { g, go } = testRoom('adbreak');
  g.act(sandbox.ME, 'adbreak'); go(60);
  assert.ok(g.s.ad && g.s.ad.phase === 'on', 'nichts läuft von allein ab');
  assert.equal(g.s.ad.ready.includes(sandbox.ME), false);
});

// ---------- Vorlauf ----------
test('Vorlauf: Alle Zuschauer finden ihren Platz und laufen dabei durch nichts hindurch', () => {
  assert.equal(L.CROWD.length, 23);
  for (const k of L.CROWD.keys()) {
    assert.equal(L.crowdAt(k, 0), null);
    assert.ok(L.crowdAt(k, L.CROWD_SEATED).seated);
    for (let t = 0; t < L.CROWD_SEATED; t += 60) {
      const p = L.crowdAt(k, t);
      if (!p || p.seated || p.z > 3.6 || p.x > 12.6) continue; // auf den Rängen und in der Tür wird es eng
      const free = L.collide({ x: p.x, z: p.z }, 0.25); assert.ok(L.distance(free, p) < 1e-6, `${k} stößt an bei ${p.x.toFixed(1)}/${p.z.toFixed(1)}`);
    }
  }
});
test('Vorlauf: Die Crew beginnt in der Garderobe, der Moderator geht ihr voraus an den Tisch', () => {
  const g = createGame(rng(3), { events: false, pre: true }); for (const id of 'abcdefgh') g.join(id, id);
  g.start();
  const walk = (from) => { // jeder Platz, den man bei offener Tür zu Fuß erreicht
    const free = (x, z) => { const p = L.collide({ x, z }, 0.3, [], ['studio', 'dressing']); return Math.hypot(p.x - x, p.z - z) < 0.01; }, seen = new Set(), queue = [from];
    while (queue.length) { const [x, z] = queue.pop(), key = `${x.toFixed(2)},${z.toFixed(2)}`; if (seen.has(key) || !free(x, z)) continue; seen.add(key); queue.push([x + 0.25, z], [x - 0.25, z], [x, z + 0.25], [x, z - 0.25]); }
    return [...seen].map((k) => k.split(',').map(Number));
  };
  assert.equal(new Set(g.s.players.map((p) => `${p.x}/${p.z}`)).size, 8);
  for (const p of g.s.players) { assert.ok(p.z > 1.8 && L.isHall(p.x, p.z) && L.distance(L.collide({ x: p.x, z: p.z }), p) < 0.01); assert.ok(walk([p.x, p.z]).some(([x, z]) => L.distance({ x, z }, L.HOST) < 3), `${p.id} kommt ins Studio`); }
  assert.ok(L.isHall(g.s.host.x, g.s.host.z) && openDoors(g.s).includes('studio') && g.s.doors.dressing);
  for (let i = 0; i < 240; i++) { g.tick(50); const p = g.s.host; if (p.x > 12.6 && p.x < 13.6) continue; assert.ok(L.distance(L.collide({ x: p.x, z: p.z }, 0.25, [], ['studio', 'dressing']), p) < 1e-6, `stößt an bei ${p.x.toFixed(1)}/${p.z.toFixed(1)}`); }
  assert.ok(!g.s.host.moving && L.distance(g.s.host, L.HOST) < 0.01);
  while (g.s.pre) g.tick(50);
  assert.deepEqual([g.s.host.at, g.s.host.x, g.s.host.z], ['desk', L.HOST.x, L.HOST.z]);
});
test('Vorlauf: Sind alle bereit und sitzt der Saal, beginnt der Countdown, sonst nach der Zeit', () => {
  const make = () => { const g = createGame(rng(3), { events: false, pre: true }); g.join('a', 'A'); g.join('b', 'B'); return g; };
  const g = make(); g.start();
  assert.ok(g.s.pre && g.s.phase === 'running');
  g.act('a', 'emote', 1); g.act('b', 'emote', 0); g.act('a', 'cut0'); g.act('a', 'quieter');
  assert.deepEqual(g.s.pre.ready, ['a'], 'nur Daumen hoch zählt');
  run(g, 3); g.act('b', 'emote', 1);
  assert.ok(!g.s.pre.go, 'erst muss der Saal sitzen');
  while (!g.s.pre.go) g.tick(50);
  assert.ok(g.s.pre.at < 30_000 && g.s.t === 0);
  while (g.s.pre) g.tick(50);
  assert.ok(g.s.t < 100 && g.s.live === 0 && Math.abs(g.s.level) < 0.05 && Math.abs(g.s.rating - 50) < 1);
  const h = make(); h.start(); run(h, 36.2); assert.ok(h.s.pre.go, 'niemand meldet sich'); run(h, 5.2); assert.equal(h.s.pre, null);
  const q = make(); q.setPlan({ count: 2, pre: false }); q.start(); assert.equal(q.s.pre, null, 'abgewählt');
});
test('no game state contains a look', () => {
  const g = createGame(rng(3), { events: false, pre: true });
  g.join('a', 'A');
  assert.equal(JSON.stringify(g.view()).includes('"look"'), false);
});

test('Sendung: eine untätige Crew von vier bekommt eine 6', () => {
  const g = crew(4, 7, 'normal');
  for (let i = 0; g.s.phase === 'running' && i < 100_000; i++) g.tick(50);
  assert.equal(g.s.phase, 'over');
  assert.equal(g.s.newspaper.grade, '6');
});

test('Protokoll: nur die Pointe (Wert 1) zählt als Lacher', () => {
  const [miss, hit] = [0, 1].map((v) => { const g = crew(2, 7, 'normal', false); g.tick(50); g.act('p0', 'laugh', v); return g.record().people.p0.laughs; });
  assert.deepEqual([miss, hit], [0, 1]);
});

test('Endscreen: zurück in die Lobby, neue Leute kommen dazu', () => {
  const g = crew(2);
  g.s.rating = -1; g.tick(50);
  assert.equal(g.s.phase, 'over');
  const round = g.s.round;
  Object.assign(g.s.players[0], { yaw: 2.1, pitch: -0.6, y: 0.3, low: true });
  g.toLobby();
  const [p] = g.s.players;
  assert.deepEqual([p.yaw, p.pitch, p.y, p.low], [0, 0, 0, false], 'fürs Gruppenbild wieder nach vorn');
  assert.deepEqual([g.s.phase, g.s.newspaper, g.s.round], ['lobby', null, round + 1]);
  assert.equal(g.join('neu', 'Neu'), true);
  g.start();
  assert.deepEqual([g.s.phase, g.s.round, g.s.players.length], ['running', round + 1, 3]);
});

test('Studiogast: Im Stromausfall ruht das Gespräch und der Redebeitrag beginnt danach neu', () => {
  const g = crew(2, 5, 'normal', false, null, undefined, false, { count: 3, off: ['cooking', 'shopping', 'weather', 'quiz', 'outside'], acts: [] });
  const go = (ms) => { for (let i = 0; i < ms / 50; i++) { g.tick(50); g.s.rating = 60; } };
  while (!g.s.lady) go(100);
  go(3000);
  assert.equal(g.s.speaker, 'host');
  g.s.mishaps.push({ id: 999, type: 'blackout', phase: 'on', left: 1e9, total: 1e9, fuses: {} });
  go(20_000);
  assert.equal(g.s.speaker, 'host', 'im Dunkeln antwortet niemand');
  g.s.mishaps = [];
  go(3000);
  assert.equal(g.s.speaker, 'host', 'er setzt neu an');
  go(8000);
  assert.equal(g.s.speaker, 'guest');
});

const rated = (levels, opts = {}) => {
  const g = createGame(rng(3), opts);
  levels.forEach((level, i) => g.join('p' + i, 'P' + i, { level, seen: [] }));
  return g;
};

test('Komplexität: Vorschlag, Wahl des Hosts und Grenzen', () => {
  const g = rated([7, 3]);
  assert.equal(g.s.complexity, 4);
  g.setComplexity(9); assert.equal(g.s.complexity, 7); // höchstens das Level des Hosts
  g.setComplexity(2); assert.equal(g.s.complexity, 2);
  g.setComplexity('x'); assert.equal(g.s.complexity, 2);
  g.act('p1', 'profile', { level: 6, seen: [] });
  assert.equal(g.s.players[1].level, 6);
});

test('ohne Profil ist alles offen, Unsinn aus dem Netz ist Level 1', () => {
  const g = createGame(rng(1)); g.join('a', 'A');
  assert.equal(g.s.complexity, 11);
  assert.equal(g.s.suggestion, null);
  g.join('b', 'B', null);
  assert.equal(g.s.players[1].level, 1);
});

test('auf jedem Level mit 1 bis 8 Leuten entsteht ein Ablauf ohne Gesperrtes', () => {
  for (let level = 1; level <= 11; level++) for (let n = 1; n <= 8; n++) {
    const g = rated(Array(n).fill(level));
    g.setComplexity(level); g.setPlan({ count: 12, off: [], acts: [] }); g.start();
    for (const seg of g.s.rundown) assert.ok(['intro', 'finale'].includes(seg.id) || unlocked(seg.id, level), `${seg.id} auf Level ${level}`);
    const seen = new Set();
    while (g.s.phase === 'running' && g.s.t < 200_000) { g.tick(250); g.s.mishaps.forEach((m) => seen.add(m.type)); if (g.s.stage?.kind === 'guest' && g.s.stage.act) seen.add('act:' + g.s.stage.act); if (g.s.standin) seen.add('standin'); if (g.s.spot) seen.add('spot'); }
    for (const key of seen) assert.ok(unlocked(key, level), `${key} auf Level ${level}`);
  }
});

const knowing = (seen, n = 4, opts = {}) => {
  const g = createGame(rng(5), opts);
  for (let i = 0; i < n; i++) g.join('p' + i, 'P' + i, { level: 11, seen });
  g.setComplexity(11);
  return g;
};
const ALL = Object.keys(UNLOCKS);

test('höchstens zwei unbekannte Rubriken je Sendung', () => {
  for (let seed = 0; seed < 20; seed++) {
    const g = knowing(['cooking', 'basics', 'change'], 4, { pre: true });
    g.setPlan({ count: 12, off: [], acts: [] }); g.start();
    const unknown = new Set(g.s.rundown.map((x) => x.id).filter((id) => RUBRICS[id].slot && id !== 'cooking' && id !== 'guest'));
    assert.ok(unknown.size <= 2, [...unknown].join());
    assert.ok(g.s.probes.length <= 2);
  }
});

test('wer alles kennt, probt nichts', () => {
  const g = knowing(ALL); g.start();
  assert.deepEqual(g.s.probes, []);
  assert.deepEqual(g.s.novel, []);
});

test('eine neue Panne kommt allein und mit doppelter Zeit', () => {
  const fresh = knowing(ALL.filter((k) => k !== 'camera'), 4, { events: false }), old = knowing(ALL, 4, { events: false });
  for (const g of [fresh, old]) { g.start(); g.spawn('camera'); }
  assert.equal(fresh.s.mishaps[0].total, old.s.mishaps[0].total * 2);
  assert.equal(fresh.s.mishaps[0].novel, true);
  assert.ok(MISHAPS.camera.intro);
});

test('die Auswertung nennt Rubriken und Bekanntes, abgesetzt zählt nur Fertiges', () => {
  const done = knowing([], 3, { events: false }), off = knowing([], 3, { events: false });
  done.start(); done.s.t = showTime(done.s.rundown); done.tick(1);
  assert.equal(done.s.newspaper.xp.rubrics, done.s.rundown.filter((x) => RUBRICS[x.id].slot).length);
  assert.ok(done.s.newspaper.xp.met.includes('basics'));
  off.start(); off.s.rating = 0; off.tick(1);
  assert.equal(off.s.newspaper.xp.rubrics, 0);
});

test('ein Neuling bei einem Host auf Level 10', () => {
  const g = createGame(rng(9), { pre: true });
  g.join('h', 'Simon', { level: 11, seen: ALL }); g.join('n', 'Max', { level: 1, seen: [] });
  assert.deepEqual(g.s.suggestion, { value: 2, reason: 'weil Max auf Level 1 ist' });
  g.start();
  assert.deepEqual(g.s.probes.slice(0, 2).map((q) => q.id), ['basics', 'change']);
  assert.ok(g.s.probes.length >= 3 && g.s.probes.length <= 4);
});

test('Komplexität bleibt während der Sendung, danach gilt der neue Vorschlag', () => {
  const g = rated([7, 3]);
  g.start();
  g.leave('p1');
  assert.equal(g.s.complexity, 4, 'mitten in der Sendung bleibt sie');
  g.s.rating = 0; g.tick(250);
  assert.equal(g.s.phase, 'over');
  assert.equal(g.s.suggestion.value, 7);
  assert.equal(g.s.complexity, 7);
});

test('ein neuer Fall kommt auch bei direktem Aufruf allein', () => {
  const g = knowing(ALL.filter((k) => k !== 'camera'), 4, { events: false });
  g.start(); g.spawn('curse'); g.spawn('camera');
  assert.equal(g.s.mishaps.length, 1);
  assert.equal(g.s.mishaps[0].type, 'curse');
});

test('der Hebel im Vorlauf bringt einen Jubel, keinen endlosen', () => {
  const g = createGame(rng(1), { pre: true }); g.join('a', 'A'); g.start();
  g.move('a', { x: LEVER.x, z: LEVER.z, yaw: 0 }); g.act('a', 'lever');
  let before = 0.5, cheers = 0;
  for (let i = 0; i < 100; i++) { g.tick(100); cheers += roars(before, g.s.mood); before = g.s.mood; }
  assert.equal(g.s.mood, 1);
  assert.equal(cheers, 1);
});

test('zu zweit macht einer nur Regie, der andere Ton und Publikum', () => {
  const posts = (g) => g.s.players.map((p) => p.posts);
  const g = crew(2);
  assert.deepEqual(posts(g), [['control'], ['booth', 'crowd']]);
  g.start(); g.s.rating = 0; g.tick(100); g.start();
  assert.deepEqual(posts(g), [['booth', 'crowd'], ['control']]); // in der nächsten Sendung wird getauscht
});

test('Die Sendung wird nur so lang, wie das Level des Hosts erlaubt', () => {
  const g = crew(3); g.s.players[0].level = 3; g.s.phase = 'over'; g.setPlan({ count: 9 }); g.start();
  assert.equal(g.s.plan.count, 9); // der Wunsch bleibt gespeichert
  assert.equal(slotsOf(g).length, 4);
});

test('Studiogast ohne freie Auftritte: Wer ihn kennt, probt ihn nicht noch einmal', () => {
  const g = createGame(rng(9), { pre: true });
  for (const id of ['a', 'b', 'c']) g.join(id, id, { level: 2, seen: ['basics', 'change', 'cooking', 'guest'] });
  g.start();
  assert.ok(g.s.rundown.some((x) => x.id === 'guest'));
  assert.deepEqual(g.s.probes, []);
});
