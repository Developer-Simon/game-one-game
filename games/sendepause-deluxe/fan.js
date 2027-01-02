// Superfan: rennt zum Moderator, wo immer der steht, und klammert sich an ihn. Wer ihn packt (E), führt ihn zur braunen Tür. Reine Regeln, läuft nur beim Host.
import { distance, EXIT, FAN_WAY } from './layout.js';
import { HANGS, hurt } from './standin.js';

export const SPEED = 3.4, STARTLED = 1100, DRAIN = 0.6; // m/s, ms, Quote je Sekunde
// Wer ihn allein hält, bekommt immer wieder einen Ring, der schrumpft. Zu zweit hält er auch so. every: Abstand in ms, alone: grüner Bereich in ms
export const RINGS = {
  easy: { every: [2500, 4000], alone: 600 },
  normal: { every: [2000, 3500], alone: 450 },
  hard: { every: [1500, 3000], alone: 350 },
};
export const SHOW = 1200, LAG = 400, SCREAM = 4000; // so lange schrumpft er, so spät darf ein Treffer übers Netz noch ankommen, Abstand der Schreie
export const WILD = 1500; // ms nach dem Losreißen, in denen ihn niemand packen kann. Sonst hülfe Hämmern doch
export const REACH = 2.8; // so nah muss man zum Packen sein
const CALM = { grab: 600, hit: 400 }; // so lange zählt kein Druck, damit Packen und Doppelklick nicht gleich losreißen
export const LEAD = 0.6; // Tempo des Führenden, solange er den Superfan im Griff hat (Faktor auf das normale Gehtempo)
const STOP = 0.9, DOOR = 1.5; // Abstand zu den Händen beim Führen, ab wann er an der Tür ist

// Neben welchem Wegpunkt der Moderator steht und wo der Fan ihn belästigt
export function near({ x, z }) {
  if (z < -5) return { node: 2, x: x + (x < 6.85 ? 0.7 : -0.7), z: -5.4 }; // hinter dem Tisch oder der Kulisse
  return { node: x < 8 ? 1 : 0, x, z: z + 0.7 };
}
export const clinging = (s) => s.mishaps.some((m) => m.type === 'fan' && m.phase === 'on' && m.cling);
export const holding = (m) => (m.holders ?? []).length > 0;
export const leads = (m, id) => (m.holders ?? []).includes(id);

export const green = (s) => RINGS[s.difficulty].alone;
const ring = ({ s, random }, n) => { const [a, b] = RINGS[s.difficulty].every; return { n, left: Math.round(a + random() * (b - a)), missed: [] }; };
// Er kreischt beim Packen und beim Losreißen, höchstens alle vier Sekunden
function scream(s, m) { if (s.t - (m.screamAt ?? -Infinity) >= SCREAM) Object.assign(m, { screamAt: s.t, screams: (m.screams ?? 0) + 1 }); }

// E: packt ihn. Hat man ihn schon, zählt der Druck für den Ring. off misst der Rechner des Spielers: ms neben der Mitte, null ohne Ring
export function grab(ctx, m, p, off) {
  const held = m.holders ?? [];
  if (held.includes(p.id)) return press(ctx, m, p, off);
  if (m.wild > 0) return void (m.next = p.id); // gemerkt: Er ist dran, sobald der Fan wieder zu fassen ist
  m.holders = [...held, p.id];
  Object.assign(m, { cling: false, held: 0 });
  if (held.length) return void (m.ring = null);
  Object.assign(m, { ring: ring(ctx, 1), calm: CALM.grab, hits: 0 });
  scream(ctx.s, m);
}
function press(ctx, m, p, off) {
  const { s } = ctx, r = m.ring;
  if (s.ad || !r || m.calm > 0 || r.missed.includes(p.id)) return;
  if (Number.isFinite(off) && r.left <= SHOW + LAG && Math.abs(off) <= green(s) / 2) {
    m.hits++;
    return void Object.assign(m, { ring: ring(ctx, r.n + 1), calm: CALM.hit });
  }
  r.missed.push(p.id); // daneben, für diesen Ring zählt er nicht mehr
  tear(s, m); // einen Ring gibt es nur allein
}
function tear(s, m) { m.holders = []; m.next = null; m.wild = WILD; scream(s, m); free(m); }

