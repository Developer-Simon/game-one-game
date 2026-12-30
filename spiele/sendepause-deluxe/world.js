// Die 3D-Welt: baut das Studio einmal auf und zeigt danach nur noch den Spielstand an.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as L from './layout.js';
import { COLORS, PROPS, SEGMENTS } from './mishaps.js';
import { EMOTES } from './emotes.js';
import { goat as makeGoat, HAIRS, item, life, mat, pose, mesh, person, rbox, reach, settle, sit, SKINS, walk } from './people.js';
import { reflections } from './textures.js';
import { decorate } from './decor.js';
import { createHands } from './firsthand.js';

const CABLE_COLORS = { Rot: '#ff4a3d', Blau: '#3b8cff', Grün: '#3ecf5a', Gelb: '#ffcf33' };
const CALM = new THREE.Color(SKINS[0]), ANGRY = new THREE.Color('#ff4a3a');
const PINK = '#ff3d8b', CYAN = '#2fd4ff';
const glow = (color, strength = 1.6) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength) });
const damp = (from, to, speed, dt) => from + (to - from) * (1 - Math.exp(-speed * dt));
const turn = (from, to, speed, dt) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * (1 - Math.exp(-speed * dt));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function board(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d'), tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  let last;
  return { tex, update(key, ...args) { if (key === last) return; last = key; ctx.clearRect(0, 0, w, h); draw(ctx, w, h, ...args); tex.needsUpdate = true; } };
}
const font = (size, weight = 700) => `${weight} ${size}px system-ui, sans-serif`;

