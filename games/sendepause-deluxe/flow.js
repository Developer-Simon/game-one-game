// Ablauf: Eine Rubrik endet, wenn ihr Auftritt fertig ist, nicht nach fester Zeit. Reine Regeln, läuft nur beim Host.
import { moveEnd, RUBRICS, segmentAt } from './rundown.js';

export const CLOSE = 4000; // so lang bleibt eine fertige Rubrik noch im Bild
const FINISHED = ['done', 'back', 'sub'], AFTER_STANDIN = 16_000; // danach braucht das Finale noch Zeit für den Applaus
const later = (s, seg) => s.rundown.find((g) => g.n > seg.n && g.until > g.from);
export function holds(s) {
  const seg = segmentAt(s.rundown, s.t), next = later(s, seg);
  if (s.standin) return 'standin';
  if (s.change?.phase === 'on' && s.change.n === seg.n) return 'change';
  if (s.stage && !FINISHED.includes(s.stage.phase)) return 'stage';
  if (next && s.mishaps.some((m) => RUBRICS[next.id].avoid?.includes(m.type))) return 'mishap';
  return null;
}
export function tick({ s }, dt) {
  const seg = segmentAt(s.rundown, s.t), why = holds(s), left = seg.until - s.t, c = s.change;
  const keep = why === 'standin' && seg.id === 'finale' ? AFTER_STANDIN : Math.max(1000, 2 * dt);
  if (c?.phase === 'done' && c.n > seg.n) { const g = s.rundown.find((x) => x.n === c.n); moveEnd(s, c.n, g.from - g.until); } // schon während des Films umgebaut
  if (why) { if (left < keep) moveEnd(s, seg.n, keep - left); return; }
  if (seg.id === 'change' && c?.n === seg.n) moveEnd(s, seg.n, -left);
  else if (s.stage && ['done', 'back'].includes(s.stage.phase) && left > CLOSE) moveEnd(s, seg.n, CLOSE - left);
}
