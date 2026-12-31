// Figuren mit Gelenken bis in die Finger. Alle schauen im Ruhezustand nach +z.
// Drehrichtungen: Bein/Arm x negativ = nach vorn, Knie x positiv = beugen, Ellbogen x negativ = beugen.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { metres, surface } from '../../core/textures.js';

const cache = new Map();
const geo = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
// tex: Oberfläche aus textures.js, bump: Stärke der Struktur
export const mat = (color, { tex, bump = 1, ...options } = {}) => geo(`m${color}${tex}${bump}${JSON.stringify(options)}`, () => new THREE.MeshStandardMaterial({
  color, roughness: 0.7, ...(tex && { ...surface(tex), normalScale: new THREE.Vector2(bump, bump) }), ...options,
}));
export const mesh = (geometry, material, x = 0, y = 0, z = 0, parent) => {
  const m = new THREE.Mesh(material.normalMap ? metres(geometry) : geometry, material);
  m.position.set(x, y, z);
  parent?.add(m);
  return m;
};
export const rbox = (w, h, d, r = 0.04) => geo(`b${w},${h},${d},${r}`, () => metres(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2))));
const ball = (r) => geo(`s${r}`, () => metres(new THREE.SphereGeometry(r, 24, 16)));
const capsule = (r, l, n = 14) => geo(`c${r},${l},${n}`, () => metres(new THREE.CapsuleGeometry(r, l, 5, n)));
const halfBall = (r, part = 0.52) => geo(`h${r},${part}`, () => metres(new THREE.SphereGeometry(r, 28, 14, 0, Math.PI * 2, 0, Math.PI * part)));
const ring = (r, t, arc = Math.PI * 2) => geo(`r${r},${t},${arc}`, () => new THREE.TorusGeometry(r, t, 8, 24, arc));
const lathe = (key, points) => geo(`l${key}`, () => metres(new THREE.LatheGeometry(new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(22), 28)));

// Fasst feste Teile einer Gruppe je Material zu einem Mesh zusammen. Spart viele Zeichenaufrufe.
export function bake(group, keep = []) {
  const byMaterial = new Map();
  for (const m of group.children) if (m.isMesh && !m.children.length && !keep.includes(m) && !Array.isArray(m.material)) byMaterial.set(m.material, [...(byMaterial.get(m.material) ?? []), m]);
  for (const [material, list] of byMaterial) {
    if (list.length < 2) continue;
    const position = [], normal = [], uv = [], index = [], v = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const m of list) {
      m.updateMatrix();
      nm.getNormalMatrix(m.matrix);
      const g = m.geometry, start = position.length / 3, a = g.attributes;
      for (let i = 0; i < a.position.count; i++) {
        v.fromBufferAttribute(a.position, i).applyMatrix4(m.matrix); position.push(v.x, v.y, v.z);
        v.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize(); normal.push(v.x, v.y, v.z);
        uv.push(a.uv.getX(i), a.uv.getY(i));
      }
      if (g.index) for (const i of g.index.array) index.push(start + i); else for (let i = 0; i < a.position.count; i++) index.push(start + i);
      group.remove(m);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.userData.metres = true;
    const merged = new THREE.Mesh(g, material);
    merged.castShadow = list.some((m) => m.castShadow);
    merged.receiveShadow = list.some((m) => m.receiveShadow);
    group.add(merged);
  }
  return group;
}

// ---------- Hände ----------
// Zeigefinger bis kleiner Finger: [Grundgelenk, Mittelgelenk], dazu Daumen: [abspreizen, beugen]
const HANDS = {
  relaxed: [[0.25, 0.35], [0.32, 0.42], [0.4, 0.5], [0.48, 0.55], [0.65, 0.2]],
  flat: [[0.06, 0.08], [0.06, 0.08], [0.08, 0.1], [0.1, 0.12], [0.75, 0.05]],
  open: [[-0.05, 0.03], [-0.05, 0.03], [-0.05, 0.03], [-0.05, 0.03], [0.55, 0.05]],
  fist: [[1.45, 1.6], [1.5, 1.6], [1.5, 1.6], [1.5, 1.6], [0.45, 0.9]],
  thumb: [[1.45, 1.6], [1.5, 1.6], [1.5, 1.6], [1.5, 1.6], [1.6, -0.15]],
  point: [[0, 0.05], [1.4, 1.5], [1.5, 1.5], [1.5, 1.5], [0.45, 0.8]],
  grip: [[1, 1.1], [1.05, 1.15], [1.1, 1.2], [1.15, 1.2], [0.8, 0.6]],
  pinch: [[0.75, 0.75], [0.8, 0.8], [0.5, 0.5], [0.35, 0.4], [0.75, 0.45]],
  ok: [[0.9, 1.15], [0.02, 0.05], [0.08, 0.1], [0.18, 0.2], [0.95, 0.6]],
  three: [[0, 0.05], [0, 0.05], [0.02, 0.05], [1.5, 1.5], [0.6, 0.85]],
  two: [[0, 0.05], [0, 0.05], [1.5, 1.5], [1.5, 1.5], [0.45, 0.8]],
};
// Hängt nach unten, Handfläche zur Körpermitte, Daumen vorn. side: 1 = +x, -1 = -x
export function makeHand(side, skin, { simple } = {}) {
  const g = new THREE.Group(), m = skin.isMaterial ? skin : mat(skin, { tex: 'skin', roughness: 0.6 });
  g.userData = { side, fingers: [], shape: 'relaxed' };
  mesh(rbox(0.042, 0.088, 0.088, 0.02), m, 0, -0.045, 0, g);
  if (simple) {
    mesh(rbox(0.036, 0.075, 0.084, 0.018), m, -side * 0.006, -0.108, 0, g).rotation.z = -side * 0.25;
    mesh(capsule(0.014, 0.035, 8), m, 0, -0.05, 0.052, g).rotation.x = -0.6;
    return bake(g);
  }
  [[0.031, 0.043], [0.0105, 0.048], [-0.0105, 0.044], [-0.031, 0.034]].forEach(([z, l]) => {
    const a = new THREE.Group(), b = new THREE.Group();
    a.position.set(0, -0.088, z);
    b.position.y = -l;
    mesh(capsule(0.0118, l - 0.004, 8), m, 0, -l / 2, 0, a);
    mesh(capsule(0.0108, l * 0.72, 8), m, 0, -l * 0.4, 0, b);
    a.add(b); g.add(a);
    g.userData.fingers.push([a, b]);
  });
  const a = new THREE.Group(), b = new THREE.Group();
  a.position.set(-side * 0.008, -0.028, 0.036);
  b.position.y = -0.042;
  mesh(capsule(0.0145, 0.036, 8), m, 0, -0.02, 0, a);
  mesh(capsule(0.013, 0.026, 8), m, 0, -0.018, 0, b);
  a.add(b); g.add(a);
  g.userData.fingers.push([a, b]);
  moveHand(g, 1);
  return g;
}
export function moveHand(hand, dt, time = 0) {
  const { fingers, shape, side } = hand.userData, goal = HANDS[shape] ?? HANDS.relaxed, k = 1 - Math.exp(-10 * dt);
  fingers.forEach(([a, b], i) => {
    const idle = shape === 'relaxed' || shape === 'open' ? Math.sin(time * 1.3 + i * 0.8 + side) * 0.06 : 0, [p, q] = goal[i];
    if (i < 4) {
      a.rotation.z += (-side * (p + idle) - a.rotation.z) * k;
      a.rotation.x += ((shape === 'open' ? (i - 1.5) * 0.09 : 0) - a.rotation.x) * k;
      b.rotation.z += (-side * (q + idle) - b.rotation.z) * k;
    } else {
      a.rotation.x += (-p - idle - a.rotation.x) * k;
      a.rotation.z += (-side * (q > 0.3 ? 0.5 : 0.1) - a.rotation.z) * k;
      b.rotation.z += (-side * q - b.rotation.z) * k;
    }
  });
}

