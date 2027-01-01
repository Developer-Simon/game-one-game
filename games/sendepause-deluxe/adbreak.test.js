import test from 'node:test';
import assert from 'node:assert/strict';
import { crew } from './testcrew.js';
import { DRAIN, canCall } from './adbreak.js';
import { tasks } from './overtime.js';
import { MISHAPS, PROPS, tuning } from './mishaps.js';
import { DESKS } from './layout.js';
import { createGame } from './rules.js';
import { rng } from './testcrew.js';
import { segmentAt } from './rundown.js';
import * as L from './layout.js';
import { EMOTES } from '../../core/gestures/emotes.js';
import { near } from './fan.js';
import { HANGS } from './standin.js';
import { LADY } from './contest.js';
import { cards } from './adbreak.js';

const THUMBS = EMOTES.findIndex((e) => e.id === 'thumbs');
const run = (g, ms) => { for (let i = 0; i < ms / 50; i++) g.tick(50); };
const go = (g, ms) => { for (let i = 0; i < ms / 50; i++) { g.tick(50); g.s.rating = 50; } };
// Eine Crew mit einer überzogenen Kamera: die läuft nicht von selbst ab, also ist die Crew überzogen
const late = (n, level = 'normal', rundown = ['intro', 'shopping', 'finale'], seed = 7) => {
  const g = crew(n, seed, level, false, rundown, undefined, false, null, true);
  g.spawn('camera');
  const [m] = g.s.mishaps;
  m.left = -2000;
  return { g, m };
};
const breakOn = (g) => { g.act('p0', 'adbreak'); run(g, 5000); };

test('Werbepause: nichts passiert, solange nichts überzogen ist', () => {
  const g = crew(3, 7, 'normal', false);
  g.act('p0', 'adbreak');
  assert.equal(g.s.ad, null);
});

test('Werbepause: nicht vor der Sendung, nicht bei Chef, Niesen, Fluchen oder Applaus', () => {
  for (const type of ['boss', 'sneeze', 'curse', 'applause']) {
    const { g } = late(3);
    g.spawn(type);
    g.act('p0', 'adbreak');
    assert.equal(g.s.ad, null, type);
  }
  const { g } = late(3);
  g.s.pre = {};
  g.act('p0', 'adbreak');
  assert.equal(g.s.ad, null, 'Vorlauf');
});

test('Werbepause: jeder, der nicht gebunden ist, kann sie rufen', () => {
  const { g } = late(3);
  g.act('p2', 'adbreak');
  assert.equal(g.s.ad.phase, 'announce');
});

test('Werbepause: Ansage, dann Pause, und alle Uhren stehen still', () => {
  const { g } = late(3);
  go(g, 40_000); // mitten im Verkauf
  const clocks = (s) => [s.stage?.left, s.change?.left, s.standin?.left, ...s.mishaps.map((m) => m.left)].map((x) => (typeof x === 'number' ? Math.round(x) : x));
  g.act('p0', 'adbreak');
  assert.equal(g.s.ad.phase, 'announce');
  run(g, 4900);
  assert.equal(g.s.ad.phase, 'announce');
  run(g, 200);
  assert.equal(g.s.ad.phase, 'on');

  const before = { clocks: clocks(g.s), level: g.s.level, mood: g.s.mood, count: g.s.mishaps.length, seg: segmentAt(g.s.rundown, g.s.t).n, t: g.s.t };
  run(g, 60_000);
  assert.deepEqual(clocks(g.s), before.clocks);
  assert.equal(g.s.level, before.level);
  assert.equal(g.s.mood, before.mood);
  assert.equal(g.s.mishaps.length, before.count);
  assert.equal(segmentAt(g.s.rundown, g.s.t).n, before.seg);
  assert.equal(g.s.t, before.t + 60_000);
});

test('Werbepause: die Quote sinkt um Stufe mal Sekunden, bei allen Stufen und 1 oder 8 Leuten', () => {
  for (const level of Object.keys(DRAIN)) {
    for (const n of [1, 8]) {
      const { g } = late(n, level);
      g.s.rating = 90;
      g.act('p0', 'adbreak');
      run(g, 10_000);
      assert.ok(Math.abs(g.s.rating - (90 - DRAIN[level] * 10)) < 1e-6, `${level} mit ${n} Leuten: ${g.s.rating}`);
    }
  }
});

