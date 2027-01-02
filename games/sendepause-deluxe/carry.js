// Requisiten, Werkzeug und Feuerlöscher: holen, zurücklegen, und was gerade woanders gebraucht wird. away = Dinge, die in Gebrauch sind, aber in keiner Hand und auf keinem Platz liegen
import { PROPS } from './mishaps.js';
import { TOOLS } from './weather.js';

export const isProp = (item) => PROPS.some((x) => x.id === item);
export const nameOf = (id) => PROPS.find((x) => x.id === id)?.name;
export function back(ctx, p, text) { p.item = null; ctx.slip(); ctx.score(-3); ctx.say(text, false, 'silly', p.name); }

const isSign = (item) => typeof item === 'string' && item.startsWith('sign:');
export const stays = (item) => isProp(item) || TOOLS.some((x) => x.id === item) || item === 'extinguisher';
export const itemOf = (name, i) => {
  if (name === 'prop') return PROPS[i]?.id ?? null;
  if (name === 'tool') return TOOLS[i]?.id ?? null;
  return name === 'extinguisher' ? 'extinguisher' : null;
};

export function away(s) {
  const st = s.stage, out = [];
  if (s.handed?.item) out.push(s.handed.item);
  if (st?.kind === 'shopping' && st.phase === 'offer' && st.delivered) out.push(st.want);
  if (st?.kind === 'guest' && st.phase === 'show') {
    out.push(...(st.tower ?? []), ...(st.air ?? []));
    if (st.hidden) out.push(st.want);
    if (st.shown && s.t < st.shownUntil) out.push(st.shown);
  }
  return out;
}

export function claim(s, item) { s.players.forEach((p) => { if (p.item === item) p.item = null; }); }
export function letGo(s) { s.players.forEach((p) => { if (p.item && !stays(p.item)) p.item = null; }); }

// Gibt true zurück, wenn die Taste verbraucht ist. Volle Hände nehmen nichts Zweites, doppelt gedrückt bleibt es in der Hand
export function act(ctx, p, name, i) {
  const { s } = ctx;
  if (name === 'stow') { if (stays(p.item) || isSign(p.item)) p.item = null; return true; }
  const item = itemOf(name, i);
  if (!item) return false;
  if (p.item === item || p.item || s.players.some((q) => q.item === item) || away(s).includes(item)) return true;
  p.item = item;
  return true;
}