// ---------- Schuhe ----------
// Umriss von oben, Spitze nach vorn. Schuh und Sohle entstehen aus derselben Form.
const footprint = (inset) => {
  const w = 0.066 - inset, heel = 0.052 - inset, back = -0.082 + inset, front = 0.172 - inset, f = new THREE.Shape();
  f.moveTo(0, back);
  f.bezierCurveTo(heel * 0.9, back, heel, back + 0.03, heel, back + 0.06);
  f.bezierCurveTo(heel, 0.03, w, 0.05, w, 0.095);
  f.bezierCurveTo(w, front - 0.02, w * 0.6, front, 0, front);
  f.bezierCurveTo(-w * 0.6, front, -w, front - 0.02, -w, 0.095);
  f.bezierCurveTo(-w, 0.05, -heel, 0.03, -heel, back + 0.06);
  f.bezierCurveTo(-heel, back + 0.03, -heel * 0.9, back, 0, back);
  return f;
};
const shoeTop = () => geo('shoeTop', () => metres(new THREE.ExtrudeGeometry(footprint(0.02), { depth: 0.055, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 5, curveSegments: 10 }).rotateX(Math.PI / 2)));
const shoeSole = () => geo('shoeSole', () => metres(new THREE.ExtrudeGeometry(footprint(0), { depth: 0.022, bevelEnabled: false, curveSegments: 10 }).rotateX(Math.PI / 2)));

// ---------- Menschen ----------
export const SKINS = ['#f0bd99', '#e3a47c', '#c98659', '#9a5f3c', '#6f422b', '#f6cdb0'];
export const HAIRS = ['short', 'curly', 'bun', 'long', 'spiky'];
const UPPER = 0.27, LOWER = 0.33; // Schulter bis Ellbogen, Ellbogen bis Handmitte

function hairdo(head, style, color) {
  const m = mat(color, { tex: 'hair', roughness: 0.75 });
  const cap = mesh(halfBall(0.214, 0.5), m, 0, 0.145, -0.016, head);
  cap.rotation.x = -0.42; cap.scale.set(0.97, 1.05, 1);
  const tuft = (r, l, x, y, z, rx, rz) => mesh(capsule(r, l, 8), m, x, y, z, head).rotation.set(rx, 0, rz);
  if (style === 'short') for (let i = 0; i < 6; i++) tuft(0.036, 0.1, -0.11 + i * 0.045, 0.288 - Math.abs(i - 2) * 0.008, 0.112, 1.05, -0.75 + i * 0.05);
  if (style === 'spiky') for (let i = 0; i < 13; i++) { const a = i * 2.4, r = Math.sqrt(i / 13) * 0.15; const t = mesh(geo('spikeHair', () => metres(new THREE.ConeGeometry(0.045, 0.14, 7))), m, Math.sin(a) * r, 0.37 - r * 0.35, Math.cos(a) * r, head); t.rotation.set(Math.cos(a) * r * 4, 0, -Math.sin(a) * r * 4); }
  if (style === 'curly') for (let i = 0; i < 26; i++) { const a = i * 2.4, y = 1 - i / 26 * 0.92, r = Math.sqrt(1 - y * y), z = Math.cos(a) * r; if (z > 0.55 && y < 0.65) continue; mesh(ball(0.066), m, Math.sin(a) * r * 0.2, 0.15 + y * 0.2, z * 0.2 - 0.02, head); }
  if (style === 'bun') { mesh(ball(0.085), m, 0, 0.375, -0.1, head); for (const x of [-1, 1]) tuft(0.034, 0.13, x * 0.075, 0.295, 0.14, 0.9, x * 0.95); }
  if (style === 'long') { mesh(rbox(0.36, 0.36, 0.14, 0.07), m, 0, 0.04, -0.13, head); for (const x of [-1, 1]) { tuft(0.045, 0.22, x * 0.185, 0.06, -0.03, 0.05, x * 0.05); tuft(0.036, 0.13, x * 0.08, 0.3, 0.135, 0.95, x * 0.9); } }
}

