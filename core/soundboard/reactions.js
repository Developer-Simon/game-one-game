// What everyone sees and hears when a player emotes, high fives, pushes or uses the soundboard
import { lineOf, play, playMeme, shout } from '../audio.js';
import { EMOTES, VOICES } from '../gestures/emotes.js';
import { BOARD } from './board.js';
import { backup, backupCues, memes, mouthOf } from './memes.js';

const PUSH = 9; // speed a push gives
const SLAP_REACH = 1.9, LAUGH_REACH = 5;

// view(): the game view or null. place(player): { x, z, room } where their sound comes from.
// lobby(): true while everyone stands in the group picture, sounds then have no place.
export function createReactions({ view, myId, gesture, place, say, toast, lobby, shove }) {
  const memeTurn = new Map(); // player id -> running number, a new line cuts off what the old one set off
  const find = (id) => view().players.find((q) => q.id === id);
  const near = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);

  // The slap hits whoever stands right in front. In the lobby (group picture) the neighbour
  function slap(from, sound) {
    const p = find(from.id);
    if (!p) return;
    let target;
    if (!lobby()) {
      const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
      target = view().players.filter((q) => q.id !== p.id && near(p, q) < SLAP_REACH && ((q.x - p.x) * fx + (q.z - p.z) * fz) > near(p, q) * 0.5).sort((a, b) => near(p, a) - near(p, b))[0];
    } else {
      const i = view().players.indexOf(p);
      target = view().players[i + 1] ?? view().players[i - 1];
    }
    if (!target) return;
    gesture(target.id, 'slapped');
    if (sound) play('slap', target.id === myId() || lobby() ? null : place(target));
    if (target.id === myId()) { say('💫'); toast(`${p.name} hat dir eine geknallt.`); }
  }

  // Everyone close enough laughs about "Nee, Brotaufstrich"
  function laughAt(from) {
    const p = find(from.id);
    if (!p) return;
    const close = view().players.filter((q) => q.id !== p.id && (lobby() || near(p, q) < LAUGH_REACH));
    for (const q of close) gesture(q.id, 'laughing');
    if (close.length) play('laugh', lobby() || p.id === myId() ? null : place(p), 0.8);
  }

  // Whoever lacks the file hears the re-spoken version in the player's voice
  async function meme(p, id) {
    const entry = BOARD.find((b) => b.id === id);
    if (!entry) return;
    const turn = (memeTurn.get(p.id) ?? 0) + 1;
    memeTurn.set(p.id, turn);
    if (p.id === myId()) say(entry.icon);
    const own = memes.get(id), buffer = own ?? await backup(id, p.voice);
    if (memeTurn.get(p.id) !== turn || !view()) return;
    const cues = own || !buffer ? entry.cues ?? [] : backupCues(id, p.voice, buffer.duration);
    gesture(p.id, `meme:${id}`, buffer ? { seconds: buffer.duration, cues, mouth: mouthOf(buffer) } : undefined);
    const at = lobby() || p.id === myId() ? null : place(p);
    if (buffer) playMeme(p.id, buffer, at);
    const later = (seconds, fn) => setTimeout(() => { if (memeTurn.get(p.id) === turn && view()) fn(); }, seconds * 1000);
    if (id === 'man' && !own) later(cues[0] ?? 0.2, () => play('thud', at));
    if (id === 'hast-du-n-problem') later(cues[0] ?? 2.15, () => slap(p, !own));
    if (id === 'brotaufstrich') later((buffer?.duration ?? entry.seconds) - 0.1, () => laughAt(p));
  }

  return function socialEvent({ type, from, to, dx, dz, sound }) {
    const p = find(from), mine = to === myId();
    if (!p) return;
    if (type === 'board') return meme(p, sound);
    gesture(from, type);
    if (type === 'five') gesture(to, 'five');
    if (type === 'push') gesture(to, 'stumble');
    const at = lobby() || from === myId() || (mine && type !== 'offer') ? null : place(p);
    // Everyone in the crew has their own voice and two calls per emote. On a push the pushed one speaks
    const speaker = type === 'push' ? find(to) ?? p : p, line = lineOf(type, speaker.voice + VOICES.length * Math.floor(Math.random() * 2));
    if (line) shout(line, at); else play(type === 'give' ? 'pickup' : type, at);
    if (from === myId()) say(EMOTES.find((e) => e.id === type)?.icon ?? { offer: '✋', five: '✨' }[type]);
    if (type === 'five' && mine) say('✨');
    if (type === 'offer' && mine) toast(`${p.name} will einen High five. Schau hin und drück E!`);
    if (type === 'give' && mine) toast(`${p.name} hat dir etwas in die Hand gedrückt.`);
    if (type === 'push' && mine) { shove(dx * PUSH, dz * PUSH); toast(`${p.name} hat dich geschubst.`); }
  };
}