test('Werbepause: gelöste Schritte bringen nichts, falsche Requisiten kosten nichts', () => {
  const { g, m } = late(2);
  breakOn(g);
  const before = g.s.rating;
  g.act('p0', 'cam' + m.cam);
  assert.equal(g.s.rating, before, 'Kamera gelöst');
  assert.ok(!g.s.mishaps.includes(m));
  g.spawn('prop');
  const pm = g.s.mishaps.find((x) => x.type === 'prop');
  pm.phase = 'on';
  g.s.players[0].item = PROPS.find((x) => x.id !== pm.want).id;
  g.act('p0', 'host');
  assert.equal(g.s.rating, before, 'falsche Requisite');
});

test('Werbepause: die Ziege wird trotzdem hinausgebracht', () => {
  const { g } = late(2);
  g.spawn('goat');
  const goat = g.s.mishaps.find((m) => m.type === 'goat');
  go(g, MISHAPS.goat.warn + 100);
  const [p] = g.s.players;
  g.move(p.id, { x: goat.x, z: goat.z, yaw: 0 });
  g.act(p.id, 'goat');
  assert.ok(goat.holder === p.id);
  g.act('p0', 'adbreak');
  g.move(p.id, { ...L.EXIT, yaw: 0 });
  run(g, 10_000);
  assert.ok(!g.s.mishaps.includes(goat), 'draußen');
});

test('Werbepause: die Sicherungen werden in der Pause trotzdem gefunden', () => {
  const { g } = late(2);
  g.spawn('blackout');
  const fuse = g.s.mishaps.find((m) => m.type === 'blackout');
  fuse.phase = 'on';
  g.act('p0', 'adbreak');
  g.act('p0', 'fuse0');
  g.act('p1', 'fuse1');
  assert.ok(!g.s.mishaps.includes(fuse), 'beide Sicherungen');
});

test('Werbepause: Daumen hoch von allen startet den Countdown, wer zurücknimmt, bricht ihn ab', () => {
  const { g } = late(2);
  breakOn(g);
  g.act('p0', 'emote', THUMBS);
  assert.equal(g.s.ad.phase, 'on', 'nur einer bereit');
  g.act('p1', 'emote', THUMBS);
  assert.equal(g.s.ad.phase, 'count');
  g.act('p0', 'emote', THUMBS);
  assert.equal(g.s.ad.phase, 'on');
});

test('Werbepause: andere Zeichen ändern die Bereitschaft nicht', () => {
  const { g } = late(1);
  breakOn(g);
  g.act('p0', 'emote', 0);
  assert.deepEqual(g.s.ad.ready, []);
  assert.equal(g.s.ad.phase, 'on');
});

test('Werbepause: geht der letzte Unbereite, startet der Countdown', () => {
  const { g } = late(2);
  breakOn(g);
  g.act('p0', 'emote', THUMBS);
  assert.equal(g.s.ad.phase, 'on');
  g.leave('p1');
  run(g, 50);
  assert.equal(g.s.ad.phase, 'count');
});

test('Werbepause: die Quote leer heißt Sendung aus', () => {
  const { g } = late(1);
  g.s.rating = 0.1;
  g.act('p0', 'adbreak');
  run(g, 1000);
  assert.equal(g.s.phase, 'over');
});

test('Werbepause: nach dem Einsteigen gibt es keine Hilfe und nur die Pausenkosten', () => {
  const { g, m } = late(2);
  breakOn(g);
  g.act('p0', 'cam' + m.cam);
  g.act('p0', 'emote', THUMBS);
  g.act('p1', 'emote', THUMBS);
  assert.equal(g.s.ad.phase, 'count');
  const at = g.s.rating;
  run(g, 5000);
  assert.equal(g.s.ad, null);
  assert.equal(g.s.help, null);
  assert.ok(Math.abs(g.s.rating - (at - DRAIN.normal * 5)) < 1e-6, `Quote ${g.s.rating}`);
});