export function person({ shirt = '#445', pants = '#23283a', skin = SKINS[0], hair = '#3a2a20', style = 'short', cloth = 'weave', jacket, headset, tie, bald, glasses, shadow = true, simple = false } = {}) {
  const g = new THREE.Group(), rig = new THREE.Group();
  g.add(rig);
  const top = mat(shirt, { tex: cloth, roughness: 0.88 }), trousers = mat(pants, { tex: 'denim', roughness: 0.9 }), shoe = mat('#23211f', { tex: 'leather', roughness: 0.45 }), sole = mat('#6f665b', { roughness: 0.9 }), flesh = mat(skin, { tex: 'skin', roughness: 0.58 });
  const joint = (x, y, z, parent) => { const p = new THREE.Group(); p.position.set(x, y, z); parent.add(p); return p; };

  const knees = [], feet = [], elbows = [], hands = [];
  const legs = [-1, 1].map((s) => {
    const hip = joint(s * 0.105, 0.8, 0, rig), knee = joint(0, -0.36, 0, hip), foot = joint(0, -0.36, 0, knee);
    mesh(capsule(0.097, 0.24), trousers, 0, -0.16, 0, hip);
    mesh(capsule(0.078, 0.24), trousers, 0, -0.15, 0, knee);
    mesh(geo('cuff', () => metres(new THREE.CylinderGeometry(0.082, 0.086, 0.05, 16))), trousers, 0, -0.3, 0, knee);
    mesh(shoeTop(), shoe, 0, -0.003, 0, foot);
    mesh(shoeSole(), sole, 0, -0.057, 0, foot);
    bake(knee);
    knees.push(knee); feet.push(foot);
    return hip;
  });
  // Alles über der Hüfte hängt an der Taille, damit sich der Oberkörper allein beugen kann
  const waist = joint(0, 0.84, 0, rig), upper = joint(0, -0.84, 0, waist), chest = joint(0, 0.8, 0, upper), hips = joint(0, 0.8, 0, rig);
  const torso = mesh(lathe('torso', [[0.001, -0.06], [0.15, -0.04], [0.205, 0.04], [0.2, 0.16], [0.218, 0.3], [0.232, 0.42], [0.2, 0.52], [0.1, 0.575], [0.07, 0.59]]), top, 0, 0, 0, chest);
  torso.scale.z = 0.78;
  mesh(lathe('pelvis', [[0.001, -0.09], [0.12, -0.08], [0.2, -0.02], [0.213, 0.05], [0.208, 0.075]]), trousers, 0, 0, 0, hips).scale.z = 0.8;
  const details = joint(0, 0, 0, chest);
  const belt = mesh(ring(0.207, 0.017), shoe, 0, 0.06, 0, hips); belt.rotation.x = Math.PI / 2; belt.scale.y = 0.8;
  mesh(rbox(0.05, 0.04, 0.02, 0.008), mat('#d9b24a', { metalness: 0.9, roughness: 0.25 }), 0, 0.06, 0.172, hips);
  mesh(geo('neck2', () => metres(new THREE.CylinderGeometry(0.068, 0.075, 0.13, 16))), flesh, 0, 0.62, 0, details);
  if (jacket || tie) {
    mesh(rbox(0.12, 0.33, 0.02, 0.01), mat('#f7f4ee', { tex: 'weave' }), 0, 0.37, 0.166, details).rotation.x = 0.02;
    for (const s of [-1, 1]) { const lapel = mesh(rbox(0.06, 0.32, 0.024, 0.01), top, s * 0.066, 0.36, 0.177, details); lapel.rotation.z = s * -0.15; const c = mesh(rbox(0.085, 0.045, 0.03, 0.01), mat('#f7f4ee', { tex: 'weave' }), s * 0.045, 0.575, 0.075, details); c.rotation.set(0.5, 0, s * 0.45); }
    mesh(rbox(0.055, 0.028, 0.012, 0.004), mat(tie ?? '#ffffff'), 0.13, 0.42, 0.166, details).rotation.y = 0.35;
  } else {
    const collar = mesh(ring(0.085, 0.022), top, 0, 0.572, 0.006, details); collar.rotation.x = Math.PI / 2 + 0.12;
    if (!simple) { const pocket = mesh(rbox(0.085, 0.09, 0.012, 0.006), top, 0.1, 0.36, 0.168, details); pocket.rotation.y = 0.32; mesh(capsule(0.006, 0.07, 6), mat('#2b6fd6'), 0.085, 0.4, 0.18, details); }
  }
  if (tie) {
    const silk = mat(tie, { tex: 'weave', bump: 0.4, roughness: 0.4 });
    mesh(rbox(0.05, 0.042, 0.035, 0.012), silk, 0, 0.545, 0.13, details);
    const t = mesh(rbox(0.066, 0.27, 0.018, 0.008), silk, 0, 0.39, 0.185, details); t.rotation.x = 0.03;
    mesh(rbox(0.05, 0.05, 0.016, 0.004), silk, 0, 0.255, 0.187, details).rotation.z = Math.PI / 4;
  }
  bake(details);

  const arms = [-1, 1].map((s) => {
    const shoulder = joint(s * 0.248, 1.29, 0, upper), elbow = joint(0, -UPPER, 0, shoulder), wrist = joint(0, -0.255, 0, elbow);
    mesh(ball(0.071), top, 0, 0, 0, shoulder);
    mesh(capsule(0.061, 0.2), top, 0, -0.14, 0, shoulder);
    mesh(capsule(0.056, 0.15), top, 0, -0.1, 0, elbow);
    mesh(geo('sleeve', () => metres(new THREE.CylinderGeometry(0.056, 0.06, 0.045, 16))), top, 0, -0.19, 0, elbow);
    mesh(capsule(0.034, 0.05), flesh, 0, -0.225, 0, elbow);
    if (s < 0 && !simple) { const w = mesh(ring(0.036, 0.009), shoe, 0, -0.228, 0, elbow); w.rotation.x = Math.PI / 2; mesh(rbox(0.016, 0.034, 0.034, 0.008), mat('#d9dde6', { metalness: 0.9, roughness: 0.2 }), -0.04, -0.228, 0, elbow); }
    bake(shoulder); bake(elbow);
    const hand = makeHand(s, flesh, { simple });
    hand.scale.setScalar(1.18); // Spielzeughände dürfen etwas größer sein
    wrist.add(hand);
    elbows.push(elbow); hands.push(hand);
    shoulder.userData.wrist = wrist;
    return shoulder;
  });

  // Kopf: Das erste Kind ist das Gesicht, dessen Farbe die Welt beim Moderator ändert
  const head = joint(0, 1.5, 0, upper);
  const face = mesh(ball(0.2), flesh, 0, 0.12, 0, head); face.scale.set(0.95, 1.08, 0.95);
  const nose = mesh(ball(0.032), flesh, 0, 0.09, 0.197, head); nose.scale.set(0.95, 0.9, 1);
  const extras = joint(0, 0, 0, head);
  for (const s of [-1, 1]) { const ear = mesh(ball(0.042), flesh, s * 0.19, 0.11, 0, extras); ear.scale.set(0.45, 1, 0.8); }
  const eyes = [], lids = [], brows = [];
  const white = mat('#ffffff', { roughness: 0.15 }), iris = mat(['#4a7bb0', '#5b3b22', '#4f7f4a'][(hair.length + hair.charCodeAt(2)) % 3], { roughness: 0.2 }), black = mat('#0c0c12', { roughness: 0.08 }), spark = geo('spark', () => new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  for (const s of [-1, 1]) {
    const eye = joint(s * 0.072, 0.145, 0.158, head);
    mesh(ball(0.036), white, 0, 0, 0, eye).scale.set(1, 1.12, 0.8);
    const look = joint(0, 0, 0, eye);
    mesh(ball(0.0255), iris, 0, 0, 0.0145, look).scale.z = 0.6;
    mesh(ball(0.0165), black, 0, 0, 0.0215, look).scale.z = 0.6;
    mesh(ball(0.005), spark, 0.008, 0.01, 0.0295, look);
    const lid = mesh(halfBall(0.0395, 0.5), flesh, 0, 0, 0, eye); lid.scale.set(1.02, 1.12, 0.86); lid.rotation.x = -0.42;
    const brow = mesh(capsule(0.0095, 0.05, 8), mat(bald ? '#5a4030' : hair, { roughness: 0.9 }), s * 0.074, 0.212, 0.178, head); brow.rotation.set(0, 0, Math.PI / 2 - s * 0.12);
    eyes.push(look); lids.push(lid); brows.push(brow);
  }
  const mouth = joint(0, 0.024, 0.168, head);
  mesh(ball(0.05), mat('#5a1620', { roughness: 0.35 }), 0, 0, 0, mouth).scale.set(1, 0.75, 0.38);
  mesh(rbox(0.056, 0.014, 0.012, 0.005), white, 0, 0.02, 0.015, mouth);
  const tongue = mesh(ball(0.026), mat('#d9606e', { roughness: 0.4 }), 0, -0.02, 0.008, mouth); tongue.scale.set(1, 0.5, 0.5);
  mouth.scale.y = 0.2;
  const smile = mesh(ring(0.062, 0.0065, Math.PI * 0.62), mat('#8c3a35', { roughness: 0.6 }), 0, 0.082, 0.172, head); smile.rotation.set(0.12, 0, Math.PI * 1.19);
  if (!simple) for (const s of [-1, 1]) { const cheek = mesh(ball(0.034), mat('#e8776f', { transparent: true, opacity: 0.32, depthWrite: false }), s * 0.118, 0.066, 0.139, head); cheek.scale.set(1, 0.75, 0.3); cheek.rotation.y = s * 0.7; }
  if (!bald) hairdo(extras, style, hair);
  if (glasses) { const m = mat('#22242e', { roughness: 0.25 }); for (const s of [-1, 1]) { mesh(ring(0.05, 0.007), m, s * 0.074, 0.145, 0.196, extras); mesh(rbox(0.008, 0.01, 0.19, 0.003), m, s * 0.15, 0.155, 0.1, extras).rotation.y = s * -0.45; } mesh(rbox(0.05, 0.009, 0.009, 0.003), m, 0, 0.15, 0.2, extras); }
  if (headset) {
    const pad = mat('#15151c', { tex: 'leather', roughness: 0.5 }), shell = mat(headset, { emissive: headset, emissiveIntensity: 0.25, roughness: 0.35 });
    mesh(geo('band2', () => metres(new THREE.TorusGeometry(0.232, 0.02, 8, 28, Math.PI))), pad, 0, 0.14, -0.01, extras);
    for (const s of [-1, 1]) { const c = mesh(geo('cup', () => new THREE.CylinderGeometry(0.062, 0.062, 0.04, 24)), shell, s * 0.222, 0.115, -0.005, extras); c.rotation.z = Math.PI / 2; mesh(ball(0.06), pad, s * 0.2, 0.115, -0.005, extras).scale.x = 0.45; }
    // Der Bügel fängt in der Ohrmuschel an und hört im Puschel auf
    const bow = [[0.226, 0.09, 0.02], [0.222, 0.045, 0.09], [0.185, 0.008, 0.165], [0.115, -0.008, 0.215]].map((p) => new THREE.Vector3(...p)), tip = bow.at(-1);
    mesh(geo('boom', () => metres(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bow), 20, 0.0065, 8))), pad, 0, 0, 0, extras);
    mesh(ball(0.024), pad, tip.x, tip.y, tip.z, extras);
  }
  bake(extras); bake(head, [face, nose, smile, ...brows]);
  if (shadow) g.traverse((o) => { if (o.isMesh) o.castShadow = !o.material.transparent; });
  g.traverse((o) => { if (o.isMesh) o.receiveShadow = shadow; });
  g.userData = { rig, waist, chest, legs, knees, feet, arms, elbows, hands, wrists: arms.map((a) => a.userData.wrist), head, face, mouth, nose, torso, eyes, lids, brows, smile, phase: 0, seed: Math.random() * 100, sleepy: 0, mood: 0 };
  walk(g, 0, 0);
  return g;
}

