// Studiokameras: Richtung, Zoom und wer sie gerade bedient. Regeln und 3D-Welt benutzen dieselbe Rechnung.
import { CAM_RACK, CAMS, distance, FRONT, GUEST, HOST, PASSERS, STICK } from './layout.js';

export const FOV = { min: 11, max: 42 }, TURN = 1.35; // Bildwinkel in Grad, größter Schwenk zur Seite
export const STICK_SPEED = 0.36, REACH = 2.5;
const RATIO = 16 / 9, LENS = 0.7; // so weit sitzt die Linse vor dem Stativ
const TILT = CAMS.map((c) => Math.atan2(c.look[1] - c.h, Math.hypot(c.look[0] - c.x, HOST.z - c.z)));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export const yawTo = (i, { x, z }) => Math.atan2(CAMS[i].x - x, CAMS[i].z - z);
export const freshCams = () => CAMS.map((c, i) => ({ broken: false, dirty: false, yaw: yawTo(i, { x: c.look[0], z: HOST.z }), fov: c.fov }));
// Linse und Blickrichtung als Achsen des Bildes
export function lens(i, { yaw }) {
  const c = CAMS[i], t = TILT[i], sin = Math.sin(yaw), cos = Math.cos(yaw);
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

// ops: wer was bedient. hand: an der Kamera, sonst am Joystick in der Regie
export const opOf = (s, id) => s?.ops?.find((o) => o.id === id);
export const release = (s, id) => { s.ops = s.ops.filter((o) => o.id !== id); };
export function act(s, p, name, i, value) {
  const op = opOf(s, p.id);
  if (name === 'drop') { release(s, p.id); return true; }
  if (name === 'steer') {
    if (op && Array.isArray(value) && value.length === 2 && value.every(Number.isFinite)) [op.turn, op.zoom] = value.map((x) => clamp(x, -1, 1));
    return true;
  }
  if (name === 'pick') { if (op && !op.hand && CAMS[i]) Object.assign(op, { cam: i, turn: 0, zoom: 0 }); return true; }
  if (name === 'grip') {
    const c = s.cams[i];
    if (op || !c || c.broken || c.dirty || distance(p, CAMS[i]) > REACH || s.ops.some((o) => o.hand && o.cam === i) || p.item) return true;
    s.ops = [...s.ops, { id: p.id, cam: i, hand: true, turn: 0, zoom: 0 }];
    return true;
  }
  if (name === 'stick') {
    if (!op && !p.item && distance(p, STICK) <= REACH && !s.ops.some((o) => !o.hand)) s.ops = [...s.ops, { id: p.id, cam: CAMS[s.live] ? s.live : 1, hand: false, turn: 0, zoom: 0 }];
    return true;
  }
  return false;
}
export function tick(s, dt) {
  s.ops = s.ops.filter((o) => { const p = s.players.find((q) => q.id === o.id), c = s.cams[o.cam]; return p && distance(p, o.hand ? CAMS[o.cam] : STICK) <= REACH && !(o.hand && (c.broken || c.dirty)); });
  for (const o of s.ops) {
    const c = s.cams[o.cam];
    if (c.broken || c.dirty || (!o.hand && s.ops.some((q) => q.hand && q.cam === o.cam))) continue; // wer an der Kamera steht, gewinnt
    const speed = (o.hand ? 0.9 : STICK_SPEED) * dt / 1000;
    c.yaw = clamp(c.yaw - o.turn * clamp(c.fov / 30, 0.5, 1.2) * speed, -TURN, TURN);
    c.fov = clamp(c.fov * Math.exp(-o.zoom * 0.9 * speed), FOV.min, FOV.max);
  }
}

// ---------- Texte für die Anzeige ----------
const WHERE = { desk: 'am Tisch', stand: 'am Verkaufsstand', weather: 'an der Wetterwand', kitchen: 'am Herd' };
export function card(v, id, here) {
  const op = opOf(v, id);
  if (op) return { key: 'op' + op.hand, text: op.hand ? 'A und D schwenken, W und S zoomen, E lässt los.' : `Joystick auf Kamera ${op.cam + 1}. Mit 1 bis 3 wechselst du, A und D schwenken, W und S zoomen, E lässt los.` };
  if ((v.standin && v.speaker === 'host') || v.speaker === 'field' || here === 'booth' || v.host.moving || [v.stage?.who].flat().includes(id) || v.standin?.who === id || shooting(v).length) return null; // wer vor der Kamera steht, hat anderes zu tun
  const who = v.speaker === 'sub' ? 'den Ersatz am Tisch' : v.speaker === 'guest' ? 'den Studiogast' : v.speaker === 'star' ? `den ${{ cooking: 'Koch', shopping: 'Verkäufer', weather: 'Wetterfrosch' }[v.stage.kind]}` : `den Moderator ${WHERE[v.host.at]}`;
  return { key: 'aim', text: here === 'studio' ? `Keine Kamera zeigt ${who} groß genug. Pack eine an und schwenk sie hin!` : `Keine Kamera zeigt ${who} groß genug. Sag es dem Studio oder nimm den Joystick rechts am Pult!` };
}
