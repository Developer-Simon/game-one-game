// The other players as figures: name tag, icon bubble, gestures, walking, sitting, crouching
import * as THREE from 'three';
import { idle, life, person, pose, settle, sit, walk } from './figure.js';
import { memePose } from './gestures/memeposes.js';
import { EMOTES } from './gestures/emotes.js';
import { BOARD } from './soundboard/board.js';
import { MOUTH_RATE } from './soundboard/memes.js';
import { board, font } from './textures.js';
import { createLooks } from './looks.js';

export const damp = (from, to, speed, dt) => from + (to - from) * (1 - Math.exp(-speed * dt));
export const turn = (from, to, speed, dt) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * (1 - Math.exp(-speed * dt));

// Glides a figure or animal to (x, z), turns it and moves its legs by the speed it had
export function moveModel(o, x, z, dt, face = null) {
  const px = o.position.x, pz = o.position.z;
  o.position.x = damp(px, x, 12, dt);
  o.position.z = damp(pz, z, 12, dt);
  const dx = o.position.x - px, dz = o.position.z - pz, speed = dt ? Math.hypot(dx, dz) / dt : 0;
  if (face !== null) o.rotation.y = turn(o.rotation.y, face, 12, dt);
  else if (speed > 0.25) o.rotation.y = turn(o.rotation.y, Math.atan2(dx, dz), 9, dt);
  if (o.userData.arms) { o.userData.pace = damp(o.userData.pace ?? 0, Math.min(4, speed), 14, dt); walk(o, o.userData.pace, dt); }
  else { o.userData.phase += dt * speed * 5; o.userData.legs.forEach((l, i) => { const q = o.userData.phase + (i % 3 ? Math.PI : 0), size = Math.min(0.5, speed * 0.3); l.rotation.x = Math.sin(q) * size; o.userData.knees[i].rotation.x = Math.max(0, -Math.cos(q)) * size * 1.8; }); }
}

const GESTURES = { ...Object.fromEntries(EMOTES.map((e) => [e.id, e])), offer: { icon: '✋', time: 3 }, five: { icon: '✨', time: 0.8 }, push: { time: 0.4 }, toss: { time: 0.7 }, stumble: { time: 0.6 }, laughing: { icon: '😂', time: 2.6 }, slapped: { time: 1.6 } };
const LIVELY = ['dance', 'help', 'stumble', 'five']; // the mouth stands open during these
const SHARP = ['five', 'push', 'stumble', 'toss', 'slapped']; // these start at once, without blending

// Soundboard poses are called 'meme:<id>' and last as long as the sound
function gestureOf(kind, { seconds, cues, mouth } = {}) {
  if (!kind.startsWith('meme:')) return GESTURES[kind];
  const entry = BOARD.find((b) => b.id === kind.slice(5));
  return entry && { icon: entry.icon, meme: entry.id, cues: cues ?? entry.cues ?? [], mouth, time: Math.max(1.8, Math.min(9.8, (seconds ?? entry.seconds ?? 2.5) + 0.3)) };
}

const nameTag = (name, color) => {
  const b = board(384, 96, (c, W, HH) => { c.font = font(46, 700); const w = Math.min(W - 8, c.measureText(name).width + 60); c.fillStyle = 'rgba(12,14,22,.75)'; c.beginPath(); c.roundRect((W - w) / 2, 8, w, 78, 39); c.fill(); c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, W / 2, 50, W - 40); });
  b.update(1);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: b.tex, transparent: true, fog: false }));
  s.scale.set(1.1, 0.275, 1);
  s.position.y = 2.08;
  return s;
};