const FACES = {
  disgust: { brows: [[-0.55, -0.012], [0.1, 0.028]], lids: 0.5, nose: 0.018 },
  concern: { brows: [[0.45, 0.02], [0.45, 0.02]], lids: 0.12 },
  angry: { brows: [[-0.6, -0.012], [-0.6, -0.012]], lids: 0.2 },
  sad: { brows: [[0.55, 0.008], [0.55, 0.008]], lids: 0.45 },
  wow: { brows: [[0.15, 0.034], [0.15, 0.034]], lids: 0 },
};

// Atmen, Blinzeln, Blicke, Finger. mood: -1 wütend bis 1 fröhlich, sleepy: 0 wach bis 1 schläft
export function life(p, time, dt) {
  const u = p.userData, t = time + u.seed, beat = t % 3.7;
  const blink = beat < 0.15 ? Math.sin(beat / 0.15 * Math.PI) : 0, shut = Math.max(blink, u.sleepy);
  for (const l of u.lids) l.rotation.x = -0.42 + shut * 1.22;
  const gaze = Math.floor(t / 1.9), gx = Math.sin(gaze * 12.9) * 0.3, gy = Math.cos(gaze * 7.1) * 0.13, k = 1 - Math.exp(-22 * dt);
  for (const e of u.eyes) { e.rotation.y += (gx - e.rotation.y) * k; e.rotation.x += (gy - e.rotation.x) * k; }
  // face überschreibt die Stimmung: je Braue [Neigung (+ besorgt, - wütend), Höhe], dazu Lider und Nase
  const face = FACES[u.face];
  u.brows.forEach((b, i) => {
    const s = i ? 1 : -1, [tilt, lift] = face?.brows[i] ?? [Math.min(0, u.mood) * 0.5, u.mood * 0.012];
    b.rotation.z = Math.PI / 2 - s * (0.12 + tilt);
    b.position.y = 0.212 + lift + Math.sin(t * 0.7) * 0.003;
  });
  if (face) for (const l of u.lids) l.rotation.x = -0.42 + Math.max(blink, face.lids) * 1.22;
  u.nose.position.y = 0.09 + (face?.nose ?? 0);
  u.smile.visible = !face && u.mouth.scale.y < 0.32 && u.mood >= 0;
  u.mouth.visible = !u.smile.visible;
  const breath = Math.sin(t * 1.7) * 0.012;
  u.torso.scale.set(1 + breath, 1, 0.78 + breath);
  for (const h of u.hands) moveHand(h, dt, t);
}

