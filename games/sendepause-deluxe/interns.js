// Die Praktikanten: Im Vorlauf bauen sie zwischen den Proben um. Sie kommen erst zur Studiotür herein, wenn es etwas zu tun gibt,
// warten danach im Lager und gehen nach der letzten Probe wieder. Reine Regeln, läuft nur beim Host.
import { CURTAIN, DEPOT, distance, GATE, SET_SPOT, setBox } from './layout.js';

export const WALK = 2.6, ROLL = 2.4, HASTE = 1.6, CATCH_UP = 1.35; // CATCH_UP: so viel schneller läuft der zweite, er hat den weiteren Weg
// // m/s, und wie viel schneller sie in Eile sind
export const GRIP = 1.35; // so weit neben der Kulisse stehen sie, einer links, einer rechts
const AISLE = 0.7; // so weit vor der Kulisse geht der zweite an ihr vorbei
const PATIENCE = 3000; // so lange lassen sie jemandem aus der Crew die Kulisse, bevor sie selbst anpacken
const HOME = { x: 14.2, z: -1.5 }, OUT = { x: 14.2, z: 0.75 }, DOOR = { x: 12.2, z: 0.75 }, ROPE = { x: 13.7, z: CURTAIN.z }, ROPE_OUT = { x: 12.5, z: CURTAIN.z }, LANE = -3.2;
const INSIDE = { x: 13.9, z: -4 }, OUTSIDE = { x: 11.5, z: -4 }, CORNER = { x: 9.6, z: LANE }, TURN = 14.9;
export const freshInterns = () => ({ ...OUT, here: false, mate: { ...OUT, way: [], at: null }, push: null, grip: null, work: false, waited: 0, seen: null, to: null, way: [] });
export const gone = (s) => !s.interns.here;

const stored = (p) => p.x > GATE.x;
const hall = (p) => stored(p) && p.z > -0.4; // der Flur vor der Studiotür
const handle = (k) => ({ x: k.x - GRIP, z: k.z });
const around = (p) => (p.x < CORNER.x ? [CORNER, { x: p.x, z: LANE }] : []); // vorn an der Kulisse vorbei
function route(from, to) {
  if (hall(from)) return hall(to) ? [to] : [DOOR, ...route(DOOR, to)];
  if (hall(to)) return [...route(from, DOOR), to];
  if (stored(from) === stored(to)) return [to];
  return stored(from) ? [INSIDE, OUTSIDE, ...around(to), to] : [...around(from).reverse(), OUTSIDE, INSIDE, to];
}
function track(k, goal) {
  const home = stored(goal);
  if (stored(k) === home) return home ? [{ x: TURN, z: k.z }, { x: TURN, z: goal.z }, goal] : [goal];
  return home ? [OUTSIDE, { x: TURN, z: OUTSIDE.z }, { x: TURN, z: goal.z }, goal] : [{ x: TURN, z: k.z }, { x: TURN, z: OUTSIDE.z }, OUTSIDE, goal];
}
// Geht den Weg ein Stück weiter. true: angekommen
function along(p, way, step) {
  while (way.length) {
    const d = distance(p, way[0]);
    if (d > step) { p.x += (way[0].x - p.x) / d * step; p.z += (way[0].z - p.z) / d * step; return false; }
    Object.assign(p, { x: way[0].x, z: way[0].z }); step -= d; way.shift();
  }
  return true;
}
const inside = (p) => stored(p) && !hall(p); // im Requisitenraum, also hinter dem Vorhang
const rope = (p) => (inside(p) ? ROPE : ROPE_OUT); // das Seil auf ihrer Seite
// Durch den zugezogenen Vorhang geht es nicht: erst ans Seil auf ihrer Seite und aufziehen
function walk(s, to, step) {
  const i = s.interns;
  if (!s.curtain.open && inside(i) !== inside(to)) {
    if (go(i, rope(i), step)) { s.curtain.open = true; i.work = true; }
    return false;
  }
  return go(i, to, step);
}
function go(i, to, step) {
  if (!i.to || distance(i.to, to) > 0.01) Object.assign(i, { to, way: route(i, to) });
  return along(i, i.way, step);
}
const inGate = (k) => { const [x1, z1, x2, z2] = setBox(k); return x1 < GATE.x + 0.1 && x2 > GATE.x - 0.1 && z1 < GATE.to && z2 > GATE.from; };