// ---------- Rettung: jede offene Aufgabe einmal, mit Kosten und Satz ----------
const tasksBy = (s) => new Map(tasks(s).map((t) => [t.key, t.left]));
// Die Quote hält der Test oben: Sonst endet eine untätige Crew vor dem Zustand, den er prüfen will
const reach = (g, pred, max = 4000) => { for (let i = 0; i < max && !pred(g.s); i++) { g.tick(50); g.s.rating = Math.max(g.s.rating, 60); } assert.ok(pred(g.s), 'Zustand nicht erreicht'); };
const sitDown = (g) => { const st = g.s.stage; g.move(st.who, { ...L.GUEST, yaw: 0 }); g.act(st.who, 'chair'); };
const atDesk = (g) => { const st = g.s.stage; g.move(st.who[0], { ...DESKS[0], yaw: 0 }); g.act(st.who[0], 'desk'); };
// Der Reporter nimmt das Mikro und steht damit auf der Straße: aus der Suche wird die Befragung
const onStreet = (g) => { const st = g.s.stage; g.move(st.rep, { ...L.CASE, yaw: 0 }); g.act(st.rep, 'mic'); g.move(st.rep, { x: 21, z: 2, yaw: 0 }); };
// Irgendein Spieler, der nicht gebunden ist, ruft die Pause. Gebundene kommen am Pult nicht hin
const callBreak = (g) => { for (const p of g.s.players) { if (g.s.ad) return; g.act(p.id, 'adbreak'); } };
// Alle, die noch nicht bereit sind, geben Daumen hoch. Gibt die Zahl der Ticks zurück, die die Pause lief
function endBreak(g) {
  let ticks = 0;
  while (g.s.ad && ticks++ < 600) {
    if (g.s.ad.phase === 'on') for (const p of g.s.players) if (!g.s.ad.ready.includes(p.id)) g.act(p.id, 'emote', THUMBS);
    g.tick(50);
  }
  assert.equal(g.s.ad, null, 'Pause endet');
  return ticks;
}
// Eine Sendung ohne Steuerung: Jede Pause wird gerufen, sobald etwas überzogen ist. Ergibt, ob das Finale erreicht wird
function idleToEnd(g) {
  let finale = false;
  for (let i = 0; i < 60_000 && g.s.phase === 'running'; i++) {
    if (!g.s.ad && canCall(g.s)) callBreak(g);
    if (g.s.ad) for (const p of g.s.players) if (!g.s.ad.ready.includes(p.id)) g.act(p.id, 'emote', THUMBS);
    g.s.rating = Math.max(g.s.rating, 60); // wie oben: die Quote ist nicht das Thema, der Ablauf schon
    g.tick(50);
    if (segmentAt(g.s.rundown, g.s.t).id === 'finale') finale = true;
  }
  return finale;
}
// Eine Sendung mit Einspringen: Der Moderator kann gehen, der Tisch braucht dann jemanden
const standinCrew = (n) => {
  const g = createGame(rng(7), { events: false, rundown: ['intro', 'finale'], act: null, spots: false, acting: true, standins: true });
  for (let i = 0; i < n; i++) g.join('p' + i, 'P' + i);
  g.setDifficulty('normal');
  g.start();
  return g;
};
const STAND = (over) => ({ who: null, why: 'mood', n: 0, log: [], texts: [0, 1, 2, 3, 4], emote: null, gap: 0, phase: 'call', left: -1, total: 10_000, ...over });

