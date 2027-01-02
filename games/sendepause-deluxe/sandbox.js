// Testraum (?sandbox): allein jede Szene ausprobieren, auf Wunsch ohne Zeitdruck. Läuft nur beim Host, an den Regeln ändert er nichts.
import * as L from './layout.js';
import { MISHAPS } from './mishaps.js';
import { buildRundown, moveEnd, RUBRICS } from './rundown.js';
import { ACT_NAMES } from './guest.js';
import { place, setUp } from './change.js';
import { FIELD } from './cameras.js';
import * as preshow from './preshow.js';
import { arrive } from './host.js';
import { opening, titleOf } from './rehearsal.js';
import { EMOTES } from '../../core/gestures/emotes.js';
import { GRIP } from './fan.js';

export const MATES = ['Mia', 'Tom', 'Ada', 'Ben', 'Eva', 'Kai', 'Lou'];
export const ME = 'host';
const HOLD = 0.4; // so viel Zeit bleibt stehen, damit man den Balken noch sieht
const FLOWS = ['curse', 'boss']; // diese Pannen leben vom Takt und laufen normal weiter
const WAITS = ['call', 'find', 'ask', 'offer', 'step', 'show', 'over', 'wait'];
const THUMBS = EMOTES.findIndex((e) => e.id === 'thumbs');
const AD_WAIT = 3000; // so lange dauert es, bis die Kollegen in der Werbepause Daumen hoch zeigen

const show = (id, more) => ({ id, name: RUBRICS[id].name, group: 'Rubriken', rubric: id, ...more });
export const SCENES = [
  { id: 'pre', name: 'Vorlauf', group: 'Rubriken', rubric: 'intro' }, show('cooking'), show('shopping'), show('weather'), show('quiz'), show('clip'), { id: 'change', name: 'Umbau', group: 'Rubriken', rubric: 'change' },
  { id: 'adbreak', name: 'Notfall-Werbepause', group: 'Rubriken', rubric: 'shopping' },
  ...Object.entries(ACT_NAMES).map(([act, name]) => ({ id: act + 'Act', name, group: 'Studiogast', rubric: 'guest', act })),
  ...[{ id: 'basics' }, { id: 'change' }, { id: 'cooking' }, { id: 'shopping' }, { id: 'weather' }, { id: 'quiz' }, { id: 'outside' }, ...Object.keys(ACT_NAMES).map((act) => ({ id: 'guest', act }))]
    .map((probe) => ({ id: 'probe:' + (probe.act ? 'act:' + probe.act : probe.id), name: titleOf(probe), group: 'Proben', rubric: 'intro', probe })),
  { id: 'reporter', name: 'als Reporter', group: 'Außenreporter', rubric: 'outside', rep: ME, op: 'Mia' },
  { id: 'camera4', name: 'an Kamera 4', group: 'Außenreporter', rubric: 'outside', rep: 'Mia', op: ME },
  { id: 'control', name: 'in der Regie', group: 'Außenreporter', rubric: 'outside', rep: 'Mia', op: 'Tom', at: 'control' },
  { id: 'booth', name: 'am Ton', group: 'Außenreporter', rubric: 'outside', rep: 'Mia', op: 'Tom', at: 'booth' },
  { id: 'standin', name: 'Moderator geht', group: 'Einspringen', rubric: 'intro' },
  ...Object.keys(MISHAPS).map((type) => ({ id: type, name: { goat: 'Ziege', fire: 'Feuer', parcel: 'Paket', camera: 'Kamera kaputt', prop: 'Requisite', blackout: 'Stromausfall', fan: 'Superfan', sneeze: 'Niesen', curse: 'Fluchen', boss: 'Senderchef', applause: 'Applaus' }[type] ?? type, group: 'Pannen', rubric: type === 'fire' ? 'cooking' : 'intro', mishap: type })),
];
const SPOTS = { control: { x: -6, z: -3.4, yaw: 0 }, booth: { x: -6, z: 3.6, yaw: Math.PI }, door: { x: 11.4, z: 2.4, yaw: 0 }, aside: { x: 2.4, z: 3.2, yaw: 0 } };
const HOMES = [SPOTS.door, { x: -8.4, z: -3.4, yaw: -Math.PI / 2 }, { x: -8.3, z: 3.9, yaw: -Math.PI / 2 }]; // neben den Pulten, nicht davor

