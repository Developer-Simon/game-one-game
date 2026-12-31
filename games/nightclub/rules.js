// Rules of the club: people come in, move, emote and use the soundboard. No goals. Pure: no three, no DOM.
import { addPlayer, applyPose, createSocial } from '../../core/players.js';
import { EMOTES } from '../../core/gestures/emotes.js';
import { SPAWNS } from './layout.js';

export function createClub() {
  const s = { phase: 'lobby', t: 0, players: [], social: [] };
  const social = createSocial(s);
  const find = (id) => s.players.find((p) => p.id === id);

  return {
    s,
    join: (id, name) => !!addPlayer(s.players, id, name, { spawns: SPAWNS, fallbackName: 'Gast' }),
    leave(id) { s.players = s.players.filter((p) => p.id !== id); },
    start() { s.phase = 'running'; },
    tick(ms) { s.t += ms; },
    move(id, message) { applyPose(find(id), message); },
    act(id, what, value) {
      const p = find(id);
      if (!p) return;
      if (what === 'emote' && EMOTES[value]) social.emit(EMOTES[value].id, p);
      else if (what === 'board') social.board(p, value);
      else if (what === 'voice' && Number.isInteger(value) && value >= 0) p.voice = value;
      else if (what === 'five' || what === 'give' || what === 'push') social.together(p, what, value);
    },
    view: () => ({ phase: s.phase, t: s.t, players: s.players.map((p) => ({ ...p })), social: s.social }),
  };
}