// Speech bubble with a symbol above the head
const icons = new Map();
const iconTexture = (icon) => {
  if (!icons.has(icon)) {
    const b = board(160, 160, (c) => { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(80, 72, 66, 0, 7); c.fill(); c.beginPath(); c.moveTo(56, 126); c.lineTo(80, 158); c.lineTo(104, 126); c.fill(); c.fillStyle = '#111'; c.font = '84px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(icon, 80, 78); });
    b.update(1);
    icons.set(icon, b.tex);
  }
  return icons.get(icon);
};

// clock() is the game's animation time in seconds. onCreate(figure, player) adds what the game wants on every figure.
export function createAvatars(scene, { clock, onCreate, looks = createLooks() } = {}) {
  const avatars = new Map();
  const gestures = new Map(); // player id -> { kind, at, def }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  // The gesture a player is showing right now, or null
  const current = (id) => {
    const act = gestures.get(id), k = act ? clock() - act.at : 0;
    return act && k < act.def.time ? { kind: act.kind, def: act.def, k } : null;
  };

  return {
    current,
    gesture(id, kind, more) { const def = gestureOf(kind, more); if (def) gestures.set(id, { kind, at: clock(), def }); },
    get: (id) => avatars.get(id),
    all: () => [...avatars.values()],
    // skip(p): no figure for this player. place(p): where to draw them. seated(p): null, 'seat' or 'chair'.
    // decorate(figure, p, { gesture, kind, seated, dt }) does the game's own arm poses and returns { key, mouth }:
    // key = game state that should blend the pose when it changes, mouth = opening if no gesture opens it
    update(players, { dt, time, skip, place, seated: seatedOf, decorate }) {
      const seen = new Set();
      for (const p of players) {
        if (skip?.(p)) continue;
        seen.add(p.id);
        let a = avatars.get(p.id);
        if (!a) {
          a = person({ ...looks.of(p), headset: p.color });
          onCreate?.(a, p);
          a.add(nameTag(p.name, p.color));
          const icon = a.userData.icon = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, fog: false }));
          icon.position.y = 1.6;
          icon.center.set(-0.45, 0.1); // right of the head, from wherever you look
          a.add(icon);
          a.position.set(p.x, 0, p.z);
          scene.add(a);
          avatars.set(p.id, a);
        }
        a.userData.hold?.(p.item);
        const { x, z } = place?.(p) ?? p;
        moveModel(a, x, z, dt, p.yaw + Math.PI);
        const how = seatedOf?.(p) ?? null, chair = how === 'chair', seated = !!how;
        if (seated) sit(a);
        a.userData.low = p.low && !seated;
        const now = current(p.id), gesture = now?.def ?? null, k = now?.k ?? 0;
        pose(a, gesture && !gesture.meme ? now.kind : null, k);
        if (gesture?.meme) memePose(a, gesture.meme, k, gesture.time, gesture.cues);
        if (!gesture && !seated && !p.low && !reduced.matches) idle(a, time, Math.max(0, 1 - (a.userData.pace ?? 0) * 2));
        const own = decorate?.(a, p, { gesture, kind: now?.kind, seated, dt }) ?? {};
        a.userData.mouth.scale.y = gesture?.meme ? 0.2 + (gesture.mouth?.[Math.floor(k * MOUTH_RATE)] ?? 0) * 0.85 : gesture && LIVELY.includes(now.kind) ? 0.7 : own.mouth ?? 0.2;
        settle(a, dt, `${gesture && now.kind}${p.item}${own.key ?? ''}${seated}`, !!gesture && (!!gesture.meme || SHARP.includes(now.kind)));
        const crouch = a.userData.crouch = damp(a.userData.crouch ?? 0, p.low && !seated ? 1 : 0, 12, dt), up = a.userData.up = damp(a.userData.up ?? 0, seated ? 0 : p.y ?? 0, 18, dt);
        a.userData.legs.forEach((l, i) => { l.rotation.x -= crouch; a.userData.knees[i].rotation.x += crouch * 2; a.userData.feet[i].rotation.x -= crouch; });
        a.position.y += chair ? -0.2 : seated ? -0.26 : up - 0.84 * (1 - Math.cos(crouch)); // pose resets position.y every frame, so adding is fine here
        life(a, time, dt);
        a.userData.icon.visible = !!gesture?.icon;
        if (gesture?.icon) {
          const map = iconTexture(gesture.icon), m = a.userData.icon.material;
          if (m.map !== map) { m.map = map; m.needsUpdate = true; }
          a.userData.icon.scale.setScalar(0.5 * (reduced.matches ? 1 : 1 - Math.exp(-14 * k)) + 0.001);
        }
      }
      for (const [id, a] of avatars) if (!seen.has(id)) { scene.remove(a); avatars.delete(id); }
    },
  };
}
