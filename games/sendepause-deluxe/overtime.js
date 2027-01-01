// Überziehen: Was noch offen ist, während die Zeit abgelaufen ist, kostet Punkte. Reine Regeln, kein DOM.
import { stageOf } from './stages.js';
import { MISHAPS } from './mishaps.js';
import * as standin from './standin.js';
import * as change from './change.js';

const FREE = 5000, RAMP = 30_000, MIN = 0.1, MAX = 0.7; // fünf Sekunden frei, dann in 30 s von 0,1 auf 0,7 pro Sekunde
export const drain = (ms) => (ms <= FREE ? 0 : Math.min(MAX, MIN + (MAX - MIN) * (ms - FREE) / RAMP));

// Alles, worauf die Crew gerade wartet: Moderator, Rubrik, Umbau, laufende Pannen
export function tasks(s) {
  const out = [];
  const add = (key, t) => { if (t) out.push({ key, ...t }); };
  add('standin', standin.task(s));
  add('stage', stageOf(s)?.task?.(s) ?? null);
  add('change', change.task(s));
  for (const m of s.mishaps) {
    const def = MISHAPS[m.type];
    if (m.phase === 'on' && def.lasts) add(m.id, { left: m.left, total: m.total, name: def.label, helper: def.helper });
  }
  return out;
}
export const overdue = (s) => tasks(s).filter((t) => t.left < 0);

// Nur die längste Überziehung zählt, nichts wächst von allein nach
export function tick(ctx, dt) {
  const late = overdue(ctx.s);
  if (!late.length) return;
  const longest = Math.max(...late.map((t) => -t.left));
  ctx.score(-drain(longest) * ctx.tune.bad * dt / 1000);
}

export const lateText = (left) => (left >= 0 ? '' : `Überzogen seit ${Math.floor(-left / 1000)} s.`);