export function walk(p, speed, dt) {
  const u = p.userData;
  u.phase += dt * speed * 3.2;
  const size = Math.min(0.72, speed * 0.21), s = Math.sin(u.phase), c = Math.cos(u.phase);
  [1, -1].forEach((d, i) => {
    u.legs[i].rotation.set(s * d * size, 0, 0);
    u.knees[i].rotation.x = 0.04 + Math.max(0, -c * d) * size * 1.7;
    u.feet[i].rotation.x = -(u.legs[i].rotation.x + u.knees[i].rotation.x) * 0.55;
    const side = i ? 1 : -1;
    u.arms[i].rotation.set(-s * d * size * 0.85, 0, side * 0.09);
    u.arms[i].position.y = 1.29;
    u.elbows[i].rotation.set(-0.22 - size * 0.9 + s * d * size * 0.25, 0, 0);
    u.wrists[i].rotation.set(0, 0, 0);
    u.hands[i].userData.shape = 'relaxed';
  });
  u.rig.position.set(0, Math.abs(c) * size * 0.05, 0);
  u.rig.rotation.set(size * 0.1, s * size * 0.12, 0);
  u.waist.rotation.set(0, 0, 0);
}

// Wer steht, steht nicht still: Gewicht von einem Bein aufs andere, kleine Drehungen, ab und zu ein Blick zur Seite.
// Nach walk() und pose() aufrufen. k: 1 im Stand, 0 beim Laufen
const GLANCES = [0, 0.3, 0, -0.26, 0, 0, 0.14, -0.12];
export function idle(p, time, k) {
  const u = p.userData, t = time + u.seed, shift = Math.tanh(Math.sin(t * 0.6) * 2.2) * k, way = shift * 0.032;
  u.rig.position.x = way;
  u.legs.forEach((l, i) => { // die Füße bleiben, wo sie sind, das freie Knie gibt nach
    const loose = Math.max(0, i ? -shift : shift) * 0.13;
    l.rotation.z -= way / 0.8; l.rotation.x -= loose; u.knees[i].rotation.x += loose * 2; u.feet[i].rotation.x -= loose;
  });
  u.waist.rotation.set(Math.sin(t * 0.9) * 0.014 * k, Math.sin(t * 0.37) * 0.07 * k, shift * 0.035);
  [0, 1].forEach((i) => { const side = i ? 1 : -1; u.arms[i].rotation.x += Math.sin(t * 0.83 + i * 1.9) * 0.05 * k; u.arms[i].rotation.z += side * (0.02 + Math.sin(t * 0.7 + i) * 0.02) * k; u.elbows[i].rotation.x -= (0.07 + Math.sin(t * 0.53 + i * 2.4) * 0.07) * k; });
  u.head.rotation.y = GLANCES[Math.floor(t / 2.6) % GLANCES.length] * k;
  u.head.rotation.x += Math.sin(t * 0.47) * 0.03 * k;
}

// Führt die Hand zu einem Punkt (im Maß der Figur). Rechnet Schulter und Ellbogen aus.
// fingers und palm legen fest, wohin die Finger und die Handfläche zeigen. Ohne sie folgt die Hand dem Unterarm.
const A = new THREE.Matrix4(), B = new THREE.Matrix4(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), e3 = new THREE.Vector3(), w1 = new THREE.Vector3(), w2 = new THREE.Vector3(), w3 = new THREE.Vector3(), aim = new THREE.Vector3(), turned = new THREE.Quaternion();
export function reach(p, i, x, y, z, { shape = 'relaxed', twist = 0, out = 0.6, fingers, palm } = {}) {
  const u = p.userData, shoulder = u.arms[i], elbow = u.elbows[i], side = i ? 1 : -1;
  const lower = fingers ? 0.255 : LOWER;
  w1.set(x, y, z);
  if (fingers) w1.addScaledVector(aim.set(...fingers).normalize(), -0.1); // bis zum Handgelenk statt bis zur Handmitte
  w1.sub(shoulder.position);
  const d = Math.min(UPPER + lower - 0.012, Math.max(0.14, w1.length())), bend = Math.PI - Math.acos((UPPER ** 2 + lower ** 2 - d * d) / (2 * UPPER * lower));
  w1.normalize();
  e1.set(0, -UPPER - lower * Math.cos(bend), lower * Math.sin(bend)).normalize();
  e2.set(0, -1, 0).addScaledVector(e1, e1.y).normalize();
  w2.set(side * out, -1, -0.35); w2.addScaledVector(w1, -w2.dot(w1)).normalize();
  A.makeBasis(e1, e2, e3.crossVectors(e1, e2));
  B.makeBasis(w1, w2, w3.crossVectors(w1, w2));
  shoulder.quaternion.setFromRotationMatrix(B.multiply(A.transpose()));
  elbow.rotation.set(-bend, 0, 0);
  if (fingers) {
    e2.copy(aim).negate();
    e1.set(...palm).addScaledVector(aim, -aim.dot(e1)).normalize().multiplyScalar(-side);
    turned.setFromRotationMatrix(B.makeBasis(e1, e2, e3.crossVectors(e1, e2)));
    u.wrists[i].quaternion.copy(shoulder.quaternion).multiply(elbow.quaternion).invert().multiply(turned);
  } else u.wrists[i].rotation.set(0, side * twist, 0);
  u.hands[i].userData.shape = shape;
}

