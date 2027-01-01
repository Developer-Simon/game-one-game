// Requisiten holen und zurückgeben, für alle Auftritte des Gasts. used = Requisiten, die gerade woanders stecken
import { PROPS } from './mishaps.js';

export const isProp = (item) => PROPS.some((x) => x.id === item);
export const nameOf = (id) => PROPS.find((x) => x.id === id)?.name;
export function take(s, p, i, used = []) {
  const id = PROPS[i]?.id;
  if (id && p.item !== 'extinguisher' && !used.includes(id) && !s.players.some((q) => q.item === id)) p.item = id;
}
export function back(ctx, p, text) { p.item = null; ctx.slip(); ctx.score(-3); ctx.say(text, false, 'silly', p.name); }
