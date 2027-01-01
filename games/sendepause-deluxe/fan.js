// Superfan: rennt zum Moderator, wo immer der steht, und klammert sich an ihn. Reine Regeln, läuft nur beim Host.
import { distance, FAN_WAY } from './layout.js';
import { HANGS, hurt } from './standin.js';

export const SPEED = 3.4, STARTLED = 1100, DRAIN = 0.6; // m/s, ms, Quote je Sekunde
// Neben welchem Wegpunkt der Moderator steht und wo der Fan ihn belästigt
export function near({ x, z }) {
  if (z < -5) return { node: 2, x: x + (x < 6.85 ? 0.7 : -0.7), z: -5.4 }; // hinter dem Tisch oder der Kulisse
  return { node: x < 8 ? 1 : 0, x, z: z + 0.7 };
}
export const clinging = (s) => s.mishaps.some((m) => m.type === 'fan' && m.phase === 'on' && m.cling);

export function tick(ctx, m, dt) {
  const { s } = ctx, spot = near(s.host);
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
