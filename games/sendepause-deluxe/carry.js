// Requisiten, Werkzeug und Feuerlöscher: holen, zurücklegen, und was gerade woanders gebraucht wird. away = Dinge, die in Gebrauch sind, aber in keiner Hand und auf keinem Platz liegen
import { PROPS } from './mishaps.js';
import { TOOLS } from './weather.js';
import { carried, late, remove } from './punch.js';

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
  if (s.handed && !carried(s)) out.push(s.handed.item);
  if (st?.kind === 'shopping' && st.phase === 'offer' && st.delivered) out.push(st.want);
  if (st?.kind === 'guest' && st.phase === 'show') {
    out.push(...(st.tower ?? []), ...(st.air ?? []));
    if (st.hidden) out.push(st.want);
    if (st.shown && s.t < st.shownUntil) out.push(st.shown);
  }
  return out;
}

export function claim(s, item) { remove(s, item); s.players.forEach((p) => { if (p.item === item) p.item = null; }); }
export function letGo(s) { s.players.forEach((p) => { if (p.item && !stays(p.item)) p.item = null; }); }

// Gibt true zurück, wenn die Taste verbraucht ist. Volle Hände nehmen nichts Zweites, doppelt gedrückt bleibt es in der Hand
export function act(ctx, p, name, i) {
  const { s } = ctx;
  if (name === 'stow') { if (stays(p.item) || isSign(p.item)) p.item = null; return true; }
  const item = itemOf(name, i);
  if (!item) return false;
  if (p.item === item || p.item || s.players.some((q) => q.item === item) || away(s).includes(item)) return true;
  remove(s, item); // lag sie auf dem Tisch oder trug er sie noch, kommt sie von dort
  p.item = item;
  return true;
}

// Was p mit den Dingen am Regal, am Brett, an der Wand und an der Kulisse tun kann, nach denselben Regeln wie act. Pro Ding höchstens ein Angebot
export function offers(s, p) {
  if (!p) return [];
  const list = [...PROPS.map((x, i) => ({ id: `prop${i}`, item: x.id, name: x.name })), ...TOOLS.map((x, i) => ({ id: `tool${i}`, item: x.id, name: x.name })), { id: 'extinguisher', item: 'extinguisher', name: 'Feuerlöscher' }];
  const st = s.stage;
  if (st?.kind === 'guest' && st.phase === 'show' && st.step === 'ask' && st.signs) st.signs.forEach((w, i) => list.push({ id: `sign${i}`, item: `sign:${w}`, name: `Schild „${w}“` }));
  const out = [];
  for (const { id, item, name } of list) {
    if (p.item === item) { out.push({ id: 'stow', item, label: `${name} zurücklegen` }); continue; }
    if (s.players.some((q) => q.item === item) || away(s).includes(item)) continue;
    const at = s.table.includes(item) ? 'table' : carried(s) === item ? 'host' : null; // sonst an ihrem festen Platz
    out.push({ ...(p.item ? { id: 'full', item, label: 'Hände voll' } : { id, item, label: at === 'table' ? `${name} vom Tisch nehmen` : at ? `${name} abnehmen` : `${name} nehmen` }), ...(at && { at }) });
  }
  return out;
}
// Wird gerade eine Requisite gebraucht, steht hier, welche nicht im Regal liegt. Welche die richtige ist, verrät die Karte nicht
export function card(v, id, here) {
  const old = late(v);
  if (old.length && here === 'studio') return { key: 'clutter', text: `Auf dem Tisch des Moderators liegt zu lange: ${old.map(nameOf).join(', ')}. Räum das weg, sonst kostet es weiter Quote!` };
  const st = v.stage, asks = v.mishaps.some((m) => m.type === 'prop' && m.phase === 'on') || (st?.kind === 'shopping' && st.phase === 'offer' && !st.delivered) || (st?.kind === 'cooking' && st.phase === 'step') || (st?.kind === 'guest' && st.phase === 'show' && st.act !== 'quiz');
  const held = carried(v);
  if (!asks || !['studio', 'control'].includes(here) || !(v.table.length || held)) return null;
  const parts = [v.table.length && `Auf dem Tisch des Moderators liegt noch: ${v.table.map(nameOf).join(', ')}.`, held && `Der Moderator hat noch in der Hand: ${nameOf(held)}.`].filter(Boolean);
  return { key: 'table', text: parts.join(' ') };
}
