// Player and social rules: joining, poses, high five, push, give and the soundboard pause.
// Pure: no three, no DOM.
import { lookFor, dress } from './look.js';
import { VOICES } from './gestures/emotes.js';
import { BOARD } from './soundboard/board.js';

export const MAX_PLAYERS = 8;
export const PLAYER_COLORS = ['#ff5a7a', '#36c5f0', '#ffd23f', '#5dd879', '#b388ff', '#ff9f45', '#f4f4f6', '#3ddbc0'];
export const REACH = 2.6, FIVE_WINDOW = 3000, BOARD_PAUSE = 1500;

// Adds a player unless the room is full or the id is taken. Returns the player or null.
export function addPlayer(players, id, name, { spawns, fallbackName }) {
  if (players.length >= MAX_PLAYERS || players.some((p) => p.id === id)) return null;
  const color = PLAYER_COLORS.find((c) => !players.some((p) => p.color === c));
  const [x, z] = spawns[PLAYER_COLORS.indexOf(color)];
  const voice = Math.max(0, VOICES.findIndex((_, i) => !players.some((p) => p.voice === i)));
  const label = String(name ?? '').trim().slice(0, 20) || fallbackName;
  const player = { id, voice, name: label, color, look: dress(lookFor(label, color), color), x, z, yaw: 0, y: 0, low: false, item: null, five: null, fiveAt: 0, pushAt: 0 };
  players.push(player);
  return player;
}

// Applies a pose message from the player's own device. False (and no change) for malformed input.
export function applyPose(player, message, { locked = false } = {}) {
  const { x, z, yaw, pitch, y, low } = message ?? {};
  if (!player || ![x, z, yaw].every(Number.isFinite)) return false;
  player.yaw = yaw;
  player.y = Number.isFinite(y) ? Math.max(0, Math.min(0.6, y)) : 0;
  player.low = low === true;
  player.pitch = Number.isFinite(pitch) ? pitch : 0; // for the camera on the shoulder
  if (!locked) { player.x = x; player.z = z; }
  return true;
}

// Social events: emotes, high five, push, give and the soundboard. Events are kept in s.social (last 10).
export function createSocial(s, { now = () => performance.now(), roomOf = () => '', canGive = () => true, canPush = () => true } = {}) {
  let counter = 0;
  const emit = (type, from, to, more) => {
    s.social = [...s.social, { id: ++counter, type, from: from.id, to: to?.id, ...more }].slice(-10);
  };

  const together = {
    give(p, mate) {
      if (p.item && !mate.item && canGive(p, mate)) { mate.item = p.item; p.item = null; emit('give', p, mate, { item: mate.item }); }
    },
    five(p, mate) {
      if (mate.five?.to !== p.id || s.t - mate.five.t > FIVE_WINDOW) { p.five = { to: mate.id, t: s.t }; return emit('offer', p, mate); }
      p.five = mate.five = null;
      for (const q of [p, mate]) {
        if (s.t >= q.fiveAt) { q.fiveAt = s.t + 20_000; if ('boost' in q) q.boost = Math.max(q.boost, s.t + 8000); }
      }
      emit('five', p, mate);
    },
    push(p, mate) {
      if (s.t < p.pushAt || !canPush(p, mate)) return;
      p.pushAt = s.t + 1500;
      const d = Math.hypot(mate.x - p.x, mate.z - p.z) || 1;
      emit('push', p, mate, { dx: (mate.x - p.x) / d, dz: (mate.z - p.z) / d });
    },
  };

  return {
    emit,
    together(p, what, mateId) {
      const mate = s.players.find((q) => q.id === mateId && q !== p);
      if (!mate || !together[what]) return;
      if (Math.hypot(mate.x - p.x, mate.z - p.z) >= REACH || roomOf(p.x, p.z) !== roomOf(mate.x, mate.z)) return;
      together[what](p, mate);
    },
    board(p, soundId) {
      if (!BOARD.some((b) => b.id === soundId) || now() - (p.boardAt ?? -BOARD_PAUSE) < BOARD_PAUSE) return false;
      p.boardAt = now();
      emit('board', p, null, { sound: soundId });
      return true;
    },
  };
}
