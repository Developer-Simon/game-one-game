// Die eigenen Hände in der Ich-Perspektive. Reine Anzeige, die Spielregeln wissen davon nichts.
import * as THREE from 'three';
import { makeHand, mat, mesh, moveHand } from './people.js';
import { metres } from './textures.js';

const REST = { p: [0.36, -0.52, -0.42], r: [0.3, 0.15, 0.5], shape: 'relaxed' };
const UP = [1.35, -1.45, 0]; // Handfläche nach vorn, Finger nach oben
const BUTTON = /^(cut|quieter|louder|beep|laugh|coffee|aim)/, WORK = /^(cam|fire)/;

export function createHands(camera) {
  const root = new THREE.Group();
  camera.add(root);
  const arms = [1, -1].map((side) => {
    const arm = new THREE.Group(), turn = new THREE.Group(), flip = new THREE.Group();
    arm.rotation.order = 'YXZ';
    turn.rotation.x = Math.PI / 2;
    flip.rotation.y = Math.PI;
    arm.add(turn); turn.add(flip); root.add(arm);
    arm.userData = { side, flip, p: new THREE.Vector3(side * 0.36, -0.8, -0.4), r: new THREE.Vector3(0.3, 0, 0) };
    return arm;
  });
  let look = '', tap = 0, age = 0;
  const dress = (shirt, skin) => {
    if (look === shirt + skin) return;
    look = shirt + skin;
    const cloth = mat(shirt, { tex: 'denim', bump: 0.6, roughness: 0.9 });
    for (const { userData: u } of arms) {
      u.flip.clear();
      u.hand = makeHand(-u.side, skin);
      u.flip.add(u.hand);
      mesh(new THREE.CapsuleGeometry(0.031, 0.08, 5, 14), mat(skin, { tex: 'skin', roughness: 0.6 }), 0, 0.03, 0, u.flip);
      mesh(metres(new THREE.CylinderGeometry(0.052, 0.041, 0.42, 20)), cloth, 0, 0.29, 0, u.flip);
      mesh(metres(new THREE.CylinderGeometry(0.044, 0.044, 0.03, 20)), cloth, 0, 0.09, 0, u.flip);
      if (u.side < 0) mesh(new THREE.TorusGeometry(0.036, 0.009, 8, 20), mat('#23211f'), 0, 0.055, 0, u.flip).rotation.x = Math.PI / 2;
    }
  };

  // Ziel je Hand: p Position vor dem Auge, r Neigung. Für die rechte Hand gedacht, links wird gespiegelt.
  function goals({ target = '', item, goat, gesture, k, hold }) {
    const wag = Math.sin(k * 11), both = (g) => [g, g], bump = (speed) => Math.sin(Math.min(1, k * speed) * Math.PI);
    if (gesture === 'wave') return [{ p: [0.27 + wag * 0.05, -0.1, -0.55], r: [UP[0], UP[1], wag * 0.35], shape: 'open' }];
    if (gesture === 'thumbs') return [{ p: [0.15, -0.17 + Math.sin(k * 7) * 0.015, -0.5], r: [0.15, 0.45, 0], shape: 'thumb' }];
    if (gesture === 'dance') return [1, -1].map((d) => { const b = Math.sin(k * 7.5) * d; return { p: [0.25, -0.22 + b * 0.12, -0.5], r: [0.7, 0.3, 0.2], shape: b > 0 ? 'point' : 'fist' }; });
    if (gesture === 'facepalm') return [{ p: [0.11, -0.13, -0.27], r: [1.2, 1.35, 0.35], shape: 'open' }];
    if (gesture === 'help') return [[k * 10.5, k * 7.3], [k * 8.7 + 2, k * 9.1 + 1.2]].map(([a, b]) => ({ p: [0.28 + Math.sin(a) * 0.06, -0.08, -0.55 + Math.sin(b) * 0.1], r: [UP[0] + Math.sin(b) * 0.25, UP[1], Math.sin(a) * 0.3], shape: 'open' }));
    if (gesture === 'offer') return [{ p: [0.18, -0.12, -0.5], r: UP, shape: 'open' }];
    if (gesture === 'five') return [{ p: [0.1, -0.1, -0.5 - bump(4) * 0.2], r: UP, shape: 'open' }];
    if (gesture === 'push') return both({ p: [0.16, -0.18, -0.45 - bump(3) * 0.25], r: UP, shape: 'open' });
    if (gesture === 'stumble') return both({ p: [0.36, -0.12, -0.5], r: [1, -0.6, 0], shape: 'open' });
    const press = Math.sin(Math.min(1, tap / 0.18) * Math.PI), jab = press * 0.13;
    if (item) return [
      { p: [0.29, -0.27 + (hold ? Math.sin(age * 30) * 0.008 : 0), -0.46], r: [0.2, 0.42, 0.15], shape: 'grip' },
      hold ? { p: [0.12, -0.3, -0.55], r: [0.2, 0.5, 0.2], shape: 'grip' } : REST,
    ];
    if (goat) return [{ p: [0.18, -0.3, -0.48], r: [0.1, 0.35, 0.3], shape: 'fist' }, { p: [0.12, -0.36, -0.38], r: [0.1, 0.4, 0.3], shape: 'fist' }];
    if (WORK.test(target)) { const w = hold ? age * 13 : 0; return both({ p: [0.14 + Math.sin(w) * 0.03, -0.17 + Math.cos(w) * 0.025, -0.55], r: [0.25, 0.4, 0.9 + Math.sin(w) * 0.4], shape: hold ? 'pinch' : 'open' }); }
    if (target === 'clap') return both({ p: [0.17 - press * 0.145, -0.2, -0.45], r: [0.55, 0.15, 0], shape: 'open' });
    if (/^cable/.test(target)) return [{ p: [0.13, -0.15, -0.5 - jab], r: [0.05, 0.25, 0.9], shape: 'pinch' }];
    if (BUTTON.test(target)) return [{ p: [0.15, -0.16, -0.46 - jab], r: [-0.15, 0.22, 1.25], shape: 'point' }];
    if (target === 'mate') return [{ p: [0.27, -0.26, -0.5], r: [1, -1, 0], shape: 'open' }];
    if (target) return [{ p: [0.18, -0.2, -0.48 - jab], r: [0.1, 0.25, 0.7], shape: press > 0 ? 'grip' : 'open' }];
    return [];
  }

  return {
    tap() { tap = 0.18; },
    update(state, dt) {
      root.visible = !!state;
      if (!state) return;
      age += dt;
      tap = Math.max(0, tap - dt);
      dress(state.shirt, state.skin);
      const list = goals(state), k = 1 - Math.exp(-(tap ? 34 : 15) * dt), sway = Math.min(1, state.speed / 4) * 0.03;
      arms.forEach((arm, i) => {
        const { side, p, r, hand } = arm.userData, g = list[i] ?? REST, step = Math.sin(state.stride * 2.5 + i * Math.PI) * sway;
        p.x += (side * g.p[0] - p.x) * k;
        p.y += (g.p[1] + step + Math.sin(age * 1.6) * 0.004 - p.y) * k;
        p.z += (g.p[2] - step - p.z) * k;
        r.x += (g.r[0] - r.x) * k;
        r.y += (side * g.r[1] - r.y) * k;
        r.z += (side * g.r[2] - r.z) * k;
        arm.position.copy(p);
        arm.rotation.set(r.x, r.y, r.z);
        hand.userData.shape = g.shape;
        moveHand(hand, dt, age);
      });
    },
  };
}
