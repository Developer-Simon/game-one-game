// Studiokameras: Richtung, Zoom und wer sie gerade bedient. Regeln und 3D-Welt benutzen dieselbe Rechnung.
import { CAM_RACK, CAMS, distance, FRONT, GUEST, HOST, PASSERS, STICK } from './layout.js';

export const FOV = { min: 11, max: 42 }, TURN = 1.35; // Bildwinkel in Grad, größter Schwenk zur Seite
export const HAND_SPEED = 0.9, STICK_SPEED = 0.36, REACH = 2.5; // rad/s bei mittlerem Zoom
export const NOD = 20 * Math.PI / 180, LEASH = 0.35; // so weit neigt sie sich, und so weit läuft die Maus der Kamera höchstens voraus
const SOFT = { hand: 0, stick: 0.4 }, HOME_SOFT = { hand: 0.25, stick: 0.5 }; // s: so weich kommt sie an
const RATIO = 16 / 9, LENS = 0.7; // so weit sitzt die Linse vor dem Stativ
const TILT = CAMS.map((c) => Math.atan2(c.look[1] - c.h, Math.hypot(c.look[0] - c.x, HOST.z - c.z)));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export const yawTo = (i, { x, z }) => Math.atan2(CAMS[i].x - x, CAMS[i].z - z);
export const homeOf = (i) => ({ yaw: yawTo(i, { x: CAMS[i].look[0], z: HOST.z }), tilt: TILT[i], fov: CAMS[i].fov });
export const freshCams = () => CAMS.map((c, i) => ({ broken: false, dirty: false, ...homeOf(i) }));
// Linse und Blickrichtung als Achsen des Bildes
export function lens(i, { yaw, tilt = TILT[i] }) {
  const c = CAMS[i], t = tilt, sin = Math.sin(yaw), cos = Math.cos(yaw);
  const look = [-sin * Math.cos(t), Math.sin(t), -cos * Math.cos(t)];
  return { eye: look.map((n, k) => n * LENS + [c.x, c.h, c.z][k]), look, right: [cos, 0, -sin], up: [sin * Math.sin(t), Math.cos(t), cos * Math.sin(t)], tilt: t };
}
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
// Wo ein Punkt im Bild liegt: -1 bis 1 in beiden Richtungen. null: hinter der Linse
const place = (i, cam, x, h, z) => project(lens(i, cam), cam.fov, x, h, z);
function project(l, fov, x, h, z) {
  const d = [x, h, z].map((n, k) => n - l.eye[k]), far = dot(d, l.look), tall = Math.tan(fov * Math.PI / 360);
  return far > 0.3 ? { x: dot(d, l.right) / far / tall / RATIO, y: dot(d, l.up) / far / tall, size: 1.7 / (2 * far * tall) } : null;
}
// Sieht die Kamera jemanden, der aufrecht bei x/z steht?
export const sees = (i, cam, x, z) => [0.5, 0.9, 1.3, 1.6].some((h) => { const p = place(i, cam, x, h, z); return p && Math.abs(p.x) < 1 && Math.abs(p.y) < 1; });
// Ein gutes Bild: der Kopf ist drauf, ziemlich mittig, und die Person groß genug
export function shows(i, cam, { x, z, head = 1.55 }) {
  if (cam.broken || cam.dirty) return false;
  const p = place(i, cam, x, head, z);
  return !!p && Math.abs(p.x) < 0.6 && Math.abs(p.y) < 0.95 && p.size > 0.42;
}
// Wen das Bild gerade zeigen soll
export const onScreen = (s, who = s.speaker) => (who === 'sub' ? HOST : who === 'guest' ? { x: GUEST.x, z: GUEST.z + 0.17, head: 1.25 } : who === 'star' ? s.stage.spot : { x: s.host.x, z: s.host.z });
export const shooting = (s, who = s.speaker) => { if (who === 'field') return framed(s) ? [FIELD] : []; const at = onScreen(s, who); return s.cams.map((c, i) => i).filter((i) => shows(i, s.cams[i], at)); };
// ---------- Kamera 4: auf dem Wagen im Studio, auf der Schulter oder draußen auf dem Stativ ----------
export const FIELD = 3, FIELD_FOV = { min: 16, max: 52 };
export const freshField = () => ({ ...CAM_RACK, by: null });
export function fieldLens({ x, z, h, yaw, pitch }) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw), a = Math.cos(pitch), b = Math.sin(pitch);
  return { eye: [x, h, z], look: [-sin * a, b, -cos * a], right: [cos, 0, -sin], up: [sin * b, a, cos * b], tilt: pitch };
}
const spotIn = (s, { x, z }, h = 1.55) => project(fieldLens(s.field), s.field.fov, x, h, z);
export const inFrame = (s, at) => { const p = spotIn(s, at); return !!p && Math.abs(p.x) < 1 && Math.abs(p.y) < 1; };
// Gut ist das Bild, wenn Reporter und Gegenüber drauf und groß genug sind. Vor dem Gespräch reicht der Reporter
export function framed(s) {
  const st = s.stage, rep = st.rep === 'lady' ? st.lady : s.players.find((p) => p.id === st.rep);
  const good = (at) => { const p = at && spotIn(s, at); return !!p && Math.abs(p.x) < 0.9 && Math.abs(p.y) < 0.95 && p.size > 0.4; };
  return good(rep) && (st.asked === null || good(PASSERS[st.asked]));
}
const ease = (from, to, dt, time) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * (1 - Math.exp(-dt / time));
// Auf der Schulter folgt sie dem Blick etwas verzögert, auf dem Stativ schwenkt sie langsam mit
export function track(s, passer, rep, dt) {
  const f = s.field, p = f.by && s.players.find((q) => q.id === f.by);
  if (p) {
    Object.assign(f, { x: p.x - Math.sin(p.yaw) * 0.3, z: p.z - Math.cos(p.yaw) * 0.3, h: p.low ? 1.05 : 1.55 });
    f.yaw = ease(f.yaw, p.yaw, dt, 220);
    f.pitch = ease(f.pitch, clamp(p.pitch ?? 0, -0.8, 0.8), dt, 220);
    return;
  }
  if (!rep || !(rep.x > FRONT) || !(f.x > FRONT)) return; // auf dem Wagen im Studio bleibt sie stehen
  const at = passer ? { x: (rep.x + passer.x) / 2, z: (rep.z + passer.z) / 2 } : rep, far = Math.max(1, distance(f, at));
  f.yaw = ease(f.yaw, Math.atan2(f.x - at.x, f.z - at.z), dt, 450);
  f.fov += (clamp(2 * Math.atan(1.35 / far) * 180 / Math.PI, FIELD_FOV.min, FIELD_FOV.max) - f.fov) * (1 - Math.exp(-dt / 900));
}
export const zoomField = (s, n) => { s.field.fov = clamp(s.field.fov * Math.exp(-clamp(n, -3, 3) * 0.09), FIELD_FOV.min, FIELD_FOV.max); };