// Jede Zeile der Rettungstabelle: setup baut die überzogene Aufgabe. cost in Punkten je tune.bad
const overdueAt = (g, until, force) => { reach(g, until); force(g); };
const ROWS = [
  { name: 'Koch kommt nicht (actor call)', n: 4, rundown: ['intro', 'cooking', 'finale'], setup: (g) => overdueAt(g, (s) => s.stage?.kind === 'cooking' && s.stage.phase === 'call', (x) => { x.s.stage.left = -1; }), cost: 4, who: 'chef', text: 'Ich mach das schon.' },
  { name: 'Kochschritt (cooking step)', n: 3, rundown: ['intro', 'cooking', 'finale'], setup: (g) => overdueAt(g, (s) => s.stage?.kind === 'cooking' && s.stage.phase === 'step' && !s.stage.alone, (x) => { x.s.stage.left = -1; }), cost: 6, who: 'chef', text: 'Rein damit!' },
  { name: 'Teleshopping', n: 2, rundown: ['intro', 'shopping', 'finale'], setup: (g) => overdueAt(g, (s) => s.stage?.kind === 'shopping' && s.stage.phase === 'offer', (x) => { x.s.stage.left = -1; }), cost: 12, who: 'lady', text: 'Nehm ich. Was kostet das?' },
  { name: 'Wetter', n: 2, rundown: ['intro', 'weather', 'finale'], setup: (g) => overdueAt(g, (s) => s.stage?.kind === 'weather' && s.stage.phase === 'ask', (x) => { x.s.stage.left = -1; }), cost: 12, who: 'host', text: 'Draußen ist … Wetter.' },
  { name: 'Studiogast kommt nicht (guest call)', n: 3, rundown: ['intro', 'guest', 'finale'], act: 'quiz', setup: (g) => overdueAt(g, (s) => s.stage?.kind === 'guest' && s.stage.phase === 'call', (x) => { x.s.stage.left = -1; }), cost: 6, who: 'lady', text: 'Ich war eh im Flur.' },
  { name: 'Kreuzverhör (quiz)', n: 3, rundown: ['intro', 'guest', 'finale'], act: 'quiz', setup: (g) => { reach(g, (s) => s.stage?.kind === 'guest' && s.stage.phase === 'call'); sitDown(g); overdueAt(g, (s) => s.stage?.kind === 'guest' && s.stage.phase === 'show', (x) => { x.s.stage.left = -1; }); }, cost: 9, who: 'lady', text: 'Das weiß doch jeder!' },
  { name: 'Zaubertrick (magic)', n: 3, rundown: ['intro', 'guest', 'finale'], act: 'magic', setup: (g) => { reach(g, (s) => s.stage?.kind === 'guest' && s.stage.phase === 'call'); sitDown(g); overdueAt(g, (s) => s.stage?.kind === 'guest' && s.stage.phase === 'show', (x) => { x.s.stage.left = -1; }); }, cost: 9, who: 'lady', text: 'Der Hut ist leer, junger Mann.' },
  { name: 'Turm (tower)', n: 3, rundown: ['intro', 'guest', 'finale'], act: 'tower', setup: (g) => { reach(g, (s) => s.stage?.kind === 'guest' && s.stage.phase === 'call'); sitDown(g); overdueAt(g, (s) => s.stage?.kind === 'guest' && s.stage.phase === 'show', (x) => { x.s.stage.left = -1; }); }, cost: 9, who: 'lady', text: 'Das reicht jetzt.' },
  { name: 'Jonglieren (juggle)', n: 3, rundown: ['intro', 'guest', 'finale'], act: 'juggle', setup: (g) => { reach(g, (s) => s.stage?.kind === 'guest' && s.stage.phase === 'call'); sitDown(g); overdueAt(g, (s) => s.stage?.kind === 'guest' && s.stage.phase === 'show', (x) => { x.s.stage.left = -1; }); }, cost: 9, who: 'lady', text: 'Das reicht jetzt.' },
  { name: 'Kandidat kommt nicht ans Pult (contest call)', n: 2, rundown: ['intro', 'quiz', 'finale'], setup: (g) => overdueAt(g, (s) => s.stage?.kind === 'contest' && s.stage.phase === 'call', (x) => { x.s.stage.left = -1; }), cost: 4, who: 'lady', text: 'Ich spiele mit!' },
  { name: 'Quizfrage (contest question)', n: 2, rundown: ['intro', 'quiz', 'finale'], setup: (g) => { reach(g, (s) => s.stage?.kind === 'contest' && s.stage.phase === 'call'); atDesk(g); overdueAt(g, (s) => s.stage?.kind === 'contest' && s.stage.phase === 'ask', (x) => { x.s.stage.left = -1; }); }, cost: 9, who: 'lady', text: 'Das weiß doch jeder!' },
  { name: 'Reporter kommt nicht (outside call)', n: 2, rundown: ['intro', 'outside', 'finale'], setup: (g) => overdueAt(g, (s) => s.stage?.kind === 'outside' && s.stage.phase === 'call', (x) => { x.s.stage.left = -1; }), cost: 4, who: 'lady', text: 'Geben Sie her!' },
  { name: 'Befragung fällt aus (outside find)', n: 2, rundown: ['intro', 'outside', 'finale'], setup: (g) => { reach(g, (s) => s.stage?.kind === 'outside' && s.stage.phase === 'call'); onStreet(g); overdueAt(g, (s) => s.stage?.kind === 'outside' && s.stage.phase === 'find', (x) => { x.s.stage.left = -1; }); }, cost: 4, who: 'lady', text: 'Geben Sie her!' },
  { name: 'Ersatz am Tisch kommt nicht (stand-in call)', n: 3, rundown: ['intro', 'finale'], standins: true, setup: (g) => { Object.assign(g.s, { outs: 1, standin: STAND({}) }); }, cost: 6, who: 'lady', text: 'Setzen Sie sich, ich mach das.' },
  { name: 'Geste am Tisch verpasst (stand-in gesture)', n: 3, rundown: ['intro', 'finale'], standins: true, setup: (g) => { Object.assign(g.s, { outs: 1, standin: STAND({ who: 'p1', n: 1, emote: 0, phase: 'play', total: 4000 }) }); }, cost: 3, who: 'lady', text: 'Setzen Sie sich, ich mach das.' },
  { name: 'Umbau zu langsam (change)', n: 3, rundown: ['intro', 'cooking', 'change', 'shopping', 'finale'], setup: (g) => { reach(g, (s) => s.stage?.kind === 'cooking' && s.stage.phase === 'step'); g.s.stage.phase = 'done'; overdueAt(g, (s) => s.change?.phase === 'on', (x) => { x.s.change.left = -1; }); }, cost: 8, who: 'interns', text: 'Fertig, Chef!' },
  { name: 'Einspieler läuft nicht (clip wait)', n: 2, rundown: ['intro', 'clip', 'finale'], setup: (g) => overdueAt(g, (s) => s.stage?.kind === 'clip' && s.stage.phase === 'wait', (x) => { x.s.stage.left = -1; }), cost: 5, who: 'host', text: 'Verzeihung.' },
  { name: 'Schwarzbild (clip black)', n: 2, rundown: ['intro', 'clip', 'finale'], setup: (g) => overdueAt(g, (s) => s.stage?.kind === 'clip' && s.stage.phase === 'wait', (x) => { Object.assign(x.s.stage, { phase: 'black', left: -1, total: 5000 }); }), cost: 0, who: 'host', text: 'Verzeihung.' },
  { name: 'Kamera ausgefallen (camera)', n: 2, rundown: ['intro', 'finale'], setup: (g) => { g.spawn('camera'); Object.assign(g.s.mishaps.find((m) => m.type === 'camera'), { phase: 'on', left: -2000 }); }, cost: 12, who: 'lady', text: 'Einmal draufhauen!' },
  { name: 'Licht aus (blackout)', n: 2, rundown: ['intro', 'finale'], setup: (g) => { g.spawn('blackout'); Object.assign(g.s.mishaps.find((m) => m.type === 'blackout'), { phase: 'on', left: -2000 }); }, cost: 12, who: 'lady', text: 'Licht an!' },
  { name: 'Requisite fehlt (prop)', n: 2, rundown: ['intro', 'finale'], setup: (g) => { g.spawn('prop'); Object.assign(g.s.mishaps.find((m) => m.type === 'prop'), { phase: 'on', left: -2000 }); }, cost: 12, who: 'lady', text: 'Bitte schön.' },
  { name: 'Superfan (fan)', n: 2, rundown: ['intro', 'finale'], setup: (g) => { g.spawn('fan'); Object.assign(g.s.mishaps.find((m) => m.type === 'fan'), { phase: 'on', left: -2000 }); }, cost: 12, who: 'lady', text: 'Raus mit Ihnen!' },
];