// Emotes und Gesten. k läuft in Sekunden seit Beginn, vorher setzt walk() Arme und Beine
const FRONT = [0, 0, 1], UPWARD = [0, 1, 0];
export function pose(p, kind, k) {
  const u = p.userData, { head, rig, legs, knees, hands, elbows } = u, wag = Math.sin(k * 11);
  head.rotation.x = head.rotation.z = p.rotation.x = p.position.y = 0;
  u.mood = 0;
  u.face = null;
  p.rotation.order = 'YXZ';
  if (kind === 'wave') { reach(p, 1, 0.45 + wag * 0.07, 1.74, 0.16, { shape: 'open', out: 1.5, fingers: [0.1 + wag * 0.45, 1, 0], palm: FRONT }); head.rotation.z = -0.1; u.mood = 1; }
  if (kind === 'thumbs') { reach(p, 1, 0.2, 1.3 + Math.sin(k * 7) * 0.025, 0.42, { shape: 'thumb', fingers: [-0.35, 0, 1], palm: [-1, 0, -0.35] }); head.rotation.x = Math.sin(k * 7) * 0.07; u.mood = 1; }
  if (kind === 'dance') {
    const b = k * 7.5, s = Math.sin(b);
    p.position.y = Math.abs(s) * 0.09;
    reach(p, 0, -0.34, 1.35 + s * 0.35, 0.3, { shape: s > 0 ? 'point' : 'fist' });
    reach(p, 1, 0.34, 1.35 - s * 0.35, 0.3, { shape: s < 0 ? 'point' : 'fist' });
    [s, -s].forEach((v, i) => { legs[i].rotation.x = Math.max(0, v) * -0.8; knees[i].rotation.x = 0.1 + Math.max(0, v) * 1.2; });
    rig.rotation.z = Math.sin(b / 2) * 0.12; rig.rotation.y = Math.sin(b / 2) * 0.4;
    head.rotation.z = s * 0.2; u.mood = 1;
  }
  if (kind) head.rotation.y = 0;
  if (kind === 'facepalm') { // nach einem Moment resigniertes Kopfschütteln, die Hand geht mit
    const t = Math.min(1, Math.max(0, (k - 0.5) / 1.6)), no = Math.sin(t * Math.PI * 4) * Math.sin(t * Math.PI) * 0.14;
    reach(p, 1, 0.015 + no * 0.2, 1.59, 0.262, { shape: 'flat', out: 1.1, fingers: [-0.55, 0.8, 0.23], palm: [0, 0.27, -1] }); head.rotation.x = 0.28; head.rotation.y = no; u.mood = -0.6;
  }
  if (kind === 'help') { // beide Arme rudern in eigenem Takt, seitlich und vor und zurück
    [[k * 10.5, k * 7.3], [k * 8.7 + 2, k * 9.1 + 1.2]].forEach(([a, b], i) => {
      const side = i ? 1 : -1, x = Math.sin(a), z = Math.sin(b);
      reach(p, i, side * (0.43 + x * 0.07), 1.76 - Math.abs(z) * 0.04, 0.12 + z * 0.17, { shape: 'open', out: 1.8, fingers: [side * (0.15 + x * 0.3), 1, z * 0.4], palm: FRONT });
    });
    head.rotation.z = Math.sin(k * 6) * 0.08; u.mood = -0.7;
  }
  if (kind === 'bow') { // nur der Oberkörper beugt sich, die Beine bleiben stehen
    const b = Math.sin(Math.min(1, k / 1.8) * Math.PI);
    u.waist.rotation.x = b * 0.95; head.rotation.x = b * 0.25;
    reach(p, 1, 0, 1.12, 0.215, { shape: 'flat', fingers: [-1, 0.1, 0], palm: [0, 0, -1] });
    reach(p, 0, -0.1, 1.02, -0.22, { shape: 'relaxed', out: 1.6 });
    u.mood = 1;
  }
  if (kind === 'offer') { reach(p, 1, 0.3 + Math.sin(k * 5) * 0.03, 1.74, 0.28, { shape: 'open', out: 1.2, fingers: UPWARD, palm: FRONT }); u.mood = 1; }
  if (kind === 'five') { const q = Math.min(1, k * 5); reach(p, 1, 0.22, 1.7 - q * 0.12, 0.2 + q * 0.27, { shape: 'open', out: 1.2, fingers: UPWARD, palm: FRONT }); u.mood = 1; }
  if (kind === 'toss') { // von unten geworfen, der Oberkörper geht mit
    const q = Math.min(1, k / 0.28), b = Math.sin(Math.min(1, k / 0.6) * Math.PI);
    reach(p, 1, 0.22 - q * 0.04, 0.82 + q * 0.75, 0.05 + q * 0.42, { shape: 'open', fingers: [0, -0.4 + q * 1.4, 1], palm: [0, 1, 0.3] });
    rig.rotation.y = 0.25 - b * 0.45; head.rotation.x = -b * 0.12; u.mood = 1;
  }
  if (kind === 'push') for (const i of [0, 1]) reach(p, i, (i ? 1 : -1) * 0.16, 1.36, 0.46, { shape: 'open', fingers: UPWARD, palm: FRONT });
  if (kind === 'laughing') { // hält sich den Bauch und schüttelt sich
    const s = Math.abs(Math.sin(k * 13));
    for (const i of [0, 1]) reach(p, i, (i ? 1 : -1) * 0.09, 1.02 + s * 0.02, 0.24, { shape: 'flat', fingers: [i ? -1 : 1, 0, 0], palm: [0, 0, -1] });
    u.waist.rotation.x = 0.12 + s * 0.16; head.rotation.x = -0.3 + s * 0.14; head.rotation.z = Math.sin(k * 3) * 0.14; u.mood = 1;
  }
  if (kind === 'slapped') { // der Kopf fliegt zur Seite, dann die Hand an die Wange
    const hit = Math.max(0, 1 - k * 2.5), hold = Math.min(1, Math.max(0, (k - 0.25) * 5));
    head.rotation.y = hit * 1.1; head.rotation.z = -hit * 0.35; u.waist.rotation.z = -hit * 0.2;
    if (hold) reach(p, 0, -0.17, 1.55, 0.17, { shape: 'flat', fingers: [0.2, 1, 0], palm: [1, 0, -0.3] });
    u.face = 'wow'; u.mood = -0.4;
  }
  if (kind === 'stumble') { p.rotation.x = -Math.sin(k / 0.6 * Math.PI) * 0.35; for (const i of [0, 1]) reach(p, i, (i ? 1 : -1) * 0.5, 1.6 + Math.sin(k * 25 + i * 3) * 0.12, 0.25, { shape: 'open' }); u.mood = -1; }
}