// Eine passende Einstellung, für Tests und die Simulation
export const poseFor = (i, at) => ({ yaw: yawTo(i, at), fov: clamp(2 * Math.atan(1.7 / (2 * 0.6 * (distance(CAMS[i], at) - LENS))) * 180 / Math.PI, FOV.min, FOV.max) });
// Hier steht, wer die Kamera von Hand führt
export const behind = (i, yaw) => ({ x: CAMS[i].x + Math.sin(yaw) * 0.95, z: CAMS[i].z + Math.cos(yaw) * 0.95 });

// ---------- Führen ----------
// Was jemand gerade tut: Tasten (turn, zoom), R (home) und wohin die Maus zielt (goal). pull zeigt, wie schnell sie sich wirklich bewegt
export const still = () => ({ turn: 0, zoom: 0, home: false, goal: null, pull: { turn: 0, tilt: 0, zoom: 0 } });
const within = (i, { yaw, tilt, fov }) => ({ yaw: clamp(yaw, -TURN, TURN), tilt: clamp(tilt, TILT[i] - NOD, TILT[i] + NOD), fov: clamp(fov, FOV.min, FOV.max) });
const pace = (c) => clamp(c.fov / 30, 0.5, 1.2); // herangezoomt schwenkt sie langsamer
// Maus: dx und dy in rad wie beim Umsehen, wheel in Rasten nach vorn. Das Ziel läuft der Kamera nicht davon
export function pointAt(c, op, dx, dy, wheel = 0) {
  const g = op.goal ?? c, near = (x, at) => clamp(x, at - LEASH * pace(c), at + LEASH * pace(c));
  op.goal = within(op.cam, { yaw: near(g.yaw - dx * pace(c), c.yaw), tilt: near(g.tilt - dy * pace(c), c.tilt), fov: g.fov * Math.exp(-clamp(wheel, -3, 3) * 0.09) });
}
// Ein Schritt mit begrenztem Tempo. soft: so viele Sekunden vor dem Ziel wird sie langsamer
const approach = (from, to, most, sec, soft) => { const d = to - from, k = soft ? d * (1 - Math.exp(-sec / soft)) : d; return Math.abs(d) < 1e-4 ? to : from + clamp(k, -most, most); };
// Bewegt die Kamera. Läuft beim Host und, damit es flüssig wirkt, genauso beim Spieler, der sie führt
export function drive(c, op, dt) {
  const sec = dt / 1000, how = op.hand ? 'hand' : 'stick', speed = (op.hand ? HAND_SPEED : STICK_SPEED) * sec, before = { yaw: c.yaw, tilt: c.tilt, fov: c.fov }, most = speed * pace(c);
  const to = op.home ? homeOf(op.cam) : op.goal, soft = (op.home ? HOME_SOFT : SOFT)[how];
  if (op.home) op.goal = null;
  if (to) {
    c.yaw = approach(c.yaw, to.yaw, most, sec, soft);
    c.tilt = approach(c.tilt, to.tilt, most, sec, soft);
    c.fov = Math.exp(approach(Math.log(c.fov), Math.log(to.fov), 0.9 * speed, sec, soft));
  }
  if (!op.home && op.turn) { c.yaw = clamp(before.yaw - op.turn * most, -TURN, TURN); if (op.goal) op.goal.yaw = c.yaw; }
  if (!op.home && op.zoom) { c.fov = clamp(before.fov * Math.exp(-op.zoom * 0.9 * speed), FOV.min, FOV.max); if (op.goal) op.goal.fov = c.fov; }
  const part = (x) => Math.round(clamp(x, -1, 1) * 10) / 10;
  op.pull = { turn: part((before.yaw - c.yaw) / most), tilt: part((c.tilt - before.tilt) / most), zoom: part(Math.log(before.fov / c.fov) / (0.9 * speed)) };
}