for (const row of ROWS) {
  test(`Rettung, ${row.name}: einmal, mit Kosten und Satz, danach geht die Sendung weiter`, () => {
    const g = row.standins ? standinCrew(row.n) : crew(row.n, 7, 'normal', false, row.rundown, row.act, false, null, true);
    if (row.standins) { g.s.rundown = crew(1, 7, 'normal', false, ['intro', 'finale']).s.rundown; }
    row.setup(g);
    g.s.rating = 90;
    const open = tasksBy(g.s), help = g.s.help;
    callBreak(g);
    assert.ok(g.s.ad, 'Pause ruft');
    const r0 = g.s.rating;
    const ticks = endBreak(g);
    const bad = tuning(g.s.players.length, 'normal', g.s.plan.count).bad;
    const want = r0 - DRAIN.normal * 0.05 * ticks - row.cost * bad;
    assert.ok(Math.abs(g.s.rating - want) < 1e-9, `Kosten: ${g.s.rating} statt ${want}`);
    assert.notEqual(g.s.help, help, 'Hilfe gesetzt');
    assert.equal(g.s.help.who, row.who);
    assert.equal(g.s.help.text, row.text);
    for (const t of tasks(g.s)) if (open.get(t.key) >= 0) assert.equal(t.left, open.get(t.key), `${t.key} läuft weiter`);
    assert.ok(idleToEnd(g), 'Die Sendung erreicht das Finale');
  });
}

