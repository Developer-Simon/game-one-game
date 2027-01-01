// What the player is looking at, who stands next to them, and press or hold. Plain vector math, no three.
import { FIVE_WINDOW } from './players.js';

const TIGHT = 0.2, NORMAL = 0.42, WIDE = 0.6; // largest angle to the view axis in radians
const MATE_REACH = 2.3, MATE_HEIGHT = 1.35;

// Angle between the view direction (unit vector) and the line from the eye to a point
function angleTo(eye, forward, x, y, z) {
  const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, length = Math.hypot(dx, dy, dz) || 1;
  return Math.acos(Math.max(-1, Math.min(1, (dx * forward.x + dy * forward.y + dz * forward.z) / length)));
}

export function pickTarget(targets, { eye, forward, here, roomOf }) {
  let best = null, bestAngle = Infinity;
  for (const t of targets) {
    const flat = Math.hypot(t.pos.x - eye.x, t.pos.z - eye.z), angle = angleTo(eye, forward, t.pos.x, t.pos.y, t.pos.z);
    if (flat > t.range || roomOf(t.pos.x, t.pos.z) !== here) continue;
    if (angle < (t.tight ? TIGHT : t.wide ? WIDE : NORMAL) && angle < bestAngle) { best = t; bestAngle = angle; }
  }
  return best;
}

// me = { id, x, z, item } of the local player; players as in the game view
export function pickMate(players, { me, eye, forward, here, roomOf, time }) {
  let best = null, bestAngle = Infinity;
  for (const p of players) {
    if (p.id === me.id || Math.hypot(p.x - me.x, p.z - me.z) > MATE_REACH || roomOf(p.x, p.z) !== here) continue;
    const angle = angleTo(eye, forward, p.x, MATE_HEIGHT, p.z);
    if (angle > NORMAL || angle > bestAngle) continue;
    bestAngle = angle;
    const give = me.item && !p.item, offered = p.five?.to === me.id && time - p.five.t < FIVE_WINDOW;
    best = { id: 'mate', mate: p.id, act: give ? 'give' : 'five', label: give ? `An ${p.name} weitergeben` : offered ? `Bei ${p.name} einschlagen` : `High five mit ${p.name}` };
  }
  return best;
}

// Press and hold. A target with `hold` (seconds) completes only if it stays in view that long.
// With `tap` too, letting go before the hold completes counts as a press of the `tap` id.
export function createUse({ onStart, onDone, onEnd }) {
  let held = null;
  const cancel = () => { held = null; onEnd?.(); };
  return {
    press(target, now) {
      onStart?.(target);
      if (target.hold) held = { target, since: now };
      else onDone(target);
    },
    // Loslassen (der Spieler lässt den Knopf los). Ein Tipp, wenn das Ziel einen tap hat
    release() {
      const h = held;
      held = null;
      if (h?.target.tap) { const { hold, tap, ...rest } = h.target; onDone({ ...rest, id: tap }); }
      onEnd?.();
    },
    // Call once per frame with the current target; returns the progress from 0 to 1
    tick(current, now) {
      if (held && current?.id !== held.target.id) cancel(); // weggeschaut: abgebrochen, kein Tipp
      if (!held) return 0;
      const done = (now - held.since) / (held.target.hold * 1000);
      if (done >= 1) { onDone(held.target); cancel(); }
      return Math.min(1, done);
    },
  };
}