// ops: wer was bedient. hand: an der Kamera, sonst am Joystick in der Regie
export const opOf = (s, id) => s?.ops?.find((o) => o.id === id);
export const release = (s, id) => { s.ops = s.ops.filter((o) => o.id !== id); };
export function act(s, p, name, i, value) {
  const op = opOf(s, p.id);
  if (name === 'drop') { release(s, p.id); return true; }
  if (name === 'steer') {
    if (op && Array.isArray(value) && value.length === 3 && value.every(Number.isFinite)) { [op.turn, op.zoom] = value.map((x) => clamp(x, -1, 1)); op.home = value[2] > 0; }
    return true;
  }
  if (name === 'aim') {
    if (op && Array.isArray(value) && value.length === 3 && value.every(Number.isFinite)) op.goal = within(op.cam, { yaw: value[0], tilt: value[1], fov: value[2] });
    return true;
  }
  if (name === 'pick') { if (op && !op.hand && CAMS[i]) Object.assign(op, { ...still(), cam: i }); return true; }
  if (name === 'grip') {
    const c = s.cams[i];
    if (op || !c || c.broken || c.dirty || distance(p, CAMS[i]) > REACH || s.ops.some((o) => o.hand && o.cam === i) || p.item) return true;
    s.ops = [...s.ops, { id: p.id, cam: i, hand: true, ...still() }];
    return true;
  }
  if (name === 'stick') {
    if (!op && !p.item && distance(p, STICK) <= REACH && !s.ops.some((o) => !o.hand)) s.ops = [...s.ops, { id: p.id, cam: CAMS[s.live] ? s.live : 1, hand: false, ...still() }];
    return true;
  }
  return false;
}
export function tick(s, dt) {
  s.ops = s.ops.filter((o) => { const p = s.players.find((q) => q.id === o.id), c = s.cams[o.cam]; return p && distance(p, o.hand ? CAMS[o.cam] : STICK) <= REACH && !(o.hand && (c.broken || c.dirty)); });
  for (const o of s.ops) {
    const c = s.cams[o.cam];
    if (c.broken || c.dirty || (!o.hand && s.ops.some((q) => q.hand && q.cam === o.cam))) { o.pull = still().pull; continue; } // wer an der Kamera steht, gewinnt
    drive(c, o, dt);
  }
}

// ---------- Texte für die Anzeige ----------
const WHERE = { desk: 'am Tisch', stand: 'am Verkaufsstand', weather: 'an der Wetterwand', kitchen: 'am Herd' };
export function card(v, id, here) {
  const op = opOf(v, id);
  if (op) return { key: 'op' + op.hand, text: op.hand ? 'Maus schwenkt und neigt, Mausrad zoomt. R halten fährt zurück auf Anfang, E lässt los.' : `Joystick auf Kamera ${op.cam + 1}, träger als von Hand. Maus schwenkt und neigt, Mausrad zoomt. 1 bis 3 wechselt, R halten fährt zurück, E lässt los.` };
  if ((v.standin && v.speaker === 'host') || v.speaker === 'field' || here === 'booth' || v.host.moving || [v.stage?.who].flat().includes(id) || v.standin?.who === id || shooting(v).length) return null; // wer vor der Kamera steht, hat anderes zu tun
  const who = v.speaker === 'sub' ? 'den Ersatz am Tisch' : v.speaker === 'guest' ? 'den Studiogast' : v.speaker === 'star' ? `den ${{ cooking: 'Koch', shopping: 'Verkäufer', weather: 'Wetterfrosch' }[v.stage.kind]}` : `den Moderator ${WHERE[v.host.at]}`;
  return { key: 'aim', text: here === 'studio' ? `Keine Kamera zeigt ${who} groß genug. Pack eine an und schwenk sie hin!` : `Keine Kamera zeigt ${who} groß genug. Sag es dem Studio oder nimm den Joystick rechts am Pult!` };
}
