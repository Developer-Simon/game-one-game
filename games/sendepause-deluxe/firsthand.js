// Die eigenen Arme in der Ich-Perspektive. Reine Anzeige, die Spielregeln wissen davon nichts.
// Schultern sitzen fest unter der Kamera, der Ellbogen wird berechnet. So bleibt jede Haltung für einen Menschen machbar.
// Kameramaß: x rechts, y oben, -z nach vorn.
import * as THREE from 'three';
import { makeHand, mat, mesh, moveHand } from './people.js';
import { metres } from '../../core/textures.js';
import { memeHands } from './memeposes.js';

const UPPER = 0.3, LOWER = 0.27, SHOULDER = [0.19, -0.27, 0.06], PALM = 0.05; // PALM: Handgelenk bis Handmitte
// p Handmitte, f Richtung der Finger, n Richtung der Handfläche. Für die rechte Hand gedacht, links wird gespiegelt.
const REST = { p: [0.24, -0.44, -0.25], f: [-0.1, -0.2, -1], n: [-1, 0, 0], shape: 'relaxed' };
const RAISED = { f: [0, 1, -0.2], n: [0, -0.2, -1], shape: 'open' }; // Handfläche nach vorn
const BUTTON = /^(cut|quieter|louder|beep|laugh|coffee|aim)/, WORK = /^(cam|fire)/, FAST = ['five', 'push', 'stumble', 'toss'];