// Startet eine Szene. Liefert, wo man selbst steht, oder null für den normalen Platz
export function launch(game, scene) {
  const { s } = game, mates = s.players.filter((p) => p.id !== ME);
  s.phase = 'lobby';
  s.cast = mates.map((p) => p.id); // wer schon dran war, kommt später: So ist man selbst zuerst an der Reihe
  game.setPlan({ ...s.plan, acts: scene?.act ? Object.keys(ACT_NAMES).filter((a) => a !== scene.act) : [] });
  game.start();
  const id = scene?.rubric ?? 'intro', ids = id === 'change' ? ['intro', 'cooking', 'change', 'weather', 'finale'] : id === 'intro' ? ['intro', 'finale'] : ['intro', ...Array(8).fill(id), 'finale'];
  s.rundown = buildRundown(ids, 0, s.players.length);
  s.sets = place(s.rundown);
  s.leaving = null;
  s.pre = null;
  mates.forEach((p, i) => { const at = HOMES[i] ?? SPOTS.aside; game.move(p.id, { ...at, x: at.x + Math.max(0, i - 2) * 0.8 }); });
  if (scene?.id === 'pre') preshow.begin(s);
  if (scene?.probe) { s.probes = [scene.probe]; s.sets = setUp(opening(s)); preshow.begin(s); Object.assign(s.pre, { at: L.CROWD_SEATED, said: 4, clap: true, queue: [scene.probe] }); arrive(s.host, L.CROWD_SEATED); s.t = 0; } // der Vorlauf wird übersprungen, also steht er schon da
  const seg = s.rundown.find((g) => g.id === id);
  s.t = s.pre ? 0 : id === 'intro' ? 6100 : seg.from; // davor redet der Moderator nur
  if (scene?.id === 'standin') s.leaving = { why: 'mood', at: 0 };
  if (scene?.mishap) game.spawn(scene.mishap);
  if (id === 'outside') { game.tick(1); Object.assign(s.stage, { rep: scene.rep, op: scene.op, who: [scene.rep, scene.op] }); }
  if (scene?.id === 'adbreak') { game.tick(1); Object.assign(s.stage, { left: -6000 }); } // überzogen, der Knopf an der Wand geht sofort
  return scene?.at ? SPOTS[scene.at] : null;
}

const wait = (x, dt) => { if (x && x.left < x.total * HOLD) x.left = Math.min(x.total * HOLD, x.left + dt) + 0.01; };

// Vor jedem Takt: gibt zurück, was der Takt gleich abzieht. So läuft nichts ab, worauf jemand reagieren soll
export function hold(s, dt) {
  const seg = s.rundown.find((g) => s.t >= g.from && s.t < g.until), st = s.stage;
  s.rating = Math.max(s.rating, 30); // im Testraum wird nichts abgesetzt
  if (!seg || s.pre) return;
  const over = st && ['done', 'back'].includes(st.phase);
  if (over && seg.until - s.t > 4000) moveEnd(s, seg.n, s.t + 4000 - seg.until); // gleich kommt dieselbe Szene noch einmal
  if (!over) {
    moveEnd(s, seg.n, dt);
    if (s.change?.phase === 'on') s.change.left += dt;
    const cooks = st?.kind === 'cooking' && (st.alone || st.phase === 'wait'); // der fremde Koch arbeitet selbst
    const overdue = st?.left < 0; // eine überzogene Rubrik bleibt überzogen, der Testraum hält sie nicht an
    if (st && !overdue && WAITS.includes(st.phase) && (st.step ?? 'ask') === 'ask' && !cooks) wait(st, dt);
    if (st?.distract > s.t) st.distract += dt;
  }
  if (s.standin && ['call', 'play'].includes(s.standin.phase) && !(s.standin.gap > 0)) wait(s.standin, dt);
  for (const m of s.mishaps) {
    if (m.type === 'fan' && m.holders?.length) m.grip = Math.max(m.grip, GRIP); // im Griff reißt er sich im Testraum nicht los
    if (FLOWS.includes(m.type) || m.phase !== 'on') continue;
    wait(m, dt);
    if (m.eaten > 0.5) m.eaten = 0.5;
    for (const k in m.fuses) m.fuses[k] += dt; // allein braucht man zwei Wege
  }
}

