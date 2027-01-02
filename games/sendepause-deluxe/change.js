// Umbau zwischen den beiden wechselnden Rubriken: alte Kulisse ins Lager, neue auf die Bühne. Reine Regeln, läuft nur beim Host.
import { DEPOT, distance, hitsSolid, SET_SPOT } from './layout.js';
import { RUBRICS, SPAN } from './rundown.js';
import { onBreak } from './adbreak.js';
import { offAir } from './clip.js';
import { inShot } from './spot.js';
import { curtainBox } from './curtain.js';

export const SPEED = [0, 1.9, 3.6]; // so schnell rollt eine Kulisse mit einem und mit zwei Leuten, in m/s
const SNAP = 0.7, TETHER = 1.6, REACH = 2.6;
export const NAMES = { kitchen: 'die Küche', stand: 'der Verkaufsstand', weather: 'die Wetterwand', desk: 'das Quizpult' };
const WHOM = { kitchen: 'die Küche', stand: 'den Verkaufsstand', weather: 'die Wetterwand', desk: 'das Quizpult' };

const slots = (rundown) => rundown.filter((g) => RUBRICS[g.id].slot);
// Zu Beginn steht die Kulisse der ersten wechselnden Rubrik auf der Bühne, alles andere im Lager
export const place = (rundown) => setUp(RUBRICS[slots(rundown)[0]?.id]?.set);
export function setUp(first) {
  return Object.keys(DEPOT).map((id) => ({ id, ...(id === first ? SET_SPOT : DEPOT[id]), at: id === first ? 'stage' : 'depot', holders: [] }));
}
export const onStage = (s) => s.sets.find((k) => k.at === 'stage')?.id ?? null;
export const firstSet = (rundown) => RUBRICS[slots(rundown).find((g) => RUBRICS[g.id].set)?.id]?.set ?? null;
export const heldBy = (s, id) => s.sets?.find((k) => k.holders.some((h) => h.id === id));

const goalOf = (c, id) => (id === c.next ? SET_SPOT : DEPOT[id]);
const ready = ({ sets, change: c }) => sets.every((k) => k.at === (k.id === c.next ? 'stage' : 'depot'));

function start({ s, tune }, a, b, seg) {
  // Die Länge im Ablauf ist nur eine Schätzung (SPAN). Die Zeit für die Crew richtet sich nach der Stufe wie bei jeder Aufgabe
  const total = Math.round((seg.until - a.until) / SPAN[s.difficulty] * tune.task);
  s.change = { n: seg.n, phase: 'on', old: RUBRICS[a.id].set ?? null, next: RUBRICS[b.id].set ?? null, total, left: total, quick: total * 2 / 3, seen: false };
}
function roll(s, k, dt) {
  const at = (h) => { const p = s.players.find((q) => q.id === h.id); return p && { x: p.x + h.dx, z: p.z + h.dz }; };
  k.holders = k.holders.filter(at);
  if (!k.holders.length) return;
  const spots = k.holders.map(at), want = { x: spots.reduce((n, p) => n + p.x, 0) / spots.length, z: spots.reduce((n, p) => n + p.z, 0) / spots.length };
  const d = distance(k, want), move = Math.min(d, SPEED[Math.min(2, spots.length)] * 1.2 * dt / 1000);
  const shut = curtainBox(s);
  if (d > 0.01) { // erst quer, dann längs, damit sie an Wänden entlanggleitet
    const x = k.x + (want.x - k.x) / d * move, z = k.z + (want.z - k.z) / d * move;
    if (!hitsSolid({ x, z: k.z }, shut)) k.x = x;
    if (!hitsSolid({ x: k.x, z }, shut)) k.z = z;
  }
  k.holders = k.holders.filter((h) => distance(at(h), k) < TETHER); // wer weiterläuft, während sie hängt, verliert den Griff
  const goal = goalOf(s.change, k.id), free = k.id !== s.change.next || !s.sets.some((q) => q !== k && q.at === 'stage');
  if (free && distance(k, goal) < SNAP) Object.assign(k, goal, { at: k.id === s.change.next ? 'stage' : 'depot', holders: [] });
}

