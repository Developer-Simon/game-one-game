// Wer vor die Kamera muss. Reine Regeln.
import { SEAT_OUT } from './layout.js';
import { release } from './cameras.js';

// Gemischt, aber was in recent weiter hinten steht, war zuletzt dran und kommt später
export const rotate = (shuffle, list, recent = []) => shuffle(list).sort((a, b) => recent.lastIndexOf(a) - recent.lastIndexOf(b));

// Holt so viele Leute, wer am längsten nicht dran war, zuerst. Sie lassen alles fallen, was sie gerade tun
export function cast({ s, shuffle }, count) {
  const ids = rotate(shuffle, s.players.map((p) => p.id), s.cast).slice(0, count);
  s.cast = [...(s.cast ?? []).filter((id) => !ids.includes(id) && s.players.some((p) => p.id === id)), ...ids];
  return ids.map((id) => {
    const p = s.players.find((q) => q.id === id);
    p.item = null;
    release(s, id);
    for (const m of s.mishaps) if (m.holder === id) m.holder = null;
    if (s.seat === id) { s.seat = null; Object.assign(p, SEAT_OUT); }
    return p;
  });
}