// Losgelassen: Er läuft vom nächsten Wegpunkt aus weiter zum Moderator
function free(m) {
  const pts = [EXIT, ...FAN_WAY];
  let best = 0;
  pts.forEach((q, i) => { if (distance(m, q) < distance(m, pts[best])) best = i; });
  Object.assign(m, { node: best - 1, off: false, startled: 0, ring: null, cling: false });
}

// Gibt den Spieler zurück, der ihn an die Tür führt. Dann ist er gelöst
export function tick(ctx, m, dt) {
  const { s } = ctx, spot = near(s.host);
  const before = (m.holders ?? []).length;
  m.holders = (m.holders ?? []).filter((id) => s.players.some((p) => p.id === id)); // wer geht, lässt los
  if (before && !m.holders.length) free(m);
  if (m.holders.length) return lead(ctx, m, dt);
  m.wild = Math.max(0, (m.wild ?? 0) - dt);
  if (!m.wild && m.next) {
    const p = s.players.find((q) => q.id === m.next);
    m.next = null;
    if (p && distance(p, m) < REACH) return void grab(ctx, m, p);
  }
  if (m.cling && distance(m, spot) < 0.3) {
    if (s.ad) return; // in der Werbepause hängt er nur, und das zählt nicht gegen die Sendung
    if (m.left >= 0) ctx.score(-DRAIN * ctx.tune.bad * dt / 1000); // überzogen kostet die Überziehung, nicht das Kleben
    if ((m.held += dt) >= HANGS) hurt(s, 'fan');
    return;
  }
  m.cling = false;
  // Die Wegpunkte entlang bis neben den Moderator, damit er nicht durch Tisch und Kulisse läuft
  const last = m.node === spot.node, goal = last ? spot : m.off ? FAN_WAY[m.node] : FAN_WAY[m.node + Math.sign(spot.node - m.node)];
  const d = distance(m, goal), move = SPEED * dt / 1000, dx = (goal.x - m.x) / (d || 1), dz = (goal.z - m.z) / (d || 1);
  m.startled -= dt;
  if (m.startled > 0) return;
  // Steht jemand im Weg, bleibt er vor Schreck stehen. Danach drängelt er sich vorbei
  if (m.startled < -2000 && s.players.some((p) => distance(p, m) < 1.9 && (p.x - m.x) * dx + (p.z - m.z) * dz > 0.6)) { m.startled = STARTLED; return; }
  if (d > move) { m.x += dx * move; m.z += dz * move; if (last) m.off = true; return; }
  m.x = goal.x; m.z = goal.z;
  if (last) { m.off = m.cling = true; return; }
  if (!m.off) m.node += Math.sign(spot.node - m.node);
  m.off = false;
}

// Der Superfan hängt an den Händen: Er folgt dem Schwerpunkt der Griffe. Wer allein ist und den Ring verpasst, dem reißt er sich los. In der Werbepause hält er, und danach beginnt ein neuer
function lead(ctx, m, dt) {
  const { s } = ctx, who = s.players.filter((p) => m.holders.includes(p.id));
  Object.assign(m, { cling: false, held: 0 });
  m.calm = Math.max(0, (m.calm ?? 0) - dt);
  if (s.ad || m.holders.length > 1) m.ring = null;
  else if (!m.ring) Object.assign(m, { ring: ring(ctx, 1), calm: CALM.grab });
  else if ((m.ring.left -= dt) < -green(s) / 2 - LAG) return void tear(s, m);
  const c = { x: who.reduce((a, p) => a + p.x, 0) / who.length, z: who.reduce((a, p) => a + p.z, 0) / who.length };
  const d = distance(m, c);
  if (d > STOP) { const k = Math.min(d - STOP, SPEED * dt / 1000) / d; m.x += (c.x - m.x) * k; m.z += (c.z - m.z) * k; }
  if (distance(m, EXIT) < DOOR) return who[0];
}