// Macht aus harten Haltungswechseln weiche Bewegungen. Nach walk/pose/reach aufrufen, wenn die jedes Bild alles neu setzen.
// Ändert sich key, fährt die Figur sanft in die neue Haltung und folgt ihr danach enger. quick: für schnelle Gesten
export function settle(p, dt, key = '', quick = false) {
  const u = p.userData, joints = [...u.arms, ...u.elbows, ...u.wrists, ...u.legs, ...u.knees, u.head, u.rig, u.waist];
  if (key !== u.key) { u.key = key; u.since = 0; }
  u.since += dt;
  const ramp = Math.min(1, u.since / 0.7), k = 1 - Math.exp(-(quick ? 15 : 1 + 12 * ramp * ramp) * dt);
  u.last ??= joints.map((j) => j.quaternion.clone());
  joints.forEach((j, i) => { u.last[i].slerp(j.quaternion, k); j.quaternion.copy(u.last[i]); });
}

export function sit(p) {
  const u = p.userData;
  u.legs.forEach((l, i) => { l.rotation.set(-1.45, (i ? 1 : -1) * 0.12, 0); });
  for (const k of u.knees) k.rotation.x = 1.4;
  for (const f of u.feet) f.rotation.x = 0;
  [0, 1].forEach((i) => reach(p, i, (i ? 1 : -1) * 0.13, 0.98, 0.3, { out: 0.9 }));
}

// Dinge, die man tragen kann. Ursprung ist der Griff.
// Aufdruck, einmal rundherum doppelt, damit ihn auch der Träger lesen kann
function extinguisherPrint() {
  const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 384 }), x = c.getContext('2d');
  x.fillStyle = '#fbf7ec'; x.fillRect(0, 0, 1024, 384); x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const m of [256, 768]) {
    x.fillStyle = '#e0262e'; x.fillRect(m - 256, 0, 512, 96); x.fillStyle = '#ffffff'; x.font = '900 56px system-ui, sans-serif'; x.fillText('LÖSCHT ALLES', m, 52, 300);
    x.fillStyle = '#15161d'; x.font = '800 48px system-ui, sans-serif'; x.fillText('außer Durst', m, 150, 300);
    x.font = '600 34px system-ui, sans-serif'; ['Nicht auf den', 'Moderator richten.', '(Nur im Notfall.)'].forEach((l, i) => x.fillText(l, m, 222 + i * 50, 300));
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.6 });
}
export function item(kind) {
  const g = new THREE.Group(), dark = mat('#151722', { roughness: 0.5 });
  if (kind === 'extinguisher') {
    mesh(capsule(0.1, 0.32), mat('#e0262e', { roughness: 0.25 }), 0, 0, 0, g);
    mesh(geo('neck', () => new THREE.CylinderGeometry(0.035, 0.035, 0.1)), dark, 0, 0.3, 0, g);
    mesh(rbox(0.05, 0.04, 0.2), dark, 0, 0.36, 0.03, g);
    mesh(geo('gauge', () => new THREE.CylinderGeometry(0.024, 0.024, 0.02, 16)), mat('#f4f1ea'), -0.045, 0.32, 0, g).rotation.z = Math.PI / 2;
    // Der Schlauch: aus dem Ventil, in einer Schlaufe vorn herunter und in den Trichter
    mesh(geo('hose', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.02, 0.34, -0.01], [0.075, 0.31, -0.09], [0.06, 0.13, -0.145], [0, 0.03, -0.14], [-0.06, 0.12, -0.145], [-0.055, 0.25, -0.13], [0, 0.3, -0.1]].map((q) => new THREE.Vector3(...q))), 40, 0.014, 10)), dark, 0, 0, 0, g);
    mesh(geo('extLabel', () => new THREE.CylinderGeometry(0.1015, 0.1015, 0.24, 28, 1, true)), geo('extPrint', extinguisherPrint), 0, 0.01, 0, g);
    mesh(geo('nozzle', () => new THREE.ConeGeometry(0.05, 0.16, 12)), dark, 0, 0.3, -0.17, g).rotation.x = Math.PI / 2;
  }
  if (kind === 'mic') { // Mikro des Außenreporters
    mesh(geo('micGrip', () => new THREE.CylinderGeometry(0.02, 0.016, 0.2, 16)), dark, 0, 0, 0, g);
    mesh(geo('micCube', () => new THREE.BoxGeometry(0.075, 0.075, 0.075)), mat('#d42a78', { roughness: 0.4 }), 0, 0.1, 0, g);
    mesh(ball(0.05), mat('#2b2e3a', { tex: 'foam', roughness: 1 }), 0, 0.18, 0, g).scale.y = 1.25;
  }
  if (kind === 'cam') { // Kamera 4 auf der Schulter
    mesh(rbox(0.26, 0.28, 0.52, 0.05), mat('#565e7c', { tex: 'leather', bump: 0.6, roughness: 0.42 }), 0.1, 0.56, -0.3, g);
    mesh(geo('camLens', () => new THREE.CylinderGeometry(0.1, 0.09, 0.24, 20)), dark, 0.1, 0.56, 0.05, g).rotation.x = Math.PI / 2;
    mesh(rbox(0.05, 0.05, 0.26, 0.02), dark, 0.1, 0.74, -0.28, g);
    mesh(ball(0.035), mat('#ff2a3a', { emissive: '#ff2a3a' }), 0.1, 0.79, -0.12, g);
  }
  if (kind === 'can') { // Gießkanne
    const tin = mat('#3fa36b', { tex: 'metal', roughness: 0.35, metalness: 0.4 });
    mesh(geo('canBody', () => new THREE.CylinderGeometry(0.1, 0.12, 0.2, 24)), tin, 0, 0, 0, g);
    const spout = mesh(geo('canSpout', () => new THREE.CylinderGeometry(0.016, 0.026, 0.3, 12)), tin, 0, 0.06, -0.2, g);
    spout.rotation.x = -0.95;
    mesh(geo('canRose', () => new THREE.CylinderGeometry(0.05, 0.02, 0.05, 16)), tin, 0, 0.15, -0.33, g).rotation.x = -0.95;
    mesh(geo('canHandle', () => new THREE.TorusGeometry(0.09, 0.012, 8, 20, Math.PI)), dark, 0, 0.09, 0.02, g).rotation.y = Math.PI / 2;
  }
  if (kind === 'bucket') { // Eimer mit Papierschnipseln
    mesh(geo('pail', () => new THREE.CylinderGeometry(0.13, 0.1, 0.2, 24)), mat('#e8584a', { roughness: 0.4 }), 0, 0, 0, g);
    mesh(geo('pailTop', () => new THREE.SphereGeometry(0.12, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)), mat('#ffffff', { tex: 'card', roughness: 1 }), 0, 0.09, 0, g).scale.y = 0.45;
    mesh(geo('pailHandle', () => new THREE.TorusGeometry(0.13, 0.008, 8, 20, Math.PI)), dark, 0, 0.1, 0, g);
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
    mesh(ball(0.12), mat('#e09a2b', { tex: 'knit', bump: 2.5, roughness: 0.85 }), 0, 0, 0, g).scale.set(0.9, 1.25, 0.9);
    for (let i = 0; i < 7; i++) { const leaf = mesh(geo('leaf', () => new THREE.ConeGeometry(0.03, 0.18, 5)), mat('#3f9e4d'), Math.sin(i * 0.9) * 0.04, 0.21, Math.cos(i * 0.9) * 0.04, g); leaf.rotation.set(Math.cos(i * 0.9) * 0.45, 0, -Math.sin(i * 0.9) * 0.45); }
  }
  bake(g);
  g.traverse((o) => { o.castShadow = o.isMesh; });
  return g;
}