export function tick(ctx, dt, frozen) {
  const { s } = ctx;
  if (s.change?.phase !== 'on') { // der nächste Umbau beginnt, sobald die Rubrik davor vorbei ist
    const seg = s.rundown.find((g) => g.id === 'change' && g.n > (s.change?.n ?? -1)); if (!seg) return;
    const around = slots(s.rundown), before = around.findLast((g) => g.n < seg.n), after = around.find((g) => g.n > seg.n);
    if (!before || !after || s.t < before.until) return;
    start(ctx, before, after, seg);
  }
  const c = s.change;
  if (frozen) return; // solange der Chef schaut, läuft die Zeit für den Umbau nicht
  c.left -= dt;
  for (const k of s.sets) roll(s, k, dt);
  const seen = !c.seen && !offAir(s.stage) && !onBreak(s) && s.players.find((p) => heldBy(s, p.id) && !p.low && inShot(s, p));
  if (seen) { c.seen = true; ctx.score(-3); ctx.say('schiebt eine Kulisse durchs Bild. Zu Hause fragen sie sich, ob das Kunst ist.', false, 'silly', seen.name); }
  if (!ready(s)) return; // Zu langsam heißt jetzt: die Crew wartet, die Zeit läuft über (overtime.js)
  const fast = c.total - c.left <= c.quick;
  if (fast) ctx.score(5);
  ctx.say(fast ? 'Umgebaut in Rekordzeit. Nur eine Schraube ist übrig.' : 'Umgebaut. Der Moderator hatte noch einen Witz, zum Glück.', true, 'change');
  c.phase = 'done';
}
// Rettung: Der Umbau ist zu langsam. Die Praktikanten stellen alle Kulissen hin und ziehen den Vorhang zu (8)
export function rescue(ctx) {
  const { s } = ctx, c = s.change;
  ctx.score(-8 * ctx.tune.bad);
  ctx.fail('Ein Teil der Sendung bestand aus Leuten, die Möbel suchen.');
  ctx.say('Der Umbau dauert zu lange. Die Praktikanten vom Nachmittag haben geholfen.', false, 'change');
  for (const k of s.sets) Object.assign(k, goalOf(c, k.id), { at: k.id === c.next ? 'stage' : 'depot', holders: [] });
  s.curtain.open = false;
  c.phase = 'done';
  return { who: 'interns', x: SET_SPOT.x, z: SET_SPOT.z, text: 'Fertig, Chef!' };
}
// grab packt an, letgo lässt los
export function act({ s }, p, name, value) {
  if (name === 'letgo') { const k = heldBy(s, p.id); if (k) k.holders = k.holders.filter((h) => h.id !== p.id); return true; }
  if (name !== 'grab') return false;
  const k = s.sets.find((q) => q.id === value), c = s.change;
  if (c?.phase !== 'on' || !k || heldBy(s, p.id) || distance(p, k) > REACH || k.holders.length >= 2) return true;
  if (k.at === (k.id === c.next ? 'stage' : 'depot')) return true; // steht schon richtig
  if (s.mishaps.some((m) => m.type === 'boss' && m.phase === 'on')) return true;
  if (k.id === 'kitchen' && s.mishaps.some((m) => m.type === 'fire')) return true; // erst löschen
  if (s.mishaps.some((m) => m.holder === p.id)) return true; // eine Hand hält die Ziege
  p.item = null;
  Object.assign(k, { at: 'way', holders: [...k.holders, { id: p.id, dx: k.x - p.x, dz: k.z - p.z }] });
  return true;
}

export function card(v, id, here) {
  const c = v.change;
  if (c?.phase !== 'on') return null;
  const mine = heldBy(v, id), left = Math.max(0, c.left / c.total), wrong = (k) => k && v.sets.some((q) => q.id === k && q.at !== (k === c.next ? 'stage' : 'depot'));
  const out = wrong(c.old), into = wrong(c.next), make = (text) => ({ key: 'change', bar: left, text });
  if (mine && !v.curtain.open) return make('Der Vorhang ist zu! Lass los und zieh am Seil neben dem Tor.');
  if (mine) return make(mine.id === c.next ? `Schieb ${WHOM[mine.id]} auf die Markierung rechts neben dem Tisch!` : `Schieb ${WHOM[mine.id]} durchs Tor auf den Platz im Lager!`);
  if (here === 'control') return offAir(v.stage) ? null : make('Umbau! Bleib auf einer Kamera, die ihn nicht zeigt. Kamera 1 zeigt alles.');
  const jobs = [out && `${NAMES[c.old]} muss ins Lager`, into && `${NAMES[c.next]} muss auf die Bühne`].filter(Boolean).join(', ');
  return make(`Umbau! ${jobs[0].toUpperCase()}${jobs.slice(1)}. ${here === 'booth' ? 'Hilf im Studio, zu zweit geht es schneller!' : v.curtain.open ? 'Das Tor ist rechts, pack mit E an.' : 'Das Tor ist rechts, zieh erst am Seil daneben den Vorhang auf!'}`);
}
// Offen, solange der Umbau läuft: Die Crew wartet darauf
export const task = ({ change: c }) => (c?.phase === 'on' ? { left: c.left, total: c.total, name: 'der Umbau', helper: 'die Praktikanten' } : null);