test('Einspringen, Ersatz: nach der Rettung kommt Frau Krawuttke, dann ist der Tisch wieder leer', () => {
  const g = standinCrew(3);
  Object.assign(g.s, { outs: 1, standin: STAND({}) });
  g.s.rating = 90;
  callBreak(g);
  endBreak(g);
  assert.equal(g.s.standin.phase, 'lady');
  assert.ok(g.s.rating < 90 - 2 && g.s.lady.table);
  run(g, 7000);
  assert.equal(g.s.speaker, 'sub');
  for (let i = 0; i < 600 && g.s.standin; i++) g.tick(50);
  assert.equal(g.s.standin, null);
});

test('Einspringen, Geste: eine gerettete Geste zählt als verpasst', () => {
  const g = standinCrew(3);
  Object.assign(g.s, { outs: 1, standin: STAND({ who: 'p1', n: 1, emote: 0, phase: 'play', total: 4000 }) });
  g.s.rating = 90;
  callBreak(g);
  endBreak(g);
  assert.deepEqual(g.s.standin.log, [false]);
});

test('Überprüfung 1: ein gerufener Koch verlässt die Sendung, und der Ersatz kommt sofort', () => {
  const g = crew(4, 7, 'normal', false, ['intro', 'cooking', 'finale'], undefined, false, null, true);
  reach(g, (s) => s.stage?.kind === 'cooking' && s.stage.phase === 'call');
  g.leave(g.s.stage.who);
  g.tick(50);
  assert.equal(g.s.phase, 'running');
  assert.equal(g.s.stage.phase, 'wait');
});

test('Überprüfung 1: ein gebundener Studiogast verlässt die Sendung, und Frau Krawuttke setzt sich', () => {
  const g = crew(3, 7, 'normal', false, ['intro', 'guest', 'finale'], 'quiz', false, null, true);
  reach(g, (s) => s.stage?.kind === 'guest' && s.stage.phase === 'call');
  g.leave(g.s.stage.who);
  g.s.stage.left = -1;
  g.tick(50);
  assert.equal(g.s.phase, 'running');
  assert.equal(g.s.stage.phase, 'sub');
});

// ---------- Was in der Pause nicht weiterläuft: Herd, Ziege, Interview, Quiz, Superfan, Einspringen, Vorhang ----------
const fireOn = (g) => g.s.mishaps.some((m) => m.type === 'fire');
const stepAtStove = (seed = 7) => {
  const g = crew(2, seed, 'normal', false, ['intro', 'cooking', 'finale'], undefined, false, null, true);
  reach(g, (s) => s.stage?.kind === 'cooking' && s.stage.phase === 'step');
  g.s.rating = 90;
  g.s.stage.calm = 0;
  return g;
};
test('Werbepause: der Herd wird nicht heiß', () => {
  const ctrl = stepAtStove();
  run(ctrl, 8000);
  assert.ok(ctrl.s.stage.hot > 0 || fireOn(ctrl), 'ohne Pause wird der Herd heiß');
  const g = stepAtStove();
  g.s.stage.left = -1; // überzogen, damit die Pause gerufen werden kann
  callBreak(g);
  assert.ok(g.s.ad, 'Pause läuft');
  run(g, 60_000);
  assert.equal(g.s.stage.hot, 0, 'kein Topf wird heiß');
  assert.ok(!fireOn(g), 'kein Feuer');
});