const farSide = (k) => ({ x: k.x + GRIP, z: k.z });
// Der zweite: An der Kulisse nimmt er die rechte Seite und geht dazu vorne herum, sonst läuft er dem ersten hinterher
function follow(s, pace) {
  const i = s.interns, m = i.mate, k = s.sets.find((q) => q.id === i.grip), step = WALK * CATCH_UP * pace;
  if (k && i.push) return Object.assign(m, { ...farSide(k), way: [], at: { id: k.id, x: k.x, z: k.z } });
  if (k) {
    const end = farSide(k);
    if (m.at?.id !== k.id || distance(m.at, k) > 0.3) Object.assign(m, { at: { id: k.id, x: k.x, z: k.z }, way: [...route(m, { x: k.x - GRIP, z: k.z + AISLE }), { x: end.x, z: k.z + AISLE }, end] });
    return along(m, m.way, step);
  }
  if (m.at) { // zurück auf demselben Weg, vorne herum
    const back = m.x > m.at.x ? [{ x: m.x, z: m.at.z + AISLE }, { x: m.at.x - GRIP, z: m.at.z + AISLE }, { x: m.at.x - GRIP, z: m.at.z }] : [];
    Object.assign(m, { at: null, way: back });
  }
  const last = m.way.at(-1) ?? m;
  if (distance(last, i) > 0.01) m.way.push({ x: i.x, z: i.z }); // Schritt für Schritt in seinen Spuren, so passen Tor und Tür
  return along(m, m.way, step);
}
const together = (i) => !i.mate.way.length;

// want: Kulisse, die auf die Bühne gehört, oder null. last: danach kommt keine Probe mehr. Liefert true, sobald alle Kulissen stehen
export function tick(s, dt, want, hurry = false, last = false) {
  const placed = lead(s, dt, want, hurry, last);
  follow(s, (hurry ? HASTE : 1) * dt / 1000);
  return placed;
}
function lead(s, dt, want, hurry, last) {
  const i = s.interns, pace = (hurry ? HASTE : 1) * dt / 1000, goal = (k) => (k.id === want ? SET_SPOT : DEPOT[k.id]);
  const wrong = s.sets.filter((k) => k.at !== (k.id === want ? 'stage' : 'depot')).sort((a, b) => (a.id === want) - (b.id === want)); // erst die alte hinaus
  if (!wrong.length) {
    Object.assign(i, { push: null, grip: null });
    // Bleiben sie, ziehen sie den Vorhang von innen zu, gehen sie, erst draußen
    if (i.work) { if (walk(s, last ? ROPE_OUT : ROPE, WALK * pace) && together(i) && !s.sets.some(inGate)) { s.curtain.open = false; i.work = false; } }
    else if (i.here && walk(s, last ? OUT : HOME, WALK * pace) && together(i) && last) Object.assign(i, { here: false, to: null });
    return true;
  }
  i.work = i.here = true;
  if (!i.push && i.grip && i.grip !== wrong[0].id) i.grip = null;
  if (!i.push && !s.curtain.open) { if (go(i, rope(i), WALK * pace)) s.curtain.open = true; return false; }
  const k = s.sets.find((q) => q.id === i.push) ?? wrong[0];
  if (!i.push) { // hält sie jemand aus der Crew, warten sie daneben, bis sich lange nichts bewegt
    const busy = k.holders.length > 0, moved = !i.seen || distance(k, i.seen) > 0.001;
    i.waited = busy && !moved ? i.waited + dt : 0;
    i.seen = { x: k.x, z: k.z };
    i.grip = s.curtain.open || inside(i) === inside(handle(k)) ? k.id : null; // einer links, der andere rechts
    if (!walk(s, handle(k), WALK * pace) || !i.grip || i.mate.at?.id !== k.id || !together(i) || (busy && i.waited < PATIENCE)) return false;
    Object.assign(k, { at: 'way', holders: [] });
    Object.assign(i, { push: k.id, waited: 0, seen: null, to: null, way: track(k, goal(k)) });
    return false;
  }
  if (k.holders.length || k.at !== 'way') { Object.assign(i, { push: null, grip: null, waited: 0, seen: null, to: null, way: [] }); return false; } // jemand aus der Crew packt mit an: Sie lassen ihm die Kulisse
  if (!s.curtain.open && stored(k) !== stored(goal(k))) s.curtain.open = true; // jemand hat ihn zugezogen, sie schieben ihn wieder auf
  const there = along(k, i.way, ROLL * pace);
  Object.assign(i, handle(k));
  if (there) { k.at = k.id === want ? 'stage' : 'depot'; Object.assign(i, { push: null, grip: null, to: null, way: [] }); }
  return false;
}