export function goat() {
  const g = new THREE.Group(), white = mat('#f6f0e4', { tex: 'fur', bump: 1.4, roughness: 0.95 }), horn = mat('#8d7b5f', { tex: 'knit', bump: 1.5 }), hoof = mat('#3a332c', { tex: 'leather' });
  const joint = (x, y, z, parent) => { const p = new THREE.Group(); p.position.set(x, y, z); parent.add(p); return p; };
  const body = joint(0, 0, 0, g);
  mesh(capsule(0.21, 0.42, 22), white, 0, 0.68, 0, body).rotation.x = Math.PI / 2;
  mesh(ball(0.22), white, 0, 0.66, -0.2, body).scale.set(1, 1.02, 1);
  for (let i = 0; i < 22; i++) { const a = i * 2.4; mesh(ball(0.052), white, Math.sin(a) * 0.178, 0.67 + Math.cos(a) * 0.17, -0.3 + i / 22 * 0.58, body); } // Zotteln
  mesh(capsule(0.09, 0.2), white, 0, 0.84, 0.36, body).rotation.x = 0.55;
  const collar = mesh(ring(0.125, 0.018), mat('#d42a3c', { tex: 'leather', roughness: 0.5 }), 0, 0.87, 0.385, body); collar.rotation.x = Math.PI / 2 + 0.55;
  mesh(ball(0.035), mat('#ffc83a', { metalness: 0.8, roughness: 0.25 }), 0, 0.8, 0.5, body);
  bake(body);
  const knees = [];
  const legs = [[-0.12, 0.25], [0.12, 0.25], [-0.12, -0.27], [0.12, -0.27]].map(([x, z]) => {
    const p = joint(x, 0.54, z, g), k = joint(0, -0.25, 0, p);
    mesh(capsule(0.062, 0.16), white, 0, -0.1, 0, p);
    mesh(capsule(0.04, 0.17), white, 0, -0.1, 0, k);
    for (const s of [-1, 1]) mesh(rbox(0.042, 0.07, 0.1, 0.018), hoof, s * 0.023, -0.25, 0.012, k);
    bake(k); knees.push(k);
    return p;
  });
  const tail = joint(0, 0.8, -0.4, g);
  mesh(capsule(0.042, 0.1), white, 0, 0.05, -0.03, tail).rotation.x = -0.6;
  const head = joint(0, 0.95, 0.42, g);
  mesh(rbox(0.2, 0.22, 0.27, 0.09), white, 0, 0.14, 0.1, head);
  mesh(rbox(0.145, 0.12, 0.24, 0.055), white, 0, 0.115, 0.27, head);
  for (const x of [-1, 1]) {
    mesh(ball(0.036), mat('#d9a93a', { roughness: 0.45 }), x * 0.09, 0.19, 0.18, head);
    mesh(rbox(0.012, 0.012, 0.042, 0.005), mat('#0c0c12', { roughness: 0.1 }), x * 0.122, 0.19, 0.186, head);
    mesh(ball(0.012), mat('#8a5a55'), x * 0.03, 0.14, 0.388, head);
    const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0.015, 0.12, -0.04], [0.05, 0.2, -0.13], [0.09, 0.22, -0.23]].map(([a, b, c]) => new THREE.Vector3(a * x, b, c)));
    mesh(geo(`goatHorn${x}`, () => metres(new THREE.TubeGeometry(curve, 14, 0.026, 9))), horn, x * 0.055, 0.23, 0.05, head);
    const ear = mesh(ball(0.07), white, x * 0.16, 0.19, 0.03, head); ear.scale.set(1.35, 0.35, 0.65); ear.rotation.z = x * -0.45;
  }
  bake(head);
  const jaw = joint(0, 0.08, 0.16, head);
  mesh(rbox(0.12, 0.05, 0.22, 0.024), mat('#e3b3a8', { tex: 'skin' }), 0, -0.02, 0.1, jaw);
  for (let i = 0; i < 4; i++) mesh(geo('beard2', () => metres(new THREE.ConeGeometry(0.03, 0.17, 7))), white, (i % 2 - 0.5) * 0.045, -0.11, 0.1 + Math.floor(i / 2) * 0.05, jaw).rotation.x = Math.PI;
  bake(jaw);
  g.traverse((o) => { o.castShadow = o.isMesh; });
  g.userData = { legs, knees, head, jaw, tail, phase: 0 };
  return g;
}