test('Werbepause: die Ziege frisst nicht weiter', () => {
  const { g } = late(2);
  g.spawn('goat');
  const goat = g.s.mishaps.find((m) => m.type === 'goat');
  go(g, MISHAPS.goat.warn + 13_000); // erst läuft sie zum Teleprompter, dann frisst sie
  assert.ok(goat.eaten > 0 && goat.holder === null, 'ohne Pause frisst sie');
  callBreak(g);
  const eaten = goat.eaten;
  run(g, 60_000);
  assert.equal(goat.eaten, eaten, 'in der Pause nicht');
  assert.ok(g.s.mishaps.includes(goat), 'sie ist noch da');
});

test('Werbepause: der Superfan klebt am Moderator, und das zählt nicht gegen die Sendung', () => {
  const place = (g) => {
    g.spawn('fan');
    const fan = g.s.mishaps.find((m) => m.type === 'fan');
    const spot = near(g.s.host);
    Object.assign(fan, { phase: 'on', left: -2000, total: 30_000, x: spot.x, z: spot.z, cling: true, held: HANGS - 100 });
    g.s.leaving = null;
    return fan;
  };
  const ctrl = standinCrew(2);
  place(ctrl);
  run(ctrl, 500);
  assert.ok(ctrl.s.leaving, 'ohne Pause geht er');
  const g = standinCrew(2);
  place(g);
  callBreak(g);
  assert.ok(g.s.ad, 'Pause läuft');
  run(g, 2000);
  assert.equal(g.s.leaving, null, 'in der Pause nicht');
});

test('Werbepause: ein Ersatz setzt sich nicht mitten in die Pause', () => {
  const g = standinCrew(3);
  g.spawn('camera');
  Object.assign(g.s.mishaps.find((m) => m.type === 'camera'), { phase: 'on', left: -2000 });
  g.s.leaving = { why: 'mood', at: 0 };
  g.s.rating = 90;
  callBreak(g);
  assert.ok(g.s.ad, 'Pause läuft');
  run(g, 60_000);
  assert.equal(g.s.standin, null, 'kein Ersatz in der Pause');
  assert.ok(g.s.leaving, 'der Abgang wartet');
});

test('Werbepause: das Interview draußen zählt in der Pause nicht', () => {
  // Mitten im Gespräch: Mikro beim Reporter, der Passant spricht, und ein Streich läuft
  const toFind = () => {
    const g = crew(2, 7, 'normal', false, ['intro', 'outside', 'finale'], undefined, false, null, true);
    reach(g, (s) => s.stage?.kind === 'outside' && s.stage.phase === 'call');
    onStreet(g);
    reach(g, (s) => s.stage?.kind === 'outside' && s.stage.phase === 'find');
    return g;
  };
  const talk = (g) => Object.assign(g.s.stage, { phase: 'talk', left: 30_000, total: 30_000, asked: 0, turn: 'rep', mic: 'passer', wrong: 0, off: 0, prank: { x: 0, z: 0, left: 20_000, seen: 0 } });

  const ctrl = toFind();
  talk(ctrl);
  run(ctrl, 1000);
  assert.ok(ctrl.s.stage.wrong > 0, 'ohne Pause zählt ein Fehler');

  const g = toFind();
  g.s.stage.left = -1; // in der Suche ist die Befragung überzogen, deshalb darf die Pause jetzt gerufen werden
  callBreak(g);
  assert.ok(g.s.ad, 'Pause läuft');
  talk(g); // das Gespräch beginnt erst in der Pause, die Uhr steht dabei
  const st = g.s.stage;
  Object.assign(st, { left: 30_000 });
  run(g, 60_000);
  assert.equal(st.wrong, 0, 'kein Mikro-Fehler');
  assert.equal(st.off, 0, 'kein Bild-Fehler');
  assert.ok(st.prank && st.prank.seen === 0 && st.prank.left === 20_000, 'kein Streich läuft weiter');
});

test('Werbepause: der Quizkandidat antwortet nicht, und die Frau wartet nicht', () => {
  const g = crew(2, 7, 'normal', false, ['intro', 'quiz', 'finale'], undefined, false, null, true);
  reach(g, (s) => s.stage?.kind === 'contest' && s.stage.phase === 'call');
  atDesk(g);
  reach(g, (s) => s.stage?.kind === 'contest' && s.stage.phase === 'ask');
  const st = g.s.stage;
  assert.ok(st.who.indexOf(LADY) >= 0, 'Frau Krawuttke am Pult');
  st.left = -1;
  const ctrlReach = st.reach;
  g.tick(50);
  assert.ok(st.reach < ctrlReach, 'ohne Pause läuft die Zeit ab');
  st.reach = ctrlReach;
  callBreak(g);
  assert.ok(g.s.ad, 'Pause läuft');
  run(g, 60_000);
  assert.equal(st.reach, ctrlReach, 'in der Pause läuft nichts ab');
});

