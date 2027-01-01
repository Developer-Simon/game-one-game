// Superfan: rennt zum Moderator, wo immer der steht, und klammert sich an ihn. Wer ihn packt (E), führt ihn zur braunen Tür. Reine Regeln, läuft nur beim Host.
import { distance, EXIT, FAN_WAY } from './layout.js';
import { HANGS, hurt } from './standin.js';

export const SPEED = 3.4, STARTLED = 1100, DRAIN = 0.6; // m/s, ms, Quote je Sekunde
export const GRIP = 3000; // ms: allein hält der Griff so lange, dann reißt er sich los, wenn niemand E drückt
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

// E: packt ihn oder erneuert den Griff. Er hängt dann nicht mehr am Moderator
export function grab(m, p) {
  const held = m.holders ?? [];
  m.holders = held.includes(p.id) ? held : [...held, p.id];
  Object.assign(m, { grip: GRIP, cling: false, held: 0 });
}

// Losgelassen: Er läuft vom nächsten Wegpunkt aus weiter zum Moderator
function free(m) {
  const pts = [EXIT, ...FAN_WAY];
  let best = 0;
  pts.forEach((q, i) => { if (distance(m, q) < distance(m, pts[best])) best = i; });
  Object.assign(m, { node: best - 1, off: false, startled: 0, grip: 0, cling: false });
}

// Gibt den Spieler zurück, der ihn an die Tür führt. Dann ist er gelöst
export function tick(ctx, m, dt) {
  const { s } = ctx, spot = near(s.host);
  const before = (m.holders ?? []).length;
  m.holders = (m.holders ?? []).filter((id) => s.players.some((p) => p.id === id)); // wer geht, lässt los
  if (before && !m.holders.length) free(m);
  if (m.holders.length) return lead(ctx, m, dt);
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

// Der Superfan hängt an den Händen: Er folgt dem Schwerpunkt der Griffe. Allein reißt er sich los, wenn der Griff abläuft. In der Werbepause hält er
function lead(ctx, m, dt) {
  const { s } = ctx, who = s.players.filter((p) => m.holders.includes(p.id));
  Object.assign(m, { cling: false, held: 0 });
  if (who.length === 1 && !s.ad && (m.grip -= dt) <= 0) { m.holders = []; free(m); return; }
  const c = { x: who.reduce((a, p) => a + p.x, 0) / who.length, z: who.reduce((a, p) => a + p.z, 0) / who.length };
  const d = distance(m, c);
  if (d > STOP) { const k = Math.min(d - STOP, SPEED * dt / 1000) / d; m.x += (c.x - m.x) * k; m.z += (c.z - m.z) * k; }
  if (distance(m, EXIT) < DOOR) return who[0];
}