export function createHands(camera) {
  const root = new THREE.Group();
  camera.add(root);
  const arms = [1, -1].map((side) => {
    const wrist = new THREE.Group(), fore = new THREE.Group(), upper = new THREE.Group();
    root.add(wrist, fore, upper);
    return { side, wrist, fore, upper, shoulder: new THREE.Vector3(side * SHOULDER[0], SHOULDER[1], SHOULDER[2]), p: new THREE.Vector3(side * REST.p[0], REST.p[1], REST.p[2]), q: new THREE.Quaternion(), hand: null };
  });
  root.userData.arms = arms;
  let look = '', tap = 0, age = 0, doing = '', since = 9;
  const dress = (shirt, skin) => {
    if (look === shirt + skin) return;
    look = shirt + skin;
    const cloth = mat(shirt, { tex: 'denim', bump: 0.6, roughness: 0.9 }), flesh = mat(skin, { tex: 'skin', roughness: 0.6 });
    const tube = (a, b, l, m, y, parent) => mesh(metres(new THREE.CylinderGeometry(a, b, l, 20)), m, 0, y, 0, parent);
    for (const { side, wrist, fore, upper } of arms) {
      wrist.clear(); fore.clear(); upper.clear();
      const hand = arms[side > 0 ? 0 : 1].hand = makeHand(-side, skin);
      wrist.add(hand);
      mesh(new THREE.SphereGeometry(0.029, 16, 12), flesh, 0, 0, 0, fore);
      tube(0.033, 0.029, 0.08, flesh, 0.04, fore);
      tube(0.05, 0.039, LOWER - 0.06, cloth, 0.06 + (LOWER - 0.06) / 2, fore);
      tube(0.042, 0.042, 0.026, cloth, 0.07, fore);
      mesh(new THREE.SphereGeometry(0.052, 16, 12), cloth, 0, LOWER, 0, fore);
      tube(0.06, 0.052, UPPER, cloth, UPPER / 2, upper);
      if (side < 0) mesh(new THREE.TorusGeometry(0.034, 0.008, 8, 20), mat('#23211f'), 0, 0.03, 0, fore).rotation.x = Math.PI / 2;
    }
  };

  function goals({ target = '', item, goat, offer, gesture, cues, k, hold }) {
    const wag = Math.sin(k * 10), both = (g) => [g, g], bump = (speed) => Math.sin(Math.min(1, k * speed) * Math.PI);
    if (gesture?.startsWith('meme:')) return memeHands(gesture.slice(5), k, cues);
    if (gesture === 'wave') return [{ ...RAISED, p: [0.27 + wag * 0.035, -0.08, -0.35], f: [0.05 + wag * 0.32, 1, -0.15] }];
    if (gesture === 'thumbs') return [{ p: [0.13, -0.12 + Math.sin(k * 7) * 0.012, -0.38], f: [-0.45, 0.15, -1], n: [-1, 0, 0.45], shape: 'thumb' }];
    if (gesture === 'dance') return [1, -1].map((d) => { const b = Math.sin(k * 7.5) * d; return { p: [0.21, -0.14 + b * 0.06, -0.36], f: [-0.2, 0.9, -0.5], n: [-1, -0.2, 0.1], shape: b > 0 ? 'point' : 'fist' }; });
    if (gesture === 'facepalm') return [{ p: [0.045, -0.035, -0.165], f: [-0.5, 0.85, 0], n: [0, 0, 1], shape: 'flat' }];
    if (gesture === 'help') return [[k * 10.5, k * 7.3], [k * 8.7 + 2, k * 9.1 + 1.2]].map(([a, b]) => ({ ...RAISED, p: [0.29 + Math.sin(a) * 0.045, -0.06, -0.36 + Math.sin(b) * 0.06], f: [Math.sin(a) * 0.3, 1, -0.15 - Math.sin(b) * 0.15] }));
    if (gesture === 'offer') return [{ ...RAISED, p: [0.2, -0.07, -0.36] }];
    if (gesture === 'five') return [{ ...RAISED, p: [0.16, -0.07, -0.34 - bump(3) * 0.11], f: [0, 1, -0.45] }];
    if (gesture === 'push') return both({ ...RAISED, p: [0.14, -0.13, -0.33 - bump(3) * 0.13], f: [0, 1, -0.55] });
    if (gesture === 'toss') { const q = Math.min(1, k / 0.28); return [{ p: [0.22 - q * 0.08, -0.4 + q * 0.32, -0.2 - q * 0.26], f: [-0.1, -0.5 + q * 1.4, -1], n: [0, 1, -0.4 * q], shape: 'open' }]; }
    if (gesture === 'stumble') return both({ ...RAISED, p: [0.32, -0.1, -0.32], f: [0.35, 1, -0.35] });
    const press = Math.sin(Math.min(1, tap / 0.18) * Math.PI), jab = press * 0.09;
    if (item && offer) return [{ p: [0.142, -0.1, -0.59], f: [-0.2, 0.05, -1], n: [-1, 0, 0.2], shape: 'grip' }, REST]; // das Mikro hinüberhalten
    if (item) return [
      { p: [0.262, -0.185 + (hold ? Math.sin(age * 30) * 0.004 : 0), -0.4], f: [-0.2, 0.05, -1], n: [-1, 0, 0.2], shape: 'grip' },
      hold ? { p: [-0.05, -0.15, -0.4], f: [-0.6, 0.1, -0.8], n: [-0.8, 0, 0.6], shape: 'grip' } : REST,
    ];
    if (goat) return [{ p: [0.08, -0.17, -0.42], f: [-0.6, 0, -0.8], n: [0, -1, 0], shape: 'fist' }, { p: [0.03, -0.165, -0.35], f: [-0.65, 0, -0.75], n: [0, -1, 0], shape: 'fist' }];
    if (WORK.test(target)) { const w = hold ? age * 11 : 0; return both({ p: [0.11 + Math.sin(w) * 0.02, -0.11 + Math.cos(w) * 0.015, -0.4], f: [-0.35, 0.2, -1], n: [-1, -0.35 + Math.sin(w) * 0.3, 0.35], shape: hold ? 'pinch' : 'open' }); }
    if (target === 'clap') return both({ p: [0.11 - press * 0.085, -0.13, -0.36], f: [-0.12, 0.75, -0.65], n: [-1, 0, 0.12], shape: 'flat' });
    if (/^cable/.test(target)) return [{ p: [0.09, -0.1, -0.38 - jab], f: [-0.2, 0, -1], n: [-0.7, -0.7, 0.1], shape: 'pinch' }];
    if (BUTTON.test(target)) return [{ p: [0.11, -0.12, -0.38 - jab], f: [-0.22, -0.05, -1], n: [-0.35, -1, 0], shape: 'point' }];
    if (target === 'mate') return [{ ...RAISED, p: [0.25, -0.16, -0.33], f: [0, 1, -0.6] }];
    if (target) return [{ p: [0.15, -0.14, -0.38 - jab], f: [-0.2, 0.1, -1], n: [-0.9, -0.45, 0.2], shape: press > 0 ? 'grip' : 'open' }];
    return [];
  }

  const f = new THREE.Vector3(), n = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3();
  const at = new THREE.Vector3(), dir = new THREE.Vector3(), out = new THREE.Vector3(), elbow = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion();
  return {
    tap() { tap = 0.18; },
    update(state, dt) {
      root.visible = !!state;
      if (!state) return;
      age += dt;
      tap = Math.max(0, tap - dt);
      dress(state.shirt, state.skin);
      // Neue Haltung: sanft anfahren, danach folgt die Hand der Bewegung enger
      const now = `${state.gesture ?? state.target?.replace(/\d/, '')}${state.item}${state.goat}${state.offer}`;
      if (now !== doing) { doing = now; since = 0; }
      since += dt;
      const ramp = Math.min(1, since / 0.6), rate = tap ? 26 : FAST.includes(state.gesture) || state.gesture?.startsWith('meme:') ? 15 : 1.5 + 11.5 * ramp * ramp;
      const list = goals(state), k = 1 - Math.exp(-rate * dt), sway = Math.min(1, state.speed / 4) * 0.02;
      arms.forEach((arm, i) => {
        const { side, wrist, fore, upper, shoulder, hand } = arm, g = list[i] ?? REST, step = Math.sin(state.stride * 2.5 + i * Math.PI) * sway;
        arm.p.lerp(at.set(side * g.p[0], g.p[1] + step + Math.sin(age * 1.6) * 0.003, g.p[2]), k);
        f.set(side * g.f[0], g.f[1], g.f[2]).normalize();
        n.set(side * g.n[0], g.n[1], g.n[2]);
        x.copy(n).addScaledVector(f, -f.dot(n)).normalize().multiplyScalar(side);
        y.copy(f).negate();
        arm.q.slerp(q.setFromRotationMatrix(m.makeBasis(x, y, z.crossVectors(x, y))), k);

        f.set(0, -1, 0).applyQuaternion(arm.q);
        dir.copy(arm.p).addScaledVector(f, -PALM).sub(shoulder);
        arm.stretch = dir.length() / (UPPER + LOWER);
        const d = Math.min(dir.length(), UPPER + LOWER - 0.01);
        dir.normalize();
        wrist.position.copy(shoulder).addScaledVector(dir, d);
        const a = (UPPER ** 2 - LOWER ** 2 + d * d) / (2 * d);
        out.set(side * 0.45, -1, 0.1).addScaledVector(dir, -dir.dot(out)).normalize();
        elbow.copy(shoulder).addScaledVector(dir, a).addScaledVector(out, Math.sqrt(Math.max(0, UPPER ** 2 - a * a)));
        wrist.quaternion.copy(arm.q);
        fore.position.copy(wrist.position);
        fore.quaternion.setFromUnitVectors(up, at.copy(elbow).sub(wrist.position).normalize());
        arm.bend = Math.PI - f.angleTo(at); // Knick im Handgelenk, bis etwa 70 Grad ist bequem
        upper.position.copy(elbow);
        upper.quaternion.setFromUnitVectors(up, at.copy(shoulder).sub(elbow).normalize());
        hand.userData.shape = g.shape;
        moveHand(hand, dt, age);
      });
    },
  };
}
