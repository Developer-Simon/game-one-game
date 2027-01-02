// Aus Versehen im Bild: Wer aufrecht vor der laufenden Kamera steht, wird vom Moderator auf die Bühne geholt. Reine Regeln.
import { distance, PARCEL_SPOTS, roomOf, STAGE_SPOT } from './layout.js';
import { opOf, sees } from './cameras.js';
import { PROPS } from './mishaps.js';
import { EMOTES } from '../../core/gestures/emotes.js';
import { offAir } from './clip.js';
import { RUBRICS } from './rundown.js';

export const WARN = 500, TIME = 12_000; // wann der Moderator es merkt, hängt an der Stufe (LEVELS.caught)
const PAUSE = 40_000, CLOSING = 25_000;
const BUSY = ['fire', 'goat', 'fan', 'blackout', 'applause', 'boss']; // dann läuft jeder, wie er muss

export function inShot(s, p) {
  const c = s.cams[s.live];
  return !!c && !c.broken && !c.dirty && roomOf(p.x, p.z) === 'studio' && p.x < 13 && sees(s.live, c, p.x, p.z);
}
// Wer gerade etwas Verlangtes trägt oder am Paket arbeitet, darf durchs Bild
export function working(s, p) {
  const find = (type) => s.mishaps.find((m) => m.type === type), st = s.stage;
  const wanted = find('prop') || st?.kind === 'shopping' || (st?.kind === 'guest' && ['tower', 'juggle'].includes(st.act));
  const parcel = find('parcel');
  const tool = (p.item === 'extinguisher' && find('fire')) || (['can', 'bucket'].includes(p.item) && st?.kind === 'weather');
  return !!opOf(s, p.id) || [st?.who].flat().includes(p.id) || s.sets?.some((k) => k.holders.some((h) => h.id === p.id)) || s.seat === p.id || !!tool || (wanted && PROPS.some((x) => x.id === p.item)) || (parcel && distance(p, PARCEL_SPOTS[parcel.spot]) < 2.5);
}

export function tick(ctx, dt, ends) {
  const { s } = ctx;
  if (s.spot) {
    if (!s.players.some((p) => p.id === s.spot.who)) s.spot = null;
    else if ((s.spot.left -= dt) <= 0) {
      ctx.score(-6 * ctx.tune.bad);
      ctx.fail('Ein Unbekannter stand minutenlang im Bild und sagte nichts.');
      ctx.say('Der Überraschungsgast sagt nichts und geht. Das war sein ganzer Auftritt.', false, 'spot');
      s.spot = null;
    }
    return;
  }
  const open = !s.standin && s.spots < s.rundown.filter((g) => RUBRICS[g.id].slot).length && s.t >= s.spotAt && s.t < ends - CLOSING && !offAir(s.stage) && !s.mishaps.some((m) => m.phase === 'on' && BUSY.includes(m.type));
  for (const p of s.players) {
    if (!open) p.shot = 0;
    else if (!p.low && !working(s, p) && inShot(s, p)) p.shot = p.y > 0.05 ? ctx.tune.caught : (p.shot ?? 0) + dt; // ein Sprung fällt sofort auf
    else p.shot = Math.max(0, (p.shot ?? 0) - 2 * dt);
  }
  const p = s.players.find((q) => q.shot >= ctx.tune.caught);
  if (!p) return;
  s.players.forEach((q) => { q.shot = 0; });
  s.spots++;
  const time = Math.round(TIME * ctx.tune.task);
  s.spotAt = s.t + time + PAUSE;
  s.spot = { who: p.id, emote: Math.floor(ctx.random() * EMOTES.length), left: time, total: time };
  ctx.say('steht mitten in der Sendung. Der Moderator hat es gemerkt.', false, 'spot', p.name);
  ctx.speak('hostSpot', Math.floor(ctx.random() * 4));
}
export function emoted(ctx, p, i) {
  const { s } = ctx;
  if (s.spot?.who !== p.id || s.spot.emote !== i || distance(p, STAGE_SPOT) > 1.8) return;
  s.spot = null;
  ctx.score(7);
  ctx.credit(p.id);
  ctx.say('rettet den Auftritt. Das Publikum hält es für Absicht.', true, 'spot', p.name);
  ctx.speak('hostPraise', Math.floor(ctx.random() * 3));
}

export function card(v, id) {
  if (v.spot?.who === id) { const e = EMOTES[v.spot.emote]; return { key: 'spot', kind: 'freeze', bar: v.spot.left / v.spot.total, text: `Der Moderator meint dich! Stell dich vor den Tisch und mach: ${e.icon} ${e.name} (Taste ${v.spot.emote + 1})` }; }
  return (v.players.find((p) => p.id === id)?.shot ?? 0) >= WARN ? { key: 'shot', kind: 'freeze', text: 'Du bist im Bild! Weg hier oder ducken (C)!' } : null;
}