// ---------- Texte: Ansage, Rückkehr und Überbrücken ----------
test('Werbepause: der Moderator kündigt sie an und meldet sich nach der Rettung zurück', () => {
  const { g } = late(2);
  callBreak(g);
  assert.equal(g.s.line?.pool, 'hostAd', 'Ansage');
  endBreak(g);
  assert.equal(g.s.line?.pool, 'hostAdBack', 'Rückkehr nach den Rettungen');
});

test('Werbepause: wartet eine Crew auf einen Aufruf, überbrückt der Moderator alle 14 Sekunden', () => {
  const g = crew(4, 7, 'normal', false, ['intro', 'cooking', 'finale'], undefined, false, null, true);
  reach(g, (s) => s.stage?.kind === 'cooking' && s.stage.phase === 'call');
  g.s.stage.left = -1;
  run(g, 13_000);
  assert.notEqual(g.s.line?.pool, 'hostWait', 'noch nicht');
  run(g, 1500);
  assert.equal(g.s.line?.pool, 'hostWait', 'nach 14 Sekunden');
});

// ---------- Karten ----------
const texts = (v, id = 'p0', here = 'studio') => cards(v, id, here).map((c) => c.text);
test('Karten: am Pult, wenn etwas zehn Sekunden überzogen ist', () => {
  const g = crew(4, 7, 'normal', false, ['intro', 'cooking', 'finale'], undefined, false, null, true);
  reach(g, (s) => s.stage?.kind === 'cooking' && s.stage.phase === 'call');
  g.s.stage.left = -9000;
  assert.deepEqual(texts(g.s, 'p0', 'control'), [], 'neun Sekunden: noch nicht');
  g.s.stage.left = -11_000;
  assert.deepEqual(texts(g.s, 'p0', 'studio'), [], 'nicht am Pult');
  assert.deepEqual(texts(g.s, 'p0', 'control'), ['Ihr hängt fest? Der mittlere Knopf rechts an der Wand ruft die Notfall-Werbepause aus, wenn du ihn hältst.']);
});

test('Karten: Ansage, Pause, Countdown', () => {
  const { g } = late(2);
  callBreak(g);
  assert.deepEqual(texts(g.s), ['Der Moderator kündigt die Werbepause an.'], 'Ansage');
  run(g, 5200);
  assert.ok(texts(g.s)[0].startsWith('Notfall-Werbepause. Die Quote sinkt'), 'Pause');
  assert.ok(texts(g.s)[0].endsWith('Bisher 0 von 2.'), 'Bereitschaft');
  g.act('p0', 'emote', THUMBS);
  assert.ok(texts(g.s)[0].endsWith('Bisher 1 von 2.'), 'einer bereit');
  g.act('p1', 'emote', THUMBS);
  assert.deepEqual(texts(g.s).slice(0, 1), ['Gleich sind wir wieder auf Sendung!'], 'Countdown');
});

test('Karten: in der Pause sagen sie, was noch offen ist, oder dass alles erledigt ist', () => {
  const { g, m } = late(2);
  breakOn(g);
  assert.ok(texts(g.s).at(-1).startsWith('Noch offen: '), 'Kamera offen');
  g.act('p0', 'cam' + m.cam);
  assert.equal(texts(g.s).at(-1), 'Alles erledigt. Es kann weitergehen.');
  const c = crew(4, 7, 'normal', false, ['intro', 'cooking', 'finale'], undefined, false, null, true);
  reach(c, (s) => s.stage?.kind === 'cooking' && s.stage.phase === 'call');
  c.s.stage.left = -1;
  callBreak(c);
  run(c, 5200); // erst ist die Ansage dran, dann die Pause
  assert.equal(texts(c.s).at(-1), 'Noch offen: der Koch. Startet ihr jetzt, übernimmt der Kantinenkoch.');
});
