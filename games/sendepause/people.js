// Figuren aus einfachen Formen. Alle schauen im Ruhezustand nach +z.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const cache = new Map();
const geo = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
export const mat = (color, options = {}) => geo(`m${color}${JSON.stringify(options)}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...options }));
export const mesh = (geometry, material, x = 0, y = 0, z = 0, parent) => {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  parent?.add(m);
  return m;
};
export const rbox = (w, h, d, r = 0.04) => geo(`b${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)));
const ball = (r) => geo(`s${r}`, () => new THREE.SphereGeometry(r, 20, 14));
const capsule = (r, l) => geo(`c${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 5, 12));
const halfBall = (r) => geo(`h${r}`, () => new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.52));

export function person({ shirt = '#445', pants = '#23283a', skin = '#eab38f', hair = '#3a2a20', headset, tie, bald, shadow = true } = {}) {
  const g = new THREE.Group();
  const limb = (x, y, r, l, color) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    g.add(pivot);
    mesh(capsule(r, l), mat(color), 0, -l / 2 - r * 0.6, 0, pivot);
    return pivot;
  };
  const legs = [limb(-0.12, 0.74, 0.09, 0.48, pants), limb(0.12, 0.74, 0.09, 0.48, pants)];
  const torso = mesh(capsule(0.225, 0.36), mat(shirt), 0, 1.02, 0, g);
  torso.scale.z = 0.8;
  const arms = [limb(-0.29, 1.27, 0.065, 0.42, shirt), limb(0.29, 1.27, 0.065, 0.42, shirt)];
  for (const a of arms) mesh(ball(0.075), mat(skin), 0, -0.55, 0, a);
  const head = new THREE.Group();
  head.position.set(0, 1.5, 0);
  g.add(head);
  mesh(ball(0.2), mat(skin), 0, 0.12, 0, head).scale.set(0.95, 1.08, 0.95);
  if (!bald) { const h = mesh(halfBall(0.218), mat(hair), 0, 0.15, -0.02, head); h.rotation.x = -0.35; }
  for (const x of [-0.07, 0.07]) mesh(ball(0.024), mat('#15151c', { roughness: 0.2 }), x, 0.14, 0.18, head);
  const nose = mesh(ball(0.032), mat(skin), 0, 0.09, 0.2, head);
  const mouth = mesh(ball(0.045), mat('#6b1f1f'), 0, 0.02, 0.172, head);
  mouth.scale.set(1, 0.3, 0.4);
  if (headset) {
    const band = mesh(geo('band', () => new THREE.TorusGeometry(0.215, 0.022, 8, 24, Math.PI)), mat('#15151c'), 0, 0.14, 0, head);
    band.castShadow = false;
    for (const x of [-0.2, 0.2]) mesh(ball(0.06), mat(headset, { emissive: headset, emissiveIntensity: 0.4 }), x, 0.12, 0, head);
  }
  if (tie) mesh(rbox(0.07, 0.3, 0.03), mat(tie), 0, 1.1, 0.185, g);
  if (shadow) g.traverse((o) => { o.castShadow = o.isMesh; });
  g.userData = { legs, arms, head, mouth, nose, torso, phase: 0 };
  return g;
}

export function walk(p, speed, dt) {
  const u = p.userData;
  u.phase += dt * speed * 3.2;
  const swing = Math.sin(u.phase) * Math.min(0.7, speed * 0.2);
  u.legs[0].rotation.x = swing;
  u.legs[1].rotation.x = -swing;
  u.arms[0].rotation.x = -swing;
  u.arms[1].rotation.x = swing;
}

// Emotes und Gesten. k läuft in Sekunden seit Beginn, vorher setzt walk() Arme und Beine
export function pose(p, kind, k) {
  const { arms, legs, head } = p.userData, [left, right] = arms;
  left.rotation.z = right.rotation.z = head.rotation.x = head.rotation.z = p.rotation.x = p.position.y = 0;
  p.rotation.order = 'YXZ';
  if (kind === 'wave') { right.rotation.x = -2.8; right.rotation.z = Math.sin(k * 11) * 0.45; }
  if (kind === 'thumbs') right.rotation.x = -1.6 + Math.sin(k * 7) * 0.12;
  if (kind === 'dance') {
    const b = k * 7.5;
    p.position.y = Math.abs(Math.sin(b)) * 0.13;
    left.rotation.x = -1.7 + Math.sin(b) * 1.1;
    right.rotation.x = -1.7 - Math.sin(b) * 1.1;
    legs[0].rotation.x = Math.max(0, Math.sin(b)) * -0.7;
    legs[1].rotation.x = Math.max(0, -Math.sin(b)) * -0.7;
    head.rotation.z = Math.sin(b) * 0.25;
  }
  if (kind === 'facepalm') { right.rotation.x = -2.45; right.rotation.z = -0.65; head.rotation.x = 0.3; head.rotation.z = Math.sin(k * 5) * 0.08; }
  if (kind === 'help') { left.rotation.x = right.rotation.x = -2.9; left.rotation.z = -0.3 - Math.sin(k * 14) * 0.4; right.rotation.z = 0.3 + Math.sin(k * 14) * 0.4; }
  if (kind === 'bow') { p.rotation.x = Math.sin(Math.min(1, k / 1.8) * Math.PI) * 0.6; right.rotation.x = -1; }
  if (kind === 'offer') { right.rotation.x = -2.5; right.rotation.z = Math.sin(k * 5) * 0.08; }
  if (kind === 'five') right.rotation.x = -2.6 + Math.min(1, k * 5) * 1.1;
  if (kind === 'push') left.rotation.x = right.rotation.x = -1.5;
  if (kind === 'stumble') { p.rotation.x = -Math.sin(k / 0.6 * Math.PI) * 0.35; left.rotation.x = right.rotation.x = -2.2; }
}

export function sit(p) {
  for (const l of p.userData.legs) l.rotation.x = -1.45;
  for (const a of p.userData.arms) a.rotation.x = -0.7;
}

// Dinge, die man tragen kann. Ursprung ist der Griff.
export function item(kind) {
  const g = new THREE.Group(), dark = mat('#151722', { roughness: 0.5 });
  if (kind === 'extinguisher') {
    mesh(capsule(0.1, 0.32), mat('#e0262e', { roughness: 0.25 }), 0, 0, 0, g);
    mesh(geo('neck', () => new THREE.CylinderGeometry(0.035, 0.035, 0.1)), dark, 0, 0.3, 0, g);
    mesh(rbox(0.05, 0.04, 0.2), dark, 0, 0.36, 0.03, g);
    mesh(geo('nozzle', () => new THREE.ConeGeometry(0.05, 0.16, 12)), dark, 0, 0.3, -0.17, g).rotation.x = Math.PI / 2;
  }
  if (kind === 'duck') {
    const y = mat('#ffcf2e', { roughness: 0.3 });
    mesh(ball(0.14), y, 0, 0, 0, g).scale.set(0.9, 0.75, 1.15);
    mesh(ball(0.09), y, 0, 0.14, -0.08, g);
    mesh(ball(0.04), mat('#ff7a1a'), 0, 0.13, -0.17, g).scale.set(1.2, 0.5, 1);
    for (const x of [-0.04, 0.04]) mesh(ball(0.015), dark, x, 0.17, -0.15, g);
  }
  if (kind === 'fish') {
    const b = mat('#4fa8d8', { roughness: 0.25, metalness: 0.3 });
    mesh(ball(0.12), b, 0, 0.02, 0, g).scale.set(1.7, 0.9, 0.5);
    const tail = mesh(geo('tail', () => new THREE.ConeGeometry(0.1, 0.16, 4)), b, 0.25, 0.02, 0, g);
    tail.rotation.z = Math.PI / 2;
    tail.scale.z = 0.35;
    mesh(ball(0.022), mat('#ffffff'), -0.13, 0.05, 0.05, g);
  }
  if (kind === 'crown') {
    const gold = mat('#ffc021', { roughness: 0.2, metalness: 0.75, emissive: '#5a3a00' });
    mesh(geo('ring', () => new THREE.CylinderGeometry(0.14, 0.13, 0.09, 24, 1, true)), new THREE.MeshStandardMaterial({ color: '#ffc021', roughness: 0.2, metalness: 0.75, emissive: '#5a3a00', side: THREE.DoubleSide }), 0, 0, 0, g);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; mesh(geo('spike', () => new THREE.ConeGeometry(0.04, 0.12, 8)), gold, Math.cos(a) * 0.13, 0.09, Math.sin(a) * 0.13, g); mesh(ball(0.02), mat('#ff3d5a'), Math.cos(a) * 0.13, 0.16, Math.sin(a) * 0.13, g); }
  }
  if (kind === 'pineapple') {
    mesh(ball(0.12), mat('#e09a2b', { roughness: 0.9 }), 0, 0, 0, g).scale.set(0.9, 1.25, 0.9);
    for (let i = 0; i < 7; i++) { const leaf = mesh(geo('leaf', () => new THREE.ConeGeometry(0.03, 0.18, 5)), mat('#3f9e4d'), Math.sin(i * 0.9) * 0.04, 0.21, Math.cos(i * 0.9) * 0.04, g); leaf.rotation.set(Math.cos(i * 0.9) * 0.45, 0, -Math.sin(i * 0.9) * 0.45); }
  }
  g.traverse((o) => { o.castShadow = o.isMesh; });
  return g;
}

export function goat() {
  const g = new THREE.Group(), white = mat('#f3ede0', { roughness: 0.95 }), horn = mat('#8d7b5f');
  mesh(rbox(0.42, 0.42, 0.85, 0.18), white, 0, 0.66, 0, g);
  const legs = [[-0.13, 0.28], [0.13, 0.28], [-0.13, -0.28], [0.13, -0.28]].map(([x, z]) => {
    const p = new THREE.Group();
    p.position.set(x, 0.52, z);
    g.add(p);
    mesh(capsule(0.05, 0.36), white, 0, -0.22, 0, p);
    mesh(rbox(0.1, 0.07, 0.12), mat('#3a332c'), 0, -0.46, 0.01, p);
    return p;
  });
  mesh(capsule(0.04, 0.1), white, 0, 0.86, -0.45, g).rotation.x = -0.7;
  const head = new THREE.Group();
  head.position.set(0, 0.95, 0.42);
  g.add(head);
  mesh(capsule(0.1, 0.22), white, 0, -0.06, 0, head).rotation.x = 0.5;
  mesh(rbox(0.21, 0.22, 0.36, 0.09), white, 0, 0.14, 0.16, head);
  mesh(rbox(0.15, 0.13, 0.14, 0.05), mat('#d9a9a0'), 0, 0.09, 0.35, head);
  for (const x of [-1, 1]) {
    mesh(ball(0.03), mat('#15151c'), x * 0.105, 0.19, 0.22, head);
    const h = mesh(geo('horn', () => new THREE.ConeGeometry(0.035, 0.28, 8)), horn, x * 0.06, 0.36, 0.05, head);
    h.rotation.x = -0.6;
    mesh(rbox(0.17, 0.04, 0.09, 0.02), white, x * 0.17, 0.2, 0.05, head).rotation.z = x * -0.4;
  }
  mesh(geo('beard', () => new THREE.ConeGeometry(0.05, 0.18, 8)), mat('#cfc6b2'), 0, -0.05, 0.3, head).rotation.x = Math.PI;
  g.traverse((o) => { o.castShadow = o.isMesh; });
  g.userData = { legs, head, phase: 0 };
  return g;
}