// Kollegen, die man gerade nicht selbst spielt, helfen auf der Straße mit
let find = null, turned = 0;
let breakAt = null; // seit wann die laufende Werbepause steht
export function help(game, me) {
  const { s } = game, st = s.stage;
  if (s.ad) { // in der Pause zeigen die Kollegen nach drei Sekunden Daumen hoch, wer noch nicht bereit ist
    if (breakAt?.ad !== s.ad) breakAt = { ad: s.ad, t: s.t };
    if (s.t - breakAt.t >= AD_WAIT) s.players.filter((p) => p.id !== me && !s.ad.ready.includes(p.id)).forEach((p) => game.act(p.id, 'emote', THUMBS));
  }
  const probe = s.pre?.probe;
  if (probe) { // in der Probe stimmen sie nur mit, wenn man selbst den Daumen hebt, und bleiben, wo man sie hingestellt hat
    if (probe.votes.includes(me)) s.players.filter((p) => !probe.votes.includes(p.id)).forEach((p) => game.act(p.id, 'emote', THUMBS));
    return;
  }
  if (s.pre) { // nach dem Einlass stehen sie auf ihren Plätzen und sind bereit
    if (s.pre.at > 6000) s.players.filter((p) => p.id !== me).forEach((p, i) => { if (s.pre.ready.includes(p.id)) return; const at = HOMES[i] ?? SPOTS.aside; game.move(p.id, { ...at, x: at.x + Math.max(0, i - 2) * 0.8 }); game.act(p.id, 'emote', 1); });
    return;
  }
  if (st?.kind !== 'outside') { find = null; return; }
  const free = (id) => id !== me && s.players.some((p) => p.id === id), at = L.PASSERS[st.asked ?? st.order[Math.max(0, st.n - 1)]];
  if (st.phase === 'call') {
    if (free(st.rep)) { if (s.players.find((p) => p.id === st.rep).item !== 'mic') { game.move(st.rep, { x: L.CASE.x, z: L.CASE.z + 0.9, yaw: 0 }); game.act(st.rep, 'mic'); } game.move(st.rep, { x: L.FIELD_HOME.x - 2, z: 2.4, yaw: Math.PI }); }
    if (free(st.op) && s.players.find((p) => p.id === st.rep)?.item === 'mic') { if (s.field.by !== st.op) { game.move(st.op, { x: L.CAM_RACK.x, z: L.CAM_RACK.z - 0.9, yaw: Math.PI }); game.act(st.op, 'shoulder'); } game.move(st.op, { x: L.FIELD_HOME.x, z: L.FIELD_HOME.z + 0.3, yaw: Math.PI }); }
    return;
  }
  if (free(st.op)) game.move(st.op, { x: at.x - 0.4, z: 1.5, yaw: Math.PI, pitch: -0.05 });
  if (free(st.rep)) {
    game.move(st.rep, { x: at.x - 0.85, z: at.z - 0.3, yaw: -Math.PI / 2 });
    if (st.phase !== 'find') find = null; else if (find?.n !== st.n) find = { n: st.n, t: s.t };
    if (find && s.t - find.t > 5000) game.act(st.rep, `ask${st.order[st.n - 1]}`); // Zeit, damit die Regie ihn ansagen kann
    const wrong = st.phase === 'talk' && (st.mic === 'self') !== (st.turn === 'rep');
    if (!wrong) turned = s.t; else if (s.t - turned > 500) game.act(st.rep, 'turn');
  }
  // Die Regie schaltet nur, wenn man selbst draußen ist
  const cutter = s.players.find((p) => ![me, st.rep, st.op].includes(p.id));
  if (cutter && [st.rep, st.op].includes(me)) { const want = st.phase === 'home' || st.phase === 'done' ? 1 : FIELD; if (s.live !== want) game.act(cutter.id, `cut${want}`); }
}
// Für manches müssen alle gleichzeitig zupacken
export function together(game, what) { if (what === 'clap') for (const p of [...game.s.players]) game.act(p.id, 'clap'); }