// Jeder Mitspieler bekommt aus Farbe und Name ein festes Aussehen, bei allen gleich
const looks = (p) => {
  let n = 7;
  for (const c of p.name + p.color) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return { shirt: p.color, skin: SKINS[n % SKINS.length], style: HAIRS[(n >> 4) % HAIRS.length], hair: ['#2a1d16', '#6b3f22', '#d8b25e', '#a8452a', '#4a4d5c'][(n >> 8) % 5], glasses: (n >> 12) % 3 === 0 };
};

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#07080d');
  scene.fog = new THREE.Fog('#0b0d16', 16, 34);
  scene.environment = reflections(renderer);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 60);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.38, 0.55, 1.15);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  let quality = 'high', playerFov = 62;
  const lamps = []; // alles, was bei Stromausfall ausgeht

  const resize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(quality === 'high' ? Math.min(devicePixelRatio, 1.5) : Math.min(devicePixelRatio, 1));
    renderer.setSize(w, h, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);

  // ---------- Räume ----------
  const add = (geometry, material, x, y, z, shadow = true) => {
    const m = mesh(geometry, material, x, y, z, scene);
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  };
  const panel = (w, h, material, x, y, z, ry = 0) => { const m = add(new THREE.PlaneGeometry(w, h), material, x, y, z, false); m.rotation.y = ry; return m; };
  const floor = (x1, z1, x2, z2, material) => { const m = add(new THREE.PlaneGeometry(x2 - x1, z2 - z1), material, (x1 + x2) / 2, 0, (z1 + z2) / 2, false); m.rotation.x = -Math.PI / 2; };
  floor(-3, -7, 11, 7, mat('#59607e', { tex: 'vinyl', roughness: 0.3, metalness: 0.1 }));
  floor(-9, -7, -3, 0, mat('#5d4691', { tex: 'carpet', roughness: 1 }));
  floor(-9, 0, -3, 7, mat('#2f7278', { tex: 'carpet', roughness: 1 }));
  floor(10.8, -0.3, 14, 1.8, mat('#6b5a48'));
  const H = 4.6;
  const wall = mat('#6a74a6', { tex: 'plaster', roughness: 0.92 });
  for (const [x1, z1, x2, z2] of L.WALLS) add(new THREE.BoxGeometry(x2 - x1, H, z2 - z1), wall, (x1 + x2) / 2, H / 2, (z1 + z2) / 2);
  for (const z of [-1.65, 1.65]) add(new THREE.BoxGeometry(0.2, H - 2.3, 1.5), wall, -3, (H + 2.3) / 2, z); // Türstürze
  add(new THREE.BoxGeometry(0.2, H - 2.4, 1.5), wall, 11.1, (H + 2.4) / 2, 0.75);
  const roof = add(new THREE.PlaneGeometry(20.4, 14.4), mat('#12141f', { tex: 'plaster' }), 1, H, 0, false);
  roof.rotation.x = Math.PI / 2;
  const strip = (w, d, color, x, y, z) => mesh(new THREE.BoxGeometry(w, 0.05, d), glow(color), x, y, z, scene);
  strip(6, 0.04, PINK, -6, 2.9, -6.96); strip(0.04, 7, PINK, -8.96, 2.9, -3.5);
  strip(6, 0.04, CYAN, -6, 2.9, 6.96); strip(0.04, 7, CYAN, -8.96, 2.9, 3.5);
  strip(0.04, 4.5, PINK, -2.86, 3.4, -4.7); strip(0.04, 4.5, CYAN, -2.86, 3.4, 4.7); strip(0.04, 6.8, PINK, 10.96, 3.4, -3.6);

  const sign = (text, color, x, y, z, ry, w = 1.7) => {
    const b = board(512, 128, (c, W, HH) => { c.fillStyle = '#11131c'; c.beginPath(); c.roundRect(0, 0, W, HH, 34); c.fill(); c.fillStyle = color; c.font = font(68, 800); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, W / 2, HH / 2 + 4); });
    b.update(1);
    return panel(w, w / 4, new THREE.MeshBasicMaterial({ map: b.tex, transparent: true }), x, y, z, ry);
  };
  sign('REGIE', '#ff7db0', -2.88, 2.62, -1.65, Math.PI / 2);
  sign('TON', '#7fe4ff', -2.88, 2.62, 1.65, Math.PI / 2);
  sign('STUDIO', '#ffffff', -3.12, 2.62, -1.65, -Math.PI / 2);
  sign('STUDIO', '#ffffff', -3.12, 2.62, 1.65, -Math.PI / 2);

  // ---------- Licht ----------
  const sky = new THREE.HemisphereLight('#c9d0ff', '#5a4560', 1.35);
  scene.add(sky);
  lamps.push([sky, 1.35]);
  const beam = board(8, 128, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#fff'); g.addColorStop(0.35, '#555'); g.addColorStop(1, '#000'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
  beam.update(1);
  const spot = (color, power, x, y, z, tx, tz, angle, shadow) => {
    const s = new THREE.SpotLight(color, power, 18, angle, 0.55, 1.6);
    s.position.set(x, y, z);
    s.target.position.set(tx, 0.8, tz);
    scene.add(s, s.target);
    lamps.push([s, power]);
    if (shadow) { s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.03; s.shadow.camera.near = 1; }
    const dir = new THREE.Vector3(tx - x, 0.8 - y, tz - z).normalize(), up = new THREE.Vector3(0, -1, 0);
    const can = mesh(new THREE.CylinderGeometry(0.13, 0.2, 0.42, 16), mat('#2a2c38', { tex: 'metal', metalness: 0.8, roughness: 0.4 }), x, y + 0.1, z, scene);
    can.quaternion.setFromUnitVectors(up, dir);
    const length = 4.4, cone = mesh(new THREE.ConeGeometry(Math.tan(angle) * length * 0.75, length, 28, 1, true),
      new THREE.MeshBasicMaterial({ color, alphaMap: beam.tex, transparent: true, opacity: 0.11, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), 0, 0, 0, scene);
    cone.quaternion.setFromUnitVectors(up, dir);
    cone.position.set(x, y, z).addScaledVector(dir, length / 2);
    return s;
  };
  spot('#fff1dc', 62, 5, 4.2, 1.2, 5, -5, 0.62, true);
  spot(PINK, 60, 0, 4.2, -1, 2.6, -5.6, 0.5);
  spot(CYAN, 60, 10, 4.2, -1.5, 8, -5.6, 0.5);
  const crowdLight = spot('#ffc46b', 34, 5, 4.2, 2.2, 5, 5.8, 0.85);
  const point = (color, power, x, y, z, range = 9) => { const p = new THREE.PointLight(color, power, range, 1.7); p.position.set(x, y, z); scene.add(p); return p; };
  for (const l of [point('#ffe9d6', 26, 4.5, 3.6, -1.2, 14), point('#ff9ac8', 13, -6, 3.4, -3.2), point('#8fe9ff', 13, -6, 3.4, 3.2)]) lamps.push([l, l.intensity]);
  const emergency = point('#ff2a2a', 0, 4, 3.6, 0, 16), backEmergency = point('#ff2a2a', 0, -6.5, 3.4, 0, 10); // die zweite für Regie und Ton
  for (const z of [-2.6, 1.6]) { const bar = mesh(new THREE.CylinderGeometry(0.05, 0.05, 13.6), mat('#8a90a6', { tex: 'metal', metalness: 0.9, roughness: 0.35 }), 4, 4.35, z, scene); bar.rotation.z = Math.PI / 2; }

  // ---------- Bühne ----------
  const stage = add(new THREE.BoxGeometry(13.6, 0.08, 3.6), mat('#b27a4e', { tex: 'wood', roughness: 0.34 }), 4, 0.02, -5.2);
  stage.castShadow = false;
  strip(13.6, 0.04, PINK, 4, 0.07, -3.38);
  const wallBoard = board(1024, 384, (c, W, HH, title) => {
    const g = c.createLinearGradient(0, 0, W, HH);
    g.addColorStop(0, '#5b1fa8'); g.addColorStop(0.5, '#d42a78'); g.addColorStop(1, '#ff8a3d');
    c.fillStyle = g; c.fillRect(0, 0, W, HH);
    c.globalAlpha = 0.13; c.fillStyle = '#fff';
    for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(W / 2, HH * 1.1, 90 + i * 75, 0, 7); c.lineWidth = 22; c.strokeStyle = '#fff'; c.stroke(); }
    c.globalAlpha = 1; c.textAlign = 'center'; c.font = font(128, 900); c.letterSpacing = '-4px';
    c.fillText('SENDEPAUSE', W / 2, 180); c.letterSpacing = '2px'; c.font = font(50, 600); c.fillText(title, W / 2, 262);
  });
  const wallScreen = new THREE.MeshBasicMaterial({ map: wallBoard.tex, color: '#b9b9c4' });
  panel(9.6, 3.6, wallScreen, 5, 2.35, -6.9);
  strip(9.8, 0.05, CYAN, 5, 4.2, -6.86); strip(9.8, 0.05, CYAN, 5, 0.5, -6.86);

  add(rbox(2.8, 0.9, 0.9, 0.12), mat('#8a4f2e', { tex: 'grain', roughness: 0.4 }), 5, 0.5, -4.2);
  add(rbox(3, 0.09, 1.06, 0.04), mat('#cdb99c', { tex: 'grain', bump: 0.3, roughness: 0.3 }), 5, 0.98, -4.2);
  strip(2.5, 0.03, PINK, 5, 0.3, -3.74);
  mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.14, 16), mat('#fff'), 5.8, 1.1, -4.1, scene);

  const kitchen = new THREE.Group();
  kitchen.position.set(L.STOVE.x, 0, L.STOVE.z);
  scene.add(kitchen);
  mesh(rbox(1.8, 0.92, 0.95, 0.07), mat('#7fc0c2', { tex: 'tiles', roughness: 0.22 }), 0, 0.5, 0, kitchen);
  mesh(rbox(1.86, 0.06, 1, 0.02), mat('#4a4f5e', { tex: 'metal', roughness: 0.25, metalness: 0.7 }), 0, 0.98, 0, kitchen);
  const pot = mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.26, 24), mat('#d3d8e2', { tex: 'metal', metalness: 0.65, roughness: 0.28 }), 0, 1.14, 0, kitchen);
  mesh(new THREE.TorusGeometry(0.24, 0.02, 8, 24), mat('#8d93a0', { metalness: 0.9, roughness: 0.3 }), 0, 1.27, 0, kitchen).rotation.x = Math.PI / 2;
  for (const x of [-0.6, -0.4]) mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 12), glow('#ff6a3d'), x, 1.02, 0.35, kitchen);
  kitchen.traverse((o) => { o.castShadow = o.receiveShadow = o.isMesh; });

  add(rbox(0.95, 0.42, 0.9, 0.14), mat('#2fb0a8', { tex: 'velvet', roughness: 0.9 }), L.GUEST.x, 0.3, L.GUEST.z);
  add(rbox(0.95, 0.75, 0.22, 0.1), mat('#2fb0a8', { tex: 'velvet', roughness: 0.9 }), L.GUEST.x, 0.7, L.GUEST.z - 0.42);
  for (const s of [-1, 1]) add(rbox(0.17, 0.62, 0.86, 0.08), mat('#2fb0a8', { tex: 'velvet', roughness: 0.9 }), L.GUEST.x + s * 0.52, 0.39, L.GUEST.z);
  const guest = person({ shirt: '#f2b134', pants: '#7a2f4f', hair: '#c9c5bd', style: 'bun', cloth: 'knit', glasses: true });
  sit(guest); guest.position.set(L.GUEST.x, -0.2, L.GUEST.z + 0.17); scene.add(guest);

  const host = person({ shirt: '#7b2fd0', pants: '#4b1f86', hair: '#5a3620', tie: '#ffd23f', jacket: true, cloth: 'velvet' });
  host.position.set(L.HOST.x, 0.06, L.HOST.z);
  scene.add(host);
  const faceMaterial = host.userData.face.material.clone();
  const calmSkin = host.userData.face.material;
  host.userData.head.traverse((o) => { if (o.material === calmSkin) o.material = faceMaterial; });
  const cards = new THREE.Group(); // Moderationskarten zwischen Daumen und Zeigefinger
  cards.position.set(0.045, -0.13, 0.03);
  host.userData.wrists[0].add(cards);
  for (let i = 0; i < 3; i++) mesh(rbox(0.004, 0.13, 0.19, 0.002), mat('#fbf7ec', { tex: 'card', bump: 0.2 }), i * 0.006, 0, 0.05, cards).rotation.x = i * 0.05;
  const bubble = board(640, 200, (c, W, HH, text) => {
    c.fillStyle = '#fff'; c.beginPath(); c.roundRect(4, 4, W - 8, HH - 50, 44); c.fill();
    c.beginPath(); c.moveTo(W / 2 - 26, HH - 48); c.lineTo(W / 2 + 26, HH - 48); c.lineTo(W / 2, HH - 6); c.fill();
    c.fillStyle = '#15161d'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(64, 800); c.fillText(text, W / 2, HH / 2 - 20);
  });
  const bubbleSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubble.tex, color: '#d8d8de', fog: false }));
  bubbleSprite.scale.set(2, 0.625, 1);
  bubbleSprite.position.set(5, 2.55, -5);
  scene.add(bubbleSprite);

  // ---------- Kameras und Teleprompter ----------
  const v1 = new THREE.Vector3();
  const cams = L.CAMS.map(({ x, z, h, fov, look }, i) => {
    const g = new THREE.Group(), dark = mat('#1b1d28', { roughness: 0.4, metalness: 0.4 });
    g.position.set(x, 0, z);
    g.rotation.y = Math.atan2(x - look[0], z - L.HOST.z); // Objektiv (-z) zeigt zum Moderator
    scene.add(g);
    for (let k = 0; k < 3; k++) { const leg = mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.2), dark, Math.sin(k * 2.09) * 0.2, 0.55 * h / 1.35, Math.cos(k * 2.09) * 0.2, g); leg.scale.y = h / 1.35; leg.rotation.set(-Math.cos(k * 2.09) * 0.33, 0, Math.sin(k * 2.09) * 0.33); }
    const body = new THREE.Group();
    body.position.y = h;
    g.add(body);
    mesh(rbox(0.42, 0.4, 0.62, 0.07), mat('#565e7c', { tex: 'leather', bump: 0.6, roughness: 0.42 }), 0, 0, 0, body);
    mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.28, 20), dark, 0, 0, -0.42, body).rotation.x = Math.PI / 2;
    const glass = mesh(new THREE.SphereGeometry(0.105, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#1a2a55', { metalness: 0.9, roughness: 0.05 }), 0, 0, -0.55, body);
    glass.rotation.x = -Math.PI / 2;
    glass.scale.y = 0.35;
    for (const q of [-0.36, -0.44, -0.5]) mesh(new THREE.TorusGeometry(0.131, 0.007, 8, 32), mat('#aab1c4', { metalness: 0.9, roughness: 0.3 }), 0, 0, q, body);
    for (const s of [-1, 1]) { mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 10), dark, s * 0.2, -0.12, 0.42, body).rotation.x = -1.15; mesh(new THREE.CapsuleGeometry(0.023, 0.09, 5, 12), mat('#22232b', { tex: 'leather' }), s * 0.2, -0.2, 0.6, body).rotation.x = -1.15; }
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.28, 14), mat('#2c2e38', { tex: 'weave', bump: 3 }), 0.27, 0.12, -0.16, body).rotation.x = Math.PI / 2;
    const n = board(128, 128, (c) => { c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(64, 64, 60, 0, 7); c.fill(); c.fillStyle = '#111'; c.font = font(92, 900); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(i + 1, 64, 70); });
    n.update(1);
    const badge = () => new THREE.MeshBasicMaterial({ map: n.tex, transparent: true });
    mesh(new THREE.PlaneGeometry(0.27, 0.27), badge(), 0, 0, 0.32, body);
    const top = new THREE.Sprite(new THREE.SpriteMaterial({ map: n.tex }));
    top.scale.set(0.2, 0.2, 1); top.position.y = 0.4; body.add(top);
    const tally = mesh(new THREE.SphereGeometry(0.05, 12, 8), glow('#ff2a2a', 3), 0, 0.25, -0.2, body);
    const goo = mesh(new THREE.SphereGeometry(0.17, 12, 8), mat('#9bd13c', { roughness: 0.15 }), 0, 0, -0.55, body);
    goo.scale.set(1, 1.1, 0.35);
    g.traverse((o) => { o.castShadow = o.isMesh; });
    const eye = new THREE.PerspectiveCamera(fov, 16 / 9, 0.1, 30);
    const target = new THREE.WebGLRenderTarget(384, 216, { type: THREE.HalfFloatType });
    // Schwenkt weich zwischen Moderator und Studiogast
    const to = { host: new THREE.Vector3(look[0], look[1], L.HOST.z), guest: new THREE.Vector3(L.GUEST.x, 1.15, L.GUEST.z) }, at = to.host.clone();
    const aim = (who, dt) => {
      at.lerp(to[who], 1 - Math.exp(-4 * dt));
      g.rotation.y = Math.atan2(x - at.x, z - at.z);
      eye.position.set(at.x - x, 0, at.z - z).normalize().multiplyScalar(0.7).add(v1.set(x, h, z));
      eye.lookAt(at);
      return Math.atan2(at.y - h, Math.hypot(x - at.x, z - at.z));
    };
    return { body, tally, goo, eye, target, aim };
  });
  const prompter = new THREE.Group();
  prompter.position.set(L.PROMPTER.x, 0, L.PROMPTER.z);
  prompter.rotation.y = Math.atan2(L.HOST.x - L.PROMPTER.x, L.HOST.z - L.PROMPTER.z);
  scene.add(prompter);
  mesh(new THREE.CylinderGeometry(0.03, 0.2, 1.1, 16), mat('#1b1d28'), 0, 0.55, 0, prompter);
  mesh(rbox(0.8, 0.6, 0.08), mat('#1b1d28'), 0, 1.3, 0, prompter);
  const promptText = board(256, 192, (c, W, HH, eaten) => {
    c.fillStyle = '#0b0d14'; c.fillRect(0, 0, W, HH); c.fillStyle = '#fff'; c.font = font(27, 600);
    ['Guten Abend und', 'willkommen bei', 'Sendepause! Heute', 'mit viel Niveau', 'und ohne Ziegen.'].slice(0, Math.ceil((1 - eaten) * 5)).forEach((l, i) => c.fillText(l, 14, 38 + i * 34));
  });
  mesh(new THREE.PlaneGeometry(0.72, 0.52), new THREE.MeshBasicMaterial({ map: promptText.tex }), 0, 1.3, 0.045, prompter);

  // ---------- Publikum ----------
  const shirts = ['#d94f70', '#3a86c8', '#e8a33d', '#58a66b', '#8c62c9', '#c9cdd8'], hairs = ['#2a1d16', '#7b4a26', '#d8b25e', '#8d8f98', '#b5482a'];
  const crowd = [];
  for (let row = 0; row < 2; row++) {
    const y = row * 0.45, z = 4.7 + row * 1.25;
    if (row) add(new THREE.BoxGeometry(9.2, 0.45, 1.6), mat('#4d3a78', { tex: 'carpet', roughness: 1 }), 5, 0.225, 6.1);
    for (let i = 0; i < 8; i++) {
      const x = 1.1 + i * 1.1 + row * 0.12;
      add(rbox(0.72, 0.4, 0.6, 0.08), mat('#b8325a', { tex: 'velvet', roughness: 0.9 }), x, y + 0.22, z, false);
      add(rbox(0.72, 0.6, 0.14, 0.06), mat('#b8325a', { tex: 'velvet', roughness: 0.9 }), x, y + 0.62, z + 0.33, false);
      const p = person({ shirt: shirts[(i * 5 + row) % 6], hair: hairs[(i * 3 + row) % 5], bald: (i + row * 3) % 7 === 5, shadow: false, simple: true, skin: SKINS[(i * 2 + row * 3) % 6], style: HAIRS[(i * 3 + row * 2) % 5], cloth: i % 3 ? 'weave' : 'knit', glasses: (i + row) % 5 === 2 });
      sit(p);
      p.position.set(x, y - 0.26, z);
      p.rotation.y = Math.PI;
      p.userData.offset = i * 0.7 + row * 2;
      scene.add(p);
      crowd.push(p);
    }
  }
  add(new THREE.CylinderGeometry(0.16, 0.2, 1, 20), mat('#e9edf2', { roughness: 0.3 }), L.LEVER.x, 0.5, L.LEVER.z);
  const leverArm = new THREE.Group();
  leverArm.position.set(L.LEVER.x, 1, L.LEVER.z);
  scene.add(leverArm);
  mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4), mat('#8d93a0', { metalness: 0.8, roughness: 0.3 }), 0, 0.2, 0, leverArm);
  mesh(new THREE.SphereGeometry(0.09, 16, 12), mat('#ff3d5a', { roughness: 0.25 }), 0, 0.43, 0, leverArm);
  const applauseBoard = board(512, 128, (c, W, HH, on) => { c.fillStyle = on ? '#ffb000' : '#23263a'; c.beginPath(); c.roundRect(0, 0, W, HH, 24); c.fill(); c.fillStyle = on ? '#231400' : '#7b80a0'; c.font = font(84, 900); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('APPLAUS', W / 2, HH / 2 + 5); });
  for (const [z, ry] of [[1.62, 0], [1.6, Math.PI]]) panel(2.4, 0.6, new THREE.MeshBasicMaterial({ map: applauseBoard.tex, transparent: true }), 5, 3.85, z, ry);

  // ---------- Regieraum ----------
  const desk = mat('#c98f5c', { tex: 'grain', roughness: 0.4 }), dark = mat('#151722', { roughness: 0.5 });
  add(rbox(4.6, 0.12, 0.9, 0.05), desk, -6, 0.92, -5.75);
  for (const x of [-8, -4]) add(rbox(0.12, 0.88, 0.8), dark, x, 0.44, -5.75);
  const screens = new THREE.Group();
  scene.add(screens);
  const noise = board(96, 54, (c, W, HH) => { const d = c.createImageData(W, HH); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 200; d.data[i + 3] = 255; } c.putImageData(d, 0, 0); });
  noise.tex.magFilter = THREE.NearestFilter;
  const live = new THREE.MeshBasicMaterial(), frames = [];
  const monitor = (w, x, y, material, z = -6.88, ry = 0) => { // ry = PI: hängt an der Wand gegenüber
    const d = Math.cos(ry);
    mesh(rbox(w + 0.14, w * 9 / 16 + 0.14, 0.1), dark, x, y, z, screens);
    const m = mesh(new THREE.PlaneGeometry(w, w * 9 / 16), material, x, y, z + 0.06 * d, screens);
    const goo = mesh(new THREE.CircleGeometry(w * 0.2, 20), new THREE.MeshBasicMaterial({ color: '#8fc63a', transparent: true, opacity: 0.9 }), x + w * 0.05 * d, y, z + 0.07 * d, screens);
    goo.scale.y = 0.85;
    m.rotation.y = goo.rotation.y = ry;
    return { m, goo };
  };
  const feeds = cams.map((c, i) => {
    const x = -7.7 + i * 1.7, material = new THREE.MeshBasicMaterial({ map: c.target.texture });
    frames.push(mesh(rbox(1.66, 1, 0.06), glow('#ff2a3a', 1.8), x, 1.62, -6.92, screens));
    const label = new THREE.Sprite(cams[i].body.children.find((o) => o.isSprite).material);
    label.scale.set(0.2, 0.2, 1); label.position.set(x - 0.62, 1.96, -6.75); screens.add(label);
    return { ...monitor(1.46, x, 1.62, material), material };
  });
  const liveScreen = monitor(2.6, -6, 3.05, live);
  sign('AUF SENDUNG', '#ff5a68', -3.95, 3.05, -6.85, 0, 1.15);
  const cutButtons = L.CUT_BUTTONS.map(({ x, z }, i) => {
    mesh(rbox(0.36, 0.07, 0.3, 0.03), dark, x, 1.0, z, scene);
    const b = mesh(rbox(0.28, 0.08, 0.22, 0.03), glow('#7b80a0', 0.5), x, 1.05, z, scene);
    const label = new THREE.Sprite(cams[i].body.children.find((o) => o.isSprite).material);
    label.scale.set(0.17, 0.17, 1); label.position.set(x, 1.26, z - 0.18); scene.add(label);
    return b;
  });

  // ---------- Tonkabine ----------
  add(rbox(4.6, 0.12, 0.9, 0.05), desk, -6, 0.92, 5.75);
  for (const x of [-8, -4]) add(rbox(0.12, 0.88, 0.8), dark, x, 0.44, 5.75);
  const faders = [...Array(9).keys()].map((i) => { mesh(rbox(0.02, 0.01, 0.34), dark, -8.05 + i * 0.09 + (i > 4 ? 1.95 : 0), 0.99, 5.75, scene); return mesh(rbox(0.06, 0.05, 0.05, 0.015), mat(i % 2 ? CYAN : PINK), -8.05 + i * 0.09 + (i > 4 ? 1.95 : 0), 1.01, 5.75, scene); });
  const soundButton = (color, { x, z }, r, text) => {
    mesh(new THREE.CylinderGeometry(r + 0.04, r + 0.05, 0.06, 28), dark, x, 1, z, scene);
    const b = mesh(new THREE.CylinderGeometry(r, r, 0.09, 28), mat(color, { roughness: 0.25, emissive: color, emissiveIntensity: 0.35 }), x, 1.05, z, scene);
    sign(text, '#ffffff', x, 1.27, z + 0.22, Math.PI, text.length > 5 ? 0.52 : 0.42);
    return b;
  };
  const soundButtons = { quieter: soundButton('#3b8cff', L.QUIETER, 0.13, 'LEISER'), louder: soundButton('#ffb000', L.LOUDER, 0.13, 'LAUTER'), beep: soundButton('#ff2a3a', L.BEEP, 0.2, 'PIEP'), laugh: soundButton('#a04bff', L.LAUGH, 0.13, 'LACHER') };
  const soundScreen = board(1024, 512, (c, W, HH, level, curse) => {
    c.fillStyle = '#0c1018'; c.fillRect(0, 0, W, HH);
    c.fillStyle = '#9aa3bd'; c.font = font(34, 600); c.textAlign = 'left'; c.fillText('Pegel', 50, 66); c.fillText('Gleich sagt er', 50, 266);
    const X = (v) => 50 + (v + 1) / 2 * (W - 100);
    c.fillStyle = '#4b2330'; c.beginPath(); c.roundRect(50, 92, W - 100, 74, 20); c.fill();
    c.fillStyle = '#1f7a45'; c.fillRect(X(-0.4), 92, X(0.4) - X(-0.4), 74);
    c.fillStyle = '#fff'; c.beginPath(); c.roundRect(X(level) - 9, 80, 18, 98, 9); c.fill();
    c.font = font(50, 700);
    if (!curse) { c.fillStyle = '#6d7690'; c.fillText('… nichts Schlimmes', 50, 350); return; }
    const chars = curse.sentence.flatMap((t, k) => [...t].map((ch) => [ch, k === 1]));
    let x = 50, y = 340;
    chars.forEach(([ch, rude], k) => {
      const w = c.measureText(ch).width;
      if (ch === ' ' && x > W - 330) { x = 50; y += 70; return; }
      if (rude) { c.fillStyle = k < curse.said ? '#ff2a3a' : '#5a2430'; c.fillRect(x, y - 47, w + 1, 62); }
      c.fillStyle = k < curse.said ? '#fff' : rude ? '#ffb3ba' : '#6d7690';
      c.fillText(ch, x, y);
      x += w;
    });
    c.fillStyle = '#2a3044'; c.fillRect(50, 466, W - 100, 12);
    c.fillStyle = '#ff2a3a'; c.fillRect(50 + curse.start * (W - 100), 466, curse.width * (W - 100), 12);
    c.fillStyle = '#fff'; c.fillRect(50 + curse.progress * (W - 100) - 4, 456, 8, 32);
  });
  const boothScreen = monitor(1.8, -6, 3.68, live, 6.88, Math.PI); // Sendebild über der Pegelanzeige
  sign('AUF SENDUNG', '#ff5a68', -7.65, 3.68, 6.85, Math.PI, 1.15);
  add(rbox(3.4, 1.75, 0.1), dark, -6, 2.2, 6.9);
  panel(3.2, 1.6, new THREE.MeshBasicMaterial({ map: soundScreen.tex }), -6, 2.2, 6.83, Math.PI);
  const manual = board(384, 512, (c, W, HH, m) => {
    c.fillStyle = '#f6f0df'; c.fillRect(0, 0, W, HH); c.fillStyle = '#22232c'; c.font = font(38, 800); c.fillText('Pakete', 30, 62); c.fillText('entschärfen', 30, 106);
    if (!m) { c.font = font(28, 500); c.fillText('Tickt gerade nichts?', 30, 190); c.fillText('Dann ist alles gut.', 30, 230); return; }
    ['▲', '●', '■', '★'].forEach((sym, i) => {
      const y = 190 + i * 82;
      c.fillStyle = '#22232c'; c.font = font(60, 800); c.fillText(sym, 34, y);
      c.strokeStyle = CABLE_COLORS[m.colors[i]]; c.lineWidth = 14; c.beginPath(); c.moveTo(120, y - 20); c.lineTo(200, y - 20); c.stroke();
      c.font = font(40, 700); c.fillText(m.colors[i], 225, y - 6);
    });
  });
  panel(1.05, 1.4, new THREE.MeshStandardMaterial({ map: manual.tex, roughness: 0.9, emissiveMap: manual.tex, emissive: '#fff', emissiveIntensity: 0.35 }), -8.97, 1.65, L.MANUAL.z, Math.PI / 2);

  // ---------- Bewegliches ----------
  add(rbox(0.06, 0.95, 0.5), mat('#f4f1ea'), -2.88, 1.15, L.EXTINGUISHER.z);
  const wallExtinguisher = item('extinguisher');
  wallExtinguisher.position.set(-2.72, 1.1, L.EXTINGUISHER.z);
  scene.add(wallExtinguisher);
  // Eine Hand zeigt immer genau das, was jemand trägt
  const makeHand = (parent, x, y, z, scale = 1) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(scale);
    parent.add(g);
    let shown = null;
    return (kind) => { if (kind === shown) return; shown = kind; g.clear(); if (kind) g.add(item(kind)); };
  };
  const myHand = makeHand(camera, 0.19, -0.185, -0.43, 0.55), myHands = createHands(camera), drift = decorate(scene, { board, font });

  // ---------- Requisitenregal, Sicherungen, Kaffee ----------
  const wood = mat('#a86c3f', { tex: 'grain', roughness: 0.7 });
  for (const y of [0.1, 0.82, 1.36, 1.9]) add(rbox(0.42, 0.05, 1.5, 0.015), wood, L.SHELF.x - 0.03, y, 0);
  for (const z of [-0.74, 0.74]) add(rbox(0.42, 1.95, 0.05, 0.015), wood, L.SHELF.x - 0.03, 0.98, z);
  const shelfProps = L.SHELF_SPOTS.map(({ x, y, z }, i) => { const p = item(PROPS[i].id); p.position.set(x, y + 0.02, z); p.rotation.y = Math.PI / 2 * (PROPS[i].id === 'fish' ? 1 : -1); scene.add(p); return p; });
  sign('REQUISITE', '#ffd23f', -2.6, 2.15, 0, Math.PI / 2, 1.3);
  const fuses = L.FUSES.map(({ x, z }) => {
    const g = new THREE.Group();
    g.position.set(x, 1.4, z);
    scene.add(g);
    mesh(rbox(0.14, 0.75, 0.55, 0.04), mat('#a5acbb', { tex: 'metal', metalness: 0.7, roughness: 0.4 }), 0, 0, 0, g);
    mesh(rbox(0.02, 0.4, 0.12), dark, 0.075, -0.04, 0, g);
    const arm = new THREE.Group();
    arm.position.set(0.08, -0.04, 0);
    g.add(arm);
    mesh(rbox(0.26, 0.05, 0.05, 0.02), mat('#ff3d3d', { roughness: 0.3 }), 0.12, 0, 0, arm);
    const lamp = mesh(new THREE.SphereGeometry(0.045, 12, 8), glow('#3ecf5a', 1.4), 0.08, 0.27, 0, g);
    return { arm, lamp };
  });
  sign('SICHERUNG', '#ffd23f', -8.96, 2.05, L.FUSES[0].z, Math.PI / 2, 0.95);
  sign('SICHERUNG', '#ffd23f', -8.96, 2.05, L.FUSES[1].z, Math.PI / 2, 0.95);
  add(rbox(0.9, 0.85, 0.55, 0.04), wood, L.COFFEE.x, 0.43, L.COFFEE.z);
  add(rbox(0.42, 0.5, 0.36, 0.06), mat('#c3283d', { roughness: 0.25 }), L.COFFEE.x, 1.1, L.COFFEE.z + 0.02);
  add(new THREE.CylinderGeometry(0.06, 0.05, 0.11, 16), mat('#ffffff'), L.COFFEE.x, 0.92, L.COFFEE.z - 0.22);
  const coffeeLamp = mesh(new THREE.SphereGeometry(0.03, 10, 8), glow('#3ecf5a', 1.6), L.COFFEE.x + 0.13, 1.25, L.COFFEE.z - 0.17, scene);
  sign('KAFFEE', '#ffffff', L.COFFEE.x, 1.62, L.COFFEE.z + 0.2, Math.PI, 0.7);
  const cue = board(512, 320, (c, W, HH, want) => {
    c.fillStyle = want ? '#ffd23f' : '#141824'; c.fillRect(0, 0, W, HH);
    c.fillStyle = want ? '#1b1608' : '#8d96b3'; c.textAlign = 'center'; c.font = font(34, 700);
    c.fillText(want ? 'Er braucht:' : 'Alles nach Plan', W / 2, want ? 80 : 172);
    if (want) { c.font = font(78, 900); c.fillText(want, W / 2, 190, W - 40); c.font = font(28, 600); c.fillText('Regal zwischen den Türen', W / 2, 262); }
  });
  mesh(rbox(1.5, 0.98, 0.08), dark, -8.15, 3.05, -6.9, scene);
  mesh(new THREE.PlaneGeometry(1.38, 0.86), new THREE.MeshBasicMaterial({ map: cue.tex, color: '#cfcfcf' }), -8.15, 3.05, -6.85, scene);

  const particle = board(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  particle.update(1);
  const flames = [...Array(16).keys()].map((i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: particle.tex, transparent: true, depthWrite: false, blending: i < 11 ? THREE.AdditiveBlending : THREE.NormalBlending }));
    s.userData = { k: i / 16, x: Math.sin(i * 9.1) * 0.2, z: Math.cos(i * 5.3) * 0.2, smoke: i >= 11 };
    scene.add(s);
    return s;
  });
  const fireLight = point('#ff7a2a', 0, L.STOVE.x, 1.9, L.STOVE.z + 0.4, 8);

  const goat = makeGoat();
  goat.visible = false;
  scene.add(goat);
  const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: '#d8b25e' }));
  rope.frustumCulled = false;
  scene.add(rope);
  const fan = person({ shirt: '#ff3d8b', pants: '#2fd4ff', hair: '#ffd23f', style: 'spiky', cloth: 'knit' });
  mesh(rbox(0.3, 0.2, 0.02), glow('#ffffff', 0.9), 0, 1.12, 0.185, fan);
  const finger = mesh(rbox(0.16, 0.42, 0.08, 0.05), mat('#ffd23f'), 0, -0.16, 0, fan.userData.wrists[1]);
  finger.castShadow = true;
  fan.visible = false;
  scene.add(fan);
  const boss = person({ shirt: '#343a55', pants: '#23263a', hair: '#b4b6c0', tie: '#c21f3a', jacket: true });
  boss.scale.setScalar(1.12);
  for (const s of [-1, 1]) mesh(new THREE.CapsuleGeometry(0.024, 0.07, 5, 10), mat('#b4b6c0', { tex: 'hair' }), s * 0.045, 0.055, 0.195, boss.userData.head).rotation.z = Math.PI / 2 - s * 0.35;
  boss.rotation.y = -Math.PI / 2;
  scene.add(boss);
  const door = add(new THREE.BoxGeometry(0.12, 2.4, 1.5), mat('#b0763f', { tex: 'grain', roughness: 0.5 }), 11.1, 1.2, 0.75);
  mesh(new THREE.SphereGeometry(0.06), mat('#ffd23f', { metalness: 0.8, roughness: 0.3 }), -0.1, 0, 0.55, door);

  L.PARCEL_SPOTS.forEach(({ x, z }) => { add(rbox(0.75, 0.06, 0.75), mat('#c98f5c', { tex: 'grain', roughness: 0.4 }), x, 0.8, z); add(new THREE.CylinderGeometry(0.05, 0.22, 0.8, 16), dark, x, 0.4, z); });
  const parcel = new THREE.Group();
  scene.add(parcel);
  mesh(rbox(0.62, 0.38, 0.38, 0.03), mat('#c9975f', { tex: 'card', roughness: 0.9 }), 0, 0.2, 0, parcel);
  const symbol = board(128, 128, (c, W, HH, text) => { c.fillStyle = '#fff'; c.fillRect(0, 0, W, HH); c.fillStyle = '#111'; c.font = font(98, 900); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 64, 70); });
  mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ map: symbol.tex, color: '#c8c8c8' }), -0.18, 0.26, 0.2, parcel);
  const dial = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 24), mat('#fff'), 0.16, 0.27, 0.2, parcel);
  dial.rotation.x = Math.PI / 2;
  const hand = mesh(new THREE.BoxGeometry(0.012, 0.075, 0.01), dark, 0.16, 0.27, 0.22, parcel);
  hand.geometry.translate(0, 0.03, 0);
  const cables = COLORS.map((name, i) => {
    const x = -0.24 + i * 0.16;
    const curve = new THREE.CatmullRomCurve3([[x, 0.1, 0.19], [x + 0.02, 0.07, 0.3], [x - 0.02, -0.02, 0.38], [x, -0.12, 0.4]].map((p) => new THREE.Vector3(...p)));
    return mesh(new THREE.TubeGeometry(curve, 16, 0.022, 8), mat(CABLE_COLORS[name], { emissive: CABLE_COLORS[name], emissiveIntensity: 0.3 }), 0, 0, 0, parcel);
  });

  const confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.07, 0.11), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 220);
  confetti.frustumCulled = false;
  for (let i = 0; i < 220; i++) confetti.setColorAt(i, new THREE.Color([PINK, CYAN, '#ffd23f', '#5dd879', '#ffffff'][i % 5]));
  scene.add(confetti);
  let confettiAge = 99;

  // Weicher Schatten direkt unter den Füßen
  const blob = board(64, 64, (c) => { const f = c.createRadialGradient(32, 32, 4, 32, 32, 31); f.addColorStop(0, 'rgba(0,0,0,.6)'); f.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = f; c.fillRect(0, 0, 64, 64); });
  blob.update(1);
  const blobMaterial = new THREE.MeshBasicMaterial({ map: blob.tex, transparent: true, depthWrite: false });
  const grounded = (o, w = 0.75, d = 0.75) => { mesh(new THREE.PlaneGeometry(w, d), blobMaterial, 0, 0.014, 0, o).rotation.x = -Math.PI / 2; };
  for (const o of [host, fan, boss]) grounded(o);
  grounded(goat, 0.7, 1.3);

  // ---------- Mitspieler ----------
  const avatars = new Map();
  const nameTag = (name, color) => {
    const b = board(384, 96, (c, W, HH) => { c.font = font(46, 700); const w = Math.min(W - 8, c.measureText(name).width + 60); c.fillStyle = 'rgba(12,14,22,.75)'; c.beginPath(); c.roundRect((W - w) / 2, 8, w, 78, 39); c.fill(); c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, W / 2, 50, W - 40); });
    b.update(1);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: b.tex, transparent: true, fog: false }));
    s.scale.set(1.1, 0.275, 1);
    s.position.y = 2.08;
    return s;
  };

  // Sprechblase mit Symbol über dem Kopf
  const icons = new Map();
  const iconTexture = (icon) => {
    if (!icons.has(icon)) {
      const b = board(160, 160, (c) => { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(80, 72, 66, 0, 7); c.fill(); c.beginPath(); c.moveTo(56, 126); c.lineTo(80, 158); c.lineTo(104, 126); c.fill(); c.fillStyle = '#111'; c.font = '84px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(icon, 80, 78); });
      b.update(1);
      icons.set(icon, b.tex);
    }
    return icons.get(icon);
  };
  const GESTURES = { ...Object.fromEntries(EMOTES.map((e) => [e.id, e])), offer: { icon: '✋', time: 3 }, five: { icon: '✨', time: 0.8 }, push: { time: 0.4 }, stumble: { time: 0.6 } };
  const gestures = new Map(); // Spieler-ID -> { kind, at }

  let time = 0, frame = 0, crowdCheer = 0, lastMood = 1, lastNews = 0, hostTurn = 0, shake = 0, power = 1, lastDt = 0;
  const pressed = {};
  const dummy = new THREE.Object3D();

  function update(v, dt, me) {
    time += dt;
    lastDt = dt;
    const find = (type) => v?.mishaps?.find((m) => m.type === type), on = (type) => find(type)?.phase === 'on';
    const running = v?.phase === 'running';
    const segment = SEGMENTS.find((g) => (v?.t ?? 0) < g.until) ?? SEGMENTS.at(-1);
    wallBoard.update(running ? segment.name : 'Live aus dem Lokalstudio', running ? segment.name : 'Live aus dem Lokalstudio');

    for (const e of (v?.news ?? []).filter((x) => x.id > lastNews).reverse()) {
      lastNews = e.id;
      if (e.type === 'applause' && e.good) { confettiAge = 0; crowdCheer = 11; }
      if (!e.good && ['parcel', 'fire'].includes(e.type)) shake = 0.5;
    }

    // Moderator
    const facing = v?.facing ?? 1, sneeze = find('sneeze'), curse = find('curse'), theGoat = find('goat');
    hostTurn = turn(hostTurn, Math.atan2(L.CAMS[facing].x - L.HOST.x, L.CAMS[facing].z - L.HOST.z), 5, dt);
    host.rotation.y = hostTurn;
    const quiet = on('boss'), h = host.userData;
    const talking = 0.3 + Math.abs(Math.sin(time * 9) * Math.sin(time * 3.1)) * 0.7, guestTalks = v?.speaker === 'guest' && !quiet;
    const gu = guest.userData;
    gu.mouth.scale.y = guestTalks ? talking : 0.2;
    gu.head.rotation.set(guestTalks ? Math.sin(time * 2.3) * 0.08 : 0, 0.35 + Math.sin(time * 0.9) * 0.1, Math.sin(time * 1.1) * 0.05);
    if (guestTalks) { // erzählt mit beiden Händen
      reach(guest, 0, -0.22 + Math.sin(time * 2.1) * 0.06, 1.14 + Math.sin(time * 2.7) * 0.09, 0.36, { shape: Math.sin(time * 1.3) > 0 ? 'open' : 'pinch', twist: -0.7 });
      reach(guest, 1, 0.22 + Math.cos(time * 1.9) * 0.06, 1.12 + Math.cos(time * 2.4) * 0.1, 0.36, { shape: Math.sin(time * 1.7) > 0 ? 'open' : 'relaxed', twist: -0.7 });
    } else sit(guest);
    settle(guest, dt, guestTalks);
    life(guest, time, dt);
    const hostTalks = !quiet && (!guestTalks || curse);
    h.mouth.scale.y = hostTalks ? talking : 0.2;
    walk(host, 0, dt);
    h.head.rotation.set(sneeze ? -0.35 * (0.6 + Math.sin(time * 7) * 0.4) : Math.sin(time * 1.7) * 0.05, Math.sin(time * 0.8) * 0.12, Math.sin(time * 1.3) * 0.04);
    h.mood = curse ? -1 : quiet ? -0.4 : 0.4;
    if (sneeze) {
      reach(host, 1, 0.05, 1.5 + Math.sin(time * 7) * 0.03, 0.27, { shape: 'pinch', out: 1.1 });
      reach(host, 0, -0.3, 1.25, 0.3, { shape: 'open' });
    } else if (curse) for (const i of [0, 1]) reach(host, i, (i ? 1 : -1) * 0.3, 1.38 + Math.sin(time * 22 + i) * 0.02, 0.32, { shape: 'fist' });
    else if (quiet) for (const i of [0, 1]) reach(host, i, (i ? 1 : -1) * 0.05, 1.02, 0.26);
    else { // Moderationskarten in der einen Hand, mit der anderen wird gestikuliert
      reach(host, 0, -0.13, 1.16 + Math.sin(time * 1.9) * 0.015, 0.34, { shape: 'pinch' });
      const beat = Math.floor(time / 1.6) % 4;
      reach(host, 1, 0.26 + Math.sin(time * 2.3) * 0.05, (hostTalks ? 1.24 : 1.08) + Math.cos(time * 2.9) * 0.06, 0.38, { shape: ['open', 'point', 'pinch', 'relaxed'][beat], twist: beat === 0 ? -0.8 : 0 });
    }
    cards.visible = !sneeze && !curse && !quiet;
    settle(host, dt, `${!!sneeze}${!!curse}${quiet}`);
    life(host, time, dt);
    faceMaterial.color.lerp(curse ? ANGRY : CALM, 1 - Math.exp(-4 * dt));
    const text = sneeze ? 'Ha … haa … haaa …' : curse ? 'Verd… also … grrr!' : on('goat') && theGoat.eaten > 0.15 ? 'Äh … ähm … tja …' : on('boss') ? 'Guten Abend, Chef!' : '';
    bubble.update(text, text);
    bubbleSprite.visible = !!text;
    guest.visible = !running || segment.name === 'Studiogast' || segment.name === 'Finale';

    // Kameras
    cams.forEach((c, i) => {
      const st = v?.cams?.[i] ?? {}, blink = Math.sin(time * 14) > 0;
      c.tally.visible = st.broken ? blink : (v?.live ?? 1) === i;
      c.goo.visible = !!st.dirty;
      const tilt = c.aim(st.aim ?? 'host', dt);
      c.body.rotation.x = damp(c.body.rotation.x, st.broken ? 0.5 : tilt, 6, dt);
      c.body.rotation.z = damp(c.body.rotation.z, st.broken ? 0.3 : 0, 6, dt);
      feeds[i].material.map = st.broken ? noise.tex : c.target.texture;
      feeds[i].goo.visible = !!st.dirty;
      frames[i].visible = (v?.live ?? 1) === i;
      cutButtons[i].material.color.set(frames[i].visible ? '#ff2a3a' : '#7b80a0').multiplyScalar(frames[i].visible ? 2 : 0.5);
    });
    const liveCam = v?.live ?? 1, map = feeds[liveCam].material.map;
    if (live.map !== map) { live.map = map; live.needsUpdate = true; }
    liveScreen.goo.visible = boothScreen.goo.visible = !!v?.cams?.[liveCam].dirty;
    promptText.update(Math.ceil((theGoat?.eaten ?? 0) * 5), theGoat?.eaten ?? 0);

    // Publikum
    const mood = v?.mood ?? 1;
    if (mood > lastMood + 0.2) crowdCheer = 2.4;
    lastMood = mood;
    crowdCheer = Math.max(0, crowdCheer - dt);
    applauseBoard.update(crowdCheer > 0 || on('applause'), crowdCheer > 0 || on('applause'));
    leverArm.rotation.z = damp(leverArm.rotation.z, crowdCheer > 1.6 ? -0.9 : 0.5, 10, dt);
    crowdLight.intensity = damp(crowdLight.intensity, (16 + mood * 30) * power, 3, dt);
    for (const p of crowd) {
      const u = p.userData, o = u.offset, sleepy = on('applause') || mood < 0.25 ? 1 : Math.max(0, 0.55 - mood);
      u.head.rotation.x = damp(u.head.rotation.x, crowdCheer ? 0 : sleepy * 0.75, 3, dt);
      u.head.rotation.z = Math.sin(time * 0.8 + o) * 0.08;
      const clap = Math.sin(time * 17 + o * 5) * 0.5 + 0.5, wild = Math.sin(o * 41) > 0.45;
      u.sleepy = damp(u.sleepy, crowdCheer ? 0 : sleepy, 3, dt);
      u.mood = crowdCheer ? 1 : 0.2;
      u.mouth.scale.y = crowdCheer ? 0.6 + clap * 0.3 : sleepy > 0.8 ? 0.45 : 0.2;
      const lift = u.lift = damp(u.lift ?? 0, crowdCheer ? 1 : 0, 8, dt);
      for (const i of [0, 1]) { // sonst Hände im Schoß, beim Applaus klatschen die meisten und manche jubeln
        const side = i ? 1 : -1, gap = 0.035 + clap * 0.12;
        if (wild) reach(p, i, side * (0.13 + lift * 0.18), 0.98 + lift * (0.78 + clap * 0.1), 0.3 - lift * 0.15, { twist: lift * 1.5, out: 0.9 });
        else reach(p, i, side * (0.13 + (gap - 0.13) * lift), 0.98 + lift * 0.28, 0.3 + lift * 0.06, { out: 0.9 });
      }
      life(p, time, dt);
    }

    // Feuer
    const fire = find('fire'), heat = !fire ? 0 : fire.phase === 'warn' ? 0.12 : 0.6 + 0.6 * (1 - fire.left / fire.total);
    fireLight.intensity = heat * (26 + Math.sin(time * 23) * 7);
    for (const f of flames) {
      const u = f.userData, k = (u.k + time * (u.smoke ? 0.25 : 0.9)) % 1, show = u.smoke ? !!fire : heat > 0.2;
      f.visible = show;
      if (!show) continue;
      const size = u.smoke ? 0.3 + k * 1.1 : (1 - k) * 0.65 * heat + 0.05;
      f.position.set(L.STOVE.x + u.x * (1 + k), 1.25 + k * (u.smoke ? 2.3 : 1.2 * heat), L.STOVE.z + u.z);
      f.scale.setScalar(size);
      f.material.opacity = u.smoke ? (1 - k) * 0.3 : 0.85;
      if (u.smoke) f.material.color.set('#6b6d78'); else f.material.color.setHSL(0.1 - k * 0.1, 1, 0.55).multiplyScalar(1.7);
    }
    const held = (v?.players ?? []).map((p) => p.item);
    wallExtinguisher.visible = !held.includes('extinguisher');
    shelfProps.forEach((p, i) => { p.visible = !held.includes(PROPS[i].id); });
    myHand(me && !me.lobby ? v.players.find((p) => p.id === me.id)?.item ?? null : null);
    const want = PROPS.find((p) => p.id === find('prop')?.want)?.name;
    cue.update(want ?? '', want);

    // Strom
    const blackout = find('blackout'), dark = blackout?.phase === 'on';
    const flicker = blackout?.phase === 'warn' ? (Math.sin(time * 41) * Math.sin(time * 17) > 0.1 ? 0.35 : 1) : 1;
    power = damp(power, dark ? 0.14 : 1, dark ? 14 : 5, dt);
    for (const [lamp, base] of lamps) if (lamp !== crowdLight) lamp.intensity = base * power * flicker;
    scene.environmentIntensity = 0.42 * power * flicker;
    drift(time, power, reduced.matches);
    wallScreen.color.set('#b9b9c4').multiplyScalar(power * flicker);
    emergency.intensity = (1 - power) * (22 + Math.sin(time * 5) * 12);
    backEmergency.intensity = emergency.intensity * 0.8;
    fuses.forEach((f, i) => {
      const fresh = dark && v.t - (blackout.fuses[i] ?? -1e9) < 2500;
      f.arm.rotation.z = damp(f.arm.rotation.z, dark && !fresh ? -0.8 : 0.6, 14, dt);
      f.lamp.material.color.set(!dark ? '#3ecf5a' : fresh ? '#ffc23d' : '#ff2a2a').multiplyScalar(dark && !fresh && Math.sin(time * 10) > 0 ? 3 : 1.4);
    });
    coffeeLamp.material.color.set((v?.t ?? 0) >= (v?.coffeeAt ?? 0) ? '#3ecf5a' : '#ff2a2a').multiplyScalar(1.6);

    // Superfan
    const theFan = find('fan');
    if (theFan?.phase === 'on') {
      if (!fan.visible) { fan.visible = true; fan.position.set(theFan.x, 0, theFan.z); }
      moveModel(fan, theFan.x, theFan.z, dt);
      reach(fan, 1, 0.3 + Math.sin(time * 13) * 0.1, 1.84, 0.1, { shape: 'point', out: 1.4 });
      reach(fan, 0, -0.34, 1.62 + Math.sin(time * 11) * 0.08, 0.2, { shape: 'fist' });
      fan.userData.mouth.scale.y = 0.9;
      settle(fan, dt);
      life(fan, time, dt);
    } else leave(fan, running);

    // Ziege läuft auch nach dem Ende der Panne noch sichtbar zur Tür hinaus
    if (theGoat) {
      if (theGoat.phase === 'warn') goat.visible = false;
      else {
        if (!goat.visible) { goat.visible = true; goat.position.set(theGoat.x, 0, theGoat.z); }
        moveModel(goat, theGoat.x, theGoat.z, dt, theGoat.eaten > 0 && !theGoat.holder ? Math.atan2(L.PROMPTER.x - theGoat.x, L.PROMPTER.z - theGoat.z) : null);
        const eating = theGoat.eaten > 0 && !theGoat.holder, { head, jaw, tail } = goat.userData;
        head.rotation.x = eating ? 0.15 + Math.sin(time * 5) * 0.08 : Math.sin(time * 2) * 0.05;
        head.rotation.z = theGoat.holder ? Math.sin(time * 9) * 0.15 : 0;
        jaw.rotation.set(0.05 + Math.abs(Math.sin(time * 10)) * (eating ? 0.3 : 0.04), eating ? Math.sin(time * 10) * 0.14 : 0, 0);
        tail.rotation.z = Math.sin(time * 14) * 0.4;
      }
    } else leave(goat, running);
    const holder = theGoat?.holder;
    rope.visible = !!holder;

    // Chef und Tür
    const theBoss = find('boss');
    const bossX = theBoss?.phase === 'on' ? L.BOSS_SPOT.x : 12.6;
    const bossSpeed = Math.abs(bossX - boss.position.x) > 0.05 ? 3 : 0;
    boss.position.set(damp(boss.position.x, bossX, 3.5, dt), 0, L.BOSS_SPOT.z);
    boss.visible = boss.position.x < 12.4;
    walk(boss, bossSpeed, dt);
    boss.userData.head.rotation.y = Math.sin(time * 1.4) * 0.9;
    boss.userData.mood = -0.8;
    if (!bossSpeed) { // eine Faust in die Hüfte, die andere Hand ans Kinn
      reach(boss, 0, -0.2, 0.92, 0.2, { shape: 'fist', out: 2 });
      reach(boss, 1, 0.13, 1.42 + Math.sin(time * 3) * 0.01, 0.25, { shape: 'pinch' });
    }
    settle(boss, dt, bossSpeed);
    life(boss, time, dt);
    const open = theBoss?.phase === 'on' || on('goat') || (goat.visible && !theGoat) || (fan.visible && (!theFan || theFan.left > theFan.total - 2500)) || boss.visible;
    door.position.z = damp(door.position.z, open ? 2.27 : 0.75, 6, dt);
    door.position.x = damp(door.position.x, open ? 11.3 : 11.1, 9, dt);

    // Paket
    const pack = find('parcel');
    parcel.visible = !!pack;
    if (pack) {
      const spotAt = L.PARCEL_SPOTS[pack.spot];
      parcel.position.set(spotAt.x, 0.83 + Math.abs(Math.sin(time * 16)) * 0.012, spotAt.z);
      parcel.rotation.y = [-0.5, 0.4, -2.3][pack.spot];
      hand.rotation.z = -Math.floor(time * 2) * 0.52;
      symbol.update(pack.symbol, pack.symbol);
    }
    manual.update(pack?.id ?? 0, pack);

    // Ton
    const said = curse && me?.curse;
    soundScreen.update(`${Math.round((v?.level ?? 0) * 60)}|${said ? Math.round(said.progress * 180) : ''}`, v?.level ?? 0, said);
    faders.forEach((f, i) => { f.position.z = 5.75 + Math.sin(time * (0.5 + i * 0.13) + i) * 0.1; });
    soundButtons.laugh.material.emissiveIntensity = (v?.t ?? 0) >= (v?.laughAt ?? 0) ? 0.45 : 0;
    for (const [name, b] of Object.entries({ ...soundButtons, cut0: cutButtons[0], cut1: cutButtons[1], cut2: cutButtons[2] })) {
      pressed[name] = Math.max(0, (pressed[name] ?? 0) - dt);
      b.position.y = damp(b.position.y, pressed[name] ? 1.015 : 1.05, 30, dt);
    }
    if (frame % 4 === 0) noise.update(frame);

    // Mitspieler
    const seen = new Set();
    for (const p of v?.players ?? []) {
      if (p.id === me?.id && !me.lobby) continue;
      seen.add(p.id);
      let a = avatars.get(p.id);
      if (!a) {
        a = person({ ...looks(p), headset: p.color });
        grounded(a);
        a.add(nameTag(p.name, p.color));
        a.userData.hold = makeHand(a, 0.17, 1.02, 0.44);
        const icon = a.userData.icon = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, fog: false }));
        icon.position.y = 1.6;
        icon.center.set(-0.45, 0.1); // rechts neben dem Kopf, egal von wo man schaut
        a.add(icon);
        a.position.set(p.x, 0, p.z);
        scene.add(a);
        avatars.set(p.id, a);
      }
      a.userData.hold(p.item);
      let { x, z } = p;
      if (v.phase === 'lobby') { // Gruppenbild neben der Karte
        const i = v.players.indexOf(p), row = Math.floor(i / 4), columns = Math.min(4, v.players.length - row * 4);
        x = 4.65 + ((columns - 1) / 2 - i % 4) * 0.95 + row * 0.4;
        z = 2 + row * 1.1;
      }
      moveModel(a, x, z, dt, p.yaw + Math.PI);
      const act = gestures.get(p.id), k = act ? time - act.at : 0, gesture = act && k < GESTURES[act.kind].time ? GESTURES[act.kind] : null;
      pose(a, gesture ? act.kind : null, k);
      a.userData.mouth.scale.y = gesture && ['dance', 'help', 'stumble', 'five'].includes(act.kind) ? 0.7 : 0.2;
      if (!gesture && p.item) { reach(a, 1, 0.21, 1.02, 0.4, { shape: 'grip' }); if (p.item === 'extinguisher') reach(a, 0, 0.02, 1.2, 0.36, { shape: 'grip' }); }
      if (!gesture && holder && holder === p.id) for (const i of [0, 1]) reach(a, i, i ? 0.1 : -0.02, 0.98 + i * 0.05, 0.42, { shape: 'fist' });
      settle(a, dt, `${gesture && act.kind}${p.item}${holder === p.id}`, !!gesture && ['five', 'push', 'stumble'].includes(act.kind));
      life(a, time, dt);
      a.userData.icon.visible = !!gesture?.icon;
      if (gesture?.icon) {
        const map = iconTexture(gesture.icon), m = a.userData.icon.material;
        if (m.map !== map) { m.map = map; m.needsUpdate = true; }
        a.userData.icon.scale.setScalar(0.5 * (reduced.matches ? 1 : 1 - Math.exp(-14 * k)) + 0.001);
      }
    }
    for (const [id, a] of avatars) if (!seen.has(id)) { scene.remove(a); avatars.delete(id); }
    if (holder) {
      const from = holder === me?.id ? v1.set(me.x + 0.25 * Math.cos(me.yaw), 1.05, me.z - 0.25 * Math.sin(me.yaw)) : v1.copy(avatars.get(holder)?.position ?? goat.position).setY(1);
      const at = rope.geometry.attributes.position;
      at.setXYZ(0, from.x, from.y, from.z);
      at.setXYZ(1, goat.position.x, 0.95, goat.position.z);
      at.needsUpdate = true;
    }

    // Konfetti
    confettiAge += dt;
    confetti.visible = confettiAge < 7;
    if (confetti.visible) {
      for (let i = 0; i < 220; i++) {
        const r = (n) => { const q = Math.sin(i * n) * 43758.5; return q - Math.floor(q); };
        dummy.position.set(-1 + r(12.9) * 11 + Math.sin(time * 2 + i) * 0.2, Math.max(0.05, 4.4 - confettiAge * (0.8 + r(4.1)) + r(7.7)), -5 + r(78.2) * 9);
        dummy.rotation.set(time * 3 + i, time * 2 + i, 0);
        dummy.updateMatrix();
        confetti.setMatrixAt(i, dummy.matrix);
      }
      confetti.instanceMatrix.needsUpdate = true;
    }

    // Blick
    if (me && !me.lobby) {
      shake = Math.max(0, shake - dt);
      const s = reduced.matches ? 0 : shake * 0.06, bob = reduced.matches ? 0 : Math.sin(me.stride * 5) * 0.022 * Math.min(1, me.speed);
      camera.position.set(me.x + Math.sin(time * 71) * s, 1.62 + bob + Math.sin(time * 83) * s, me.z);
      camera.rotation.set(me.pitch, me.yaw, 0);
    } else {
      // Karten stehen links, das Motiv deshalb rechts im Bild
      const sway = reduced.matches ? 0 : Math.sin(time * 0.3), group = v?.phase === 'lobby', wide = innerWidth > 900;
      if (group) { camera.position.set(5 + sway * 0.2, 1.6, -3.5); camera.lookAt(wide ? 6.9 : 5, 1.15, 3); }
      else { camera.position.set(3.6 + sway * 0.5, 1.75, -1.1); camera.lookAt(wide ? 3.3 : 5, 1.5, -5.4); }
    }
    const mine = me && !me.lobby && running ? v.players.find((p) => p.id === me.id) : null, my = mine && gestures.get(me.id), myAge = my ? time - my.at : 0;
    myHands.update(mine ? { ...looks(mine), item: mine.item, goat: !!holder && holder === me.id, target: me.target, hold: me.holding, gesture: my && myAge < GESTURES[my.kind].time ? my.kind : null, k: myAge, speed: me.speed, stride: me.stride } : null, dt);
    if (my?.kind === 'bow' && myAge < 1.8 && !reduced.matches) { const b = Math.sin(myAge / 1.8 * Math.PI); camera.rotation.x -= b * 0.6; camera.position.y -= b * 0.18; } // der Kopf geht mit
    const menu = !me || me.lobby, fov = menu ? 50 : playerFov;
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    for (const c of cams) c.body.parent.visible = !menu;
    prompter.visible = !menu;
  }

  // Wer rausfliegt, läuft noch sichtbar zur Tür
  function leave(o, running) {
    if (!o.visible) return;
    const d = Math.hypot(13 - o.position.x, L.EXIT.z - o.position.z);
    if (d < 0.2 || !running) o.visible = false;
    else moveModel(o, o.position.x + (13 - o.position.x) / d * Math.min(d, 0.5), o.position.z + (L.EXIT.z - o.position.z) / d * Math.min(d, 0.5), lastDt);
  }

  function moveModel(o, x, z, dt, face = null) {
    const px = o.position.x, pz = o.position.z;
    o.position.x = damp(px, x, 12, dt);
    o.position.z = damp(pz, z, 12, dt);
    const dx = o.position.x - px, dz = o.position.z - pz, speed = dt ? Math.hypot(dx, dz) / dt : 0;
    if (face !== null) o.rotation.y = turn(o.rotation.y, face, 12, dt);
    else if (speed > 0.25) o.rotation.y = turn(o.rotation.y, Math.atan2(dx, dz), 9, dt);
    if (o.userData.arms) { o.userData.pace = damp(o.userData.pace ?? 0, Math.min(4, speed), 14, dt); walk(o, o.userData.pace, dt); }
    else { o.userData.phase += dt * speed * 5; o.userData.legs.forEach((l, i) => { const q = o.userData.phase + (i % 3 ? Math.PI : 0), size = Math.min(0.5, speed * 0.3); l.rotation.x = Math.sin(q) * size; o.userData.knees[i].rotation.x = Math.max(0, -Math.cos(q)) * size * 1.8; }); }
  }

  // Die drei Studiokameras filmen wirklich. Pro Bild nur eine, und nur wenn jemand sie auf einem Monitor sehen kann.
  function renderFeeds(i) {
    screens.visible = false;
    confetti.visible &&= quality === 'high';
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    cams[i].body.visible = false;
    renderer.setRenderTarget(cams[i].target);
    renderer.render(scene, cams[i].eye);
    renderer.setRenderTarget(null);
    cams[i].body.visible = true;
    renderer.shadowMap.autoUpdate = auto;
    screens.visible = true;
  }

  return {
    camera,
    gesture(id, kind) { if (GESTURES[kind]) gestures.set(id, { kind, at: time }); },
    press(name) { pressed[name] = 0.12; myHands.tap(); },
    setFov(f) { playerFov = f; },
    setQuality(q) {
      quality = q;
      renderer.shadowMap.enabled = q === 'high';
      scene.traverse((o) => { for (const m of [o.material].flat()) if (m) m.needsUpdate = true; });
      resize();
    },
    // Alles, was man gerade anfassen kann
    targets(v, me) {
      const list = [], put = (id, label, x, y, z, more) => list.push({ id, label, pos: new THREE.Vector3(x, y, z), range: 2.3, ...more });
      const on = (type) => v.mishaps.find((m) => m.type === type && m.phase === 'on');
      const player = v.players.find((p) => p.id === me.id);
      L.CUT_BUTTONS.forEach((b, i) => put(`cut${i}`, `Auf Kamera ${i + 1} schalten`, b.x, 1.05, b.z));
      put('quieter', 'Leiser', L.QUIETER.x, 1.05, L.QUIETER.z);
      put('louder', 'Lauter', L.LOUDER.x, 1.05, L.LOUDER.z);
      put('beep', 'Piep', L.BEEP.x, 1.05, L.BEEP.z);
      put('lever', 'Publikum anheizen', L.LEVER.x, 1.2, L.LEVER.z);
      v.cams.forEach((c, i) => {
        if (c.broken) put(`cam${i}`, 'Kamera reparieren', L.CAMS[i].x, L.CAMS[i].h, L.CAMS[i].z, { hold: 1.4 });
        else if (c.dirty) put(`cam${i}`, 'Linse putzen', L.CAMS[i].x, L.CAMS[i].h, L.CAMS[i].z, { hold: 1.4 });
        else if (c.aim === 'guest') put(`aim${i}`, 'Auf den Moderator schwenken', L.CAMS[i].x, L.CAMS[i].h, L.CAMS[i].z);
        else if (SEGMENTS.find((g) => v.t < g.until)?.guest) put(`aim${i}`, 'Auf den Studiogast schwenken', L.CAMS[i].x, L.CAMS[i].h, L.CAMS[i].z);
      });
      const g = on('goat');
      if (g && !g.holder) put('goat', 'Ziege packen', g.x, 0.8, g.z, { range: 2.8 });
      if (on('fire')) {
        if (player?.item === 'extinguisher') put('fire', 'Löschen', L.STOVE.x, 1.2, L.STOVE.z, { range: 3, hold: 1.2 });
        else if (!v.players.some((p) => p.item === 'extinguisher')) put('extinguisher', 'Feuerlöscher nehmen', -2.72, 1.1, L.EXTINGUISHER.z);
      }
      if (on('prop')) {
        L.SHELF_SPOTS.forEach((p, i) => { if (shelfProps[i].visible) put(`prop${i}`, `${PROPS[i].name} nehmen`, p.x, p.y, p.z, { tight: true }); });
        if (PROPS.some((p) => p.id === player?.item)) put('host', `${PROPS.find((p) => p.id === player.item).name} überreichen`, L.HOST.x, 1.4, L.HOST.z, { range: 2.7 });
      }
      if (on('blackout')) L.FUSES.forEach((f, i) => put(`fuse${i}`, 'Sicherung umlegen', f.x, 1.4, f.z));
      const runner = on('fan');
      if (runner) put('fan', 'Superfan fangen', fan.position.x, 1.1, fan.position.z, { range: 2.2, wide: true });
      if (v.t >= v.coffeeAt) put('coffee', 'Kaffee trinken (macht schnell)', L.COFFEE.x, 1.1, L.COFFEE.z);
      if (v.t >= v.laughAt) put('laugh', 'Lacher einspielen', L.LAUGH.x, 1.05, L.LAUGH.z);
      if (on('parcel')) {
        parcel.updateMatrixWorld();
        cables.forEach((c, i) => {
          const p = parcel.localToWorld(new THREE.Vector3(-0.24 + i * 0.16, 0.02, 0.36));
          list.push({ id: `cable${i}`, label: `${COLORS[i]}es Kabel durchtrennen`, pos: p, range: 1.9, tight: true });
        });
      }
      return list;
    },
    render(v, dt, me) {
      frame++;
      update(v, dt, me);
      const room = me && !me.lobby && L.roomOf(me.x, me.z);
      if (room === 'control' && frame % 2 === 0) renderFeeds(frame / 2 % 3);
      if (room === 'booth' && frame % 6 === 0) renderFeeds(v?.live ?? 1); // nur das Sendebild, im Takt der Regie
      if (quality === 'high') composer.render(dt); else renderer.render(scene, camera);
    },
    resize,
  };
}
