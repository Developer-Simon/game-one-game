// Die 3D-Welt: baut das Studio einmal auf und zeigt danach nur noch den Spielstand an.
import * as THREE from 'three';
import * as L from './layout.js';
import { COLORS, PROPS } from './mishaps.js';
import { segmentAt } from './rundown.js';
import { HAIRS, life, mat, mesh, person, rbox, reach, settle, sit, SKINS, walk } from '../../core/figure.js';
import { createAvatars, damp, moveModel, turn } from '../../core/avatars.js';
import { createLooks } from '../../core/looks.js';
import { goat as makeGoat, item } from './props.js';
import { board, font } from '../../core/textures.js';
import { createStage } from '../../core/stage.js';
import { decorate } from './decor.js';
import { createHands } from '../../core/hands.js';
import { handGoals } from './handposes.js';
import { groupSpot } from '../../core/lobby.js';
import { createCinema } from './cinema.js';
import { lineNow, presenter, prompted, WHY } from './standin.js';
import { offAir } from './clip.js';
import { createStreet } from './street.js';
import { board as streetBoard, LADY as REPORTER_LADY, onAir, reporter } from './outside.js';
import { held, isOpen } from './doors.js';
import { callOf } from './juggle.js';
import { clock } from './rules.js';
import { canCall, onBreak } from './adbreak.js';
import { drawAdCard } from './adcard.js';
import { board as guestBoard, onChair } from './guest.js';
import { board as weatherBoard, isTool, POUR, running as blowing, TOOLS } from './weather.js';
import { board as quizBoard, deskOf, signOf } from './contest.js';
import { heldBy, NAMES } from './change.js';
import { offers } from './carry.js';
import { createPointe } from './pointe.js';
import { FIELD, freshCams, lens, opOf } from './cameras.js';
import { front, JOBS, onMark } from './actor.js';
import { board as cookBoard, FEED, SMOKE } from './cooking.js';
import { createSets, createWeather } from './sets.js';

const CABLE_COLORS = { Rot: '#ff4a3d', Blau: '#3b8cff', Grün: '#3ecf5a', Gelb: '#ffcf33' };
const CALM = new THREE.Color(SKINS[0]), ANGRY = new THREE.Color('#ff4a3a');
const PINK = '#ff3d8b', CYAN = '#2fd4ff';
const glow = (color, strength = 1.6) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength) });
const HEAT = -0.55; // Hitzeregler, gemessen von der Mitte des Herds
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

export function createWorld(canvas, { looks = createLooks() } = {}) {
  const studio = createStage(canvas);
  const { renderer, scene, camera, resize } = studio;
  let playerFov = 62;
  const lamps = []; // alles, was bei Stromausfall ausgeht

  // ---------- Räume ----------
  const add = (geometry, material, x, y, z, shadow = true) => {
    const m = mesh(geometry, material, x, y, z, scene);
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  };
  const panel = (w, h, material, x, y, z, ry = 0) => { const m = add(new THREE.PlaneGeometry(w, h), material, x, y, z, false); m.rotation.y = ry; return m; };
  const floor = (x1, z1, x2, z2, material) => { const m = add(new THREE.PlaneGeometry(x2 - x1, z2 - z1), material, (x1 + x2) / 2, 0, (z1 + z2) / 2, false); m.rotation.x = -Math.PI / 2; };
  floor(-3, -7, 13, 7, mat('#59607e', { tex: 'vinyl', roughness: 0.3, metalness: 0.1 }));
  floor(-9, -7, -3, 0, mat('#5d4691', { tex: 'carpet', roughness: 1 }));
  floor(-9, 0, -3, 7, mat('#2f7278', { tex: 'carpet', roughness: 1 }));
  floor(12.8, -0.3, 16, 1.8, mat('#6b5a48'));
  const H = 4.6;
  const wall = mat('#6a74a6', { tex: 'plaster', roughness: 0.92 });
  for (const [x1, z1, x2, z2] of L.WALLS) add(new THREE.BoxGeometry(x2 - x1, H, z2 - z1), wall, (x1 + x2) / 2, H / 2, (z1 + z2) / 2);
  for (const z of [-1.65, 1.65]) add(new THREE.BoxGeometry(0.2, H - 2.3, 1.5), wall, -3, (H + 2.3) / 2, z); // Türstürze
  add(new THREE.BoxGeometry(0.2, H - 2.4, 1.5), wall, L.GATE.x, (H + 2.4) / 2, 0.75);
  const roof = add(new THREE.PlaneGeometry(22.4, 14.4), mat('#12141f', { tex: 'plaster' }), 2, H, 0, false);
  roof.rotation.x = Math.PI / 2;
  const strip = (w, d, color, x, y, z) => mesh(new THREE.BoxGeometry(w, 0.05, d), glow(color), x, y, z, scene);
  strip(6, 0.04, PINK, -6, 2.9, -6.96); strip(0.04, 7, PINK, -8.96, 2.9, -3.5);
  strip(6, 0.04, CYAN, -6, 2.9, 6.96); strip(0.04, 7, CYAN, -8.96, 2.9, 3.5);
  strip(0.04, 4.5, PINK, -2.86, 3.4, -4.7); strip(0.04, 4.5, CYAN, -2.86, 3.4, 4.7); strip(0.04, 6.8, PINK, 12.96, 3.4, -3.6); strip(0.04, 5.3, CYAN, 12.96, 3.4, 4.3);

  const sign = (text, color, x, y, z, ry, w = 1.7) => {
    const b = board(512, 128, (c, W, HH) => { c.fillStyle = '#11131c'; c.beginPath(); c.roundRect(0, 0, W, HH, 34); c.fill(); c.fillStyle = color; c.font = font(68, 800); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, W / 2, HH / 2 + 4, W - 40); });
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
  for (const l of [point('#ffe9d6', 27, 5, 3.6, -1.2, 14), point('#ff9ac8', 13, -6, 3.4, -3.2), point('#8fe9ff', 13, -6, 3.4, 3.2)]) lamps.push([l, l.intensity]);
  const emergency = point('#ff2a2a', 0, 5, 3.6, 0, 16), backEmergency = point('#ff2a2a', 0, -6.5, 3.4, 0, 10); // die zweite für Regie und Ton
  for (const z of [-2.6, 1.6]) { const bar = mesh(new THREE.CylinderGeometry(0.05, 0.05, 15.6), mat('#8a90a6', { tex: 'metal', metalness: 0.9, roughness: 0.35 }), L.HOST.x, 4.35, z, scene); bar.rotation.z = Math.PI / 2; }

  const weather = createWeather(scene, { sign, point });

  // ---------- Bühne ----------
  const stage = add(new THREE.BoxGeometry(15.6, 0.08, 3.6), mat('#b27a4e', { tex: 'wood', roughness: 0.34 }), L.HOST.x, 0.02, -5.2);
  stage.castShadow = false;
  strip(15.6, 0.04, PINK, L.HOST.x, 0.07, -3.38);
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

  // Kulissen auf Rollen und der Raum dahinter
  const sets = createSets(scene, { board, font, sign, wall }), kitchen = sets.groups.kitchen;
  lamps.push([sets.bulb, sets.bulb.intensity]);
  mesh(rbox(1.8, 0.92, 0.95, 0.07), mat('#7fc0c2', { tex: 'tiles', roughness: 0.22 }), 0, 0.5, 0, kitchen);
  mesh(rbox(1.86, 0.06, 1, 0.02), mat('#4a4f5e', { tex: 'metal', roughness: 0.25, metalness: 0.7 }), 0, 0.98, 0, kitchen);
  const pot = mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.26, 24), mat('#d3d8e2', { tex: 'metal', metalness: 0.65, roughness: 0.28 }), 0, 1.14, 0, kitchen);
  mesh(new THREE.TorusGeometry(0.24, 0.02, 8, 24), mat('#8d93a0', { metalness: 0.9, roughness: 0.3 }), 0, 1.27, 0, kitchen).rotation.x = Math.PI / 2;
  const knobs = [-0.6, -0.4].map((x) => mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 12), glow('#ff6a3d'), x, 1.02, 0.35, kitchen));
  const heatKnob = mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.05, 20), glow('#ff6a3d'), HEAT, 1.03, -0.3, kitchen); // Drehknopf auf der Seite des Kochs
  mesh(rbox(0.012, 0.012, 0.13, 0.004), mat('#ffffff'), 0, 0.03, 0, heatKnob);
  kitchen.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });

  add(rbox(0.95, 0.42, 0.9, 0.14), mat('#2fb0a8', { tex: 'velvet', roughness: 0.9 }), L.GUEST.x, 0.3, L.GUEST.z);
  add(rbox(0.95, 0.75, 0.22, 0.1), mat('#2fb0a8', { tex: 'velvet', roughness: 0.9 }), L.GUEST.x, 0.7, L.GUEST.z - 0.42);
  for (const s of [-1, 1]) add(rbox(0.17, 0.62, 0.86, 0.08), mat('#2fb0a8', { tex: 'velvet', roughness: 0.9 }), L.GUEST.x + s * 0.52, 0.39, L.GUEST.z);
  const guest = person({ shirt: '#f2b134', pants: '#7a2f4f', hair: '#c9c5bd', style: 'bun', cloth: 'knit', glasses: true });
  sit(guest); guest.position.set(L.GUEST.x, -0.2, L.GUEST.z + 0.17); scene.add(guest);

  // Kochmütze: für den Koch aus der Kantine und für jeden, der am Herd steht
  const chefHat = (o) => {
    const g = new THREE.Group(), white = mat('#ffffff', { tex: 'knit', roughness: 0.9 });
    mesh(new THREE.CylinderGeometry(0.15, 0.145, 0.13, 24), white, 0, 0, 0, g);
    for (let i = 0; i < 6; i++) mesh(new THREE.SphereGeometry(0.095, 14, 10), white, Math.cos(i * 1.05) * 0.095, 0.11, Math.sin(i * 1.05) * 0.095, g);
    mesh(new THREE.SphereGeometry(0.11, 14, 10), white, 0, 0.15, 0, g);
    g.position.set(0, 0.24, -0.01);
    o.userData.head.add(g);
    return g;
  };
  const chef = person({ shirt: '#f4f4f0', pants: '#33363f', hair: '#3a2a20', cloth: 'weave', skin: SKINS[2] });
  chefHat(chef);
  chef.visible = false;
  scene.add(chef);
  // Die Praktikanten vom Umbau stehen zu zweit 0,7 m auseinander, wenn sie einspringen
  const interns = [person({ shirt: '#2fd4ff', pants: '#23263a', hair: '#7a4a2a', cloth: 'knit' }), person({ shirt: '#ffb000', pants: '#2b2f44', hair: '#1b1c26', style: 'spiky', cloth: 'knit' })];
  for (const p of interns) { p.visible = false; scene.add(p); }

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
  const drawBubble = (c, W, HH, text) => {
    c.fillStyle = '#fff'; c.beginPath(); c.roundRect(4, 4, W - 8, HH - 50, 44); c.fill();
    c.beginPath(); c.moveTo(W / 2 - 26, HH - 48); c.lineTo(W / 2 + 26, HH - 48); c.lineTo(W / 2, HH - 6); c.fill();
    c.fillStyle = '#15161d'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(64, 800); c.fillText(text, W / 2, HH / 2 - 20);
  };
  const bubble = board(640, 200, drawBubble);
  const bubbleSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubble.tex, color: '#d8d8de', fog: false }));
  bubbleSprite.scale.set(2, 0.625, 1);
  bubbleSprite.position.set(5, 2.55, -5);
  scene.add(bubbleSprite);
  // Sprechblase der Helfer, die nicht der Moderator sind (Frau Krawuttke, Koch, Praktikanten)
  const helpBubble = board(640, 200, drawBubble);
  const helpSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: helpBubble.tex, color: '#d8d8de', fog: false }));
  helpSprite.scale.set(2, 0.625, 1);
  helpSprite.visible = false;
  scene.add(helpSprite);
  // Wer für den Moderator einspringt: sein Text mit der Lücke, und vorher ein Schild am leeren Tisch
  const standLine = board(1024, 190, (c, W, HH, text) => {
    c.fillStyle = '#fff'; c.beginPath(); c.roundRect(4, 4, W - 8, HH - 50, 44); c.fill();
    c.beginPath(); c.moveTo(W / 2 - 26, HH - 48); c.lineTo(W / 2 + 26, HH - 48); c.lineTo(W / 2, HH - 6); c.fill();
    c.fillStyle = '#15161d'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(58, 800); c.fillText(text, W / 2, HH / 2 - 22, W - 60);
  });
  const standSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: standLine.tex, color: '#d8d8de', fog: false }));
  standSprite.scale.set(3, 0.557, 1);
  standSprite.position.set(L.HOST.x, 2.4, L.HOST.z + 0.2);
  scene.add(standSprite);
  const vacant = sign('ERSATZ GESUCHT', '#ffd23f', L.HOST.x, 1.75, L.HOST.z + 0.35, 0, 1.6);

  // ---------- Kameras und Teleprompter ----------
  const v1 = new THREE.Vector3();
  const cams = L.CAMS.map(({ x, z, h, fov }, i) => {
    const g = new THREE.Group(), dark = mat('#1b1d28', { roughness: 0.4, metalness: 0.4 });
    g.position.set(x, 0, z);
    scene.add(g);
    for (let k = 0; k < 3; k++) { const leg = mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.2), dark, Math.sin(k * 2.09) * 0.2, 0.55 * h / 1.35, Math.cos(k * 2.09) * 0.2, g); leg.scale.y = h / 1.35; leg.rotation.set(-Math.cos(k * 2.09) * 0.33, 0, Math.sin(k * 2.09) * 0.33); }
    const body = new THREE.Group();
    body.position.y = h;
    g.add(body);
    // Mittelsäule und Kopf, damit auch hohe Kameras auf dem Stativ sitzen
    mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.4 * h, 16), dark, 0, 0.8 * h - 0.14, 0, g);
    mesh(new THREE.CylinderGeometry(0.11, 0.07, 0.08, 20), dark, 0, h - 0.21, 0, g);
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
    // Folgt weich der Richtung und dem Zoom aus dem Spielstand
    let { yaw, tilt } = freshCams()[i];
    const aim = (st, dt, own) => { // own: Man führt sie selbst, dann ohne Nachlauf
      yaw = own ? st.yaw : damp(yaw, st.yaw, 9, dt);
      tilt = own ? st.tilt : damp(tilt, st.tilt, 9, dt);
      if (Math.abs(eye.fov - st.fov) > 0.01) { eye.fov = own ? st.fov : damp(eye.fov, st.fov, 9, dt); eye.updateProjectionMatrix(); }
      const l = lens(i, { yaw, tilt });
      g.rotation.y = yaw; // Objektiv zeigt nach -z
      eye.position.set(...l.eye);
      eye.lookAt(v1.set(...l.look).add(eye.position));
      return l.tilt;
    };
    return { body, tally, goo, eye, target, aim };
  });
  const prompter = new THREE.Group();
  prompter.position.set(L.PROMPTER.x, 0, L.PROMPTER.z);
  prompter.rotation.y = Math.atan2(L.HOST.x - L.PROMPTER.x, L.HOST.z - L.PROMPTER.z);
  scene.add(prompter);
  mesh(new THREE.CylinderGeometry(0.03, 0.2, 1.1, 16), mat('#1b1d28'), 0, 0.55, 0, prompter);
  mesh(rbox(0.8, 0.6, 0.08), mat('#1b1d28'), 0, 1.3, 0, prompter);
  const promptText = board(256, 192, (c, W, HH, eaten, cue) => {
    c.fillStyle = '#0b0d14'; c.fillRect(0, 0, W, HH); c.fillStyle = '#fff'; c.font = font(27, 600);
    if (cue) { c.textAlign = 'center'; c.font = '84px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; c.fillText(cue.icon, W / 2, 100); c.font = font(32, 700); c.fillText(cue.name, W / 2, 160); c.textAlign = 'left'; return; }
    ['Guten Abend und', 'willkommen bei', 'Sendepause! Heute', 'mit viel Niveau', 'und ohne Ziegen.'].slice(0, Math.ceil((1 - eaten) * 5)).forEach((l, i) => c.fillText(l, 14, 38 + i * 34));
  });
  mesh(new THREE.PlaneGeometry(0.72, 0.52), new THREE.MeshBasicMaterial({ map: promptText.tex }), 0, 1.3, 0.045, prompter);

  // ---------- Publikum ----------
  const shirts = ['#d94f70', '#3a86c8', '#e8a33d', '#58a66b', '#8c62c9', '#c9cdd8'], hairs = ['#2a1d16', '#7b4a26', '#d8b25e', '#8d8f98', '#b5482a'];
  add(new THREE.BoxGeometry(13.5, 0.45, 1.6), mat('#4d3a78', { tex: 'carpet', roughness: 1 }), 5.05, 0.225, 6.1);
  for (const { x, y, z } of [...L.CROWD, { ...L.SEAT, y: 0 }]) { // auf SEAT darf sich jemand aus der Crew setzen
    add(rbox(0.72, 0.4, 0.6, 0.08), mat('#b8325a', { tex: 'velvet', roughness: 0.9 }), x, y + 0.22, z, false);
    add(rbox(0.72, 0.6, 0.14, 0.06), mat('#b8325a', { tex: 'velvet', roughness: 0.9 }), x, y + 0.62, z + 0.33, false);
  }
  const crowd = L.CROWD.map(({ i: at, row, x, y, z }) => {
    const i = at + 14, p = person({ shirt: shirts[(i * 5 + row) % 6], hair: hairs[(i * 3 + row) % 5], bald: (i + row * 3) % 7 === 5, shadow: false, simple: true, skin: SKINS[(i * 2 + row * 3) % 6], style: HAIRS[(i * 3 + row * 2) % 5], cloth: i % 3 ? 'weave' : 'knit', glasses: (i + row) % 5 === 2 });
    sit(p);
    p.position.set(x, y - 0.26, z);
    p.rotation.y = Math.PI;
    p.userData.offset = at * 0.7 + row * 2;
    p.userData.seated = true;
    scene.add(p);
    return p;
  });
  let doors = 0; // Uhr des Einlasses, läuft zwischen zwei Nachrichten vom Host weiter
  add(rbox(0.1, 0.62, 0.4, 0.04), mat('#e9edf2', { roughness: 0.3 }), -2.86, 1.25, L.LEVER.z);
  sign('PUBLIKUM', '#ffd23f', -2.88, 1.85, L.LEVER.z, Math.PI / 2, 0.9);
  const leverArm = new THREE.Group();
  leverArm.position.set(L.LEVER.x + 0.03, 1.22, L.LEVER.z);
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
  // Kamera 4 steht draußen. Ihr Monitor und ihr Knopf leuchten nur, wenn dort jemand auf Sendung gehen kann
  const street = createStreet(scene, { board, font, sign });
  const standby = board(384, 216, (c, W, HH) => { c.fillStyle = '#10131d'; c.fillRect(0, 0, W, HH); c.fillStyle = '#5d6580'; c.textAlign = 'center'; c.font = font(46, 800); c.fillText('KAMERA 4', W / 2, 104); c.font = font(28, 600); c.fillText('heute drinnen', W / 2, 150); });
  standby.update(1);
  const fieldMaterial = new THREE.MeshBasicMaterial({ map: standby.tex }), fieldFrame = mesh(rbox(1.36, 0.84, 0.06), glow('#ff2a3a', 1.8), L.FIELD_BUTTON.x, 1.85, -0.14, screens);
  const fieldScreen = monitor(1.16, L.FIELD_BUTTON.x, 1.85, fieldMaterial, -0.18, Math.PI);
  add(rbox(1.25, 0.1, 0.6, 0.04), desk, L.FIELD_BUTTON.x, 0.93, -0.43);
  for (const s of [-1, 1]) add(rbox(0.08, 0.88, 0.5), dark, L.FIELD_BUTTON.x + s * 0.54, 0.44, -0.43);
  sign('STRASSE', '#ffd23f', L.FIELD_BUTTON.x, 2.5, -0.13, Math.PI, 0.9);
  fieldScreen.goo.visible = false;
  mesh(rbox(0.36, 0.07, 0.3, 0.03), dark, L.FIELD_BUTTON.x, 1.0, L.FIELD_BUTTON.z, scene);
  const fieldButton = mesh(rbox(0.28, 0.08, 0.22, 0.03), glow('#ffd23f', 0.5), L.FIELD_BUTTON.x, 1.05, L.FIELD_BUTTON.z, scene);
  for (const [x, y, z, size] of [[L.FIELD_BUTTON.x, 1.2, L.FIELD_BUTTON.z + 0.2, 0.17], [L.FIELD_BUTTON.x + 0.48, 2.1, -0.32, 0.18]]) { const label = new THREE.Sprite(street.badge); label.scale.set(size, size, 1); label.position.set(x, y, z); (y > 2 ? screens : scene).add(label); }
  const liveScreen = monitor(2.6, -6, 3.05, live);
  sign('AUF SENDUNG', '#ff5a68', -3.95, 3.05, -6.85, 0, 1.15);
  const cutButtons = L.CUT_BUTTONS.map(({ x, z }, i) => {
    mesh(rbox(0.36, 0.07, 0.3, 0.03), dark, x, 1.0, z, scene);
    const b = mesh(rbox(0.28, 0.08, 0.22, 0.03), glow('#7b80a0', 0.5), x, 1.05, z, scene);
    const label = new THREE.Sprite(cams[i].body.children.find((o) => o.isSprite).material);
    label.scale.set(0.17, 0.17, 1); label.position.set(x, 1.26, z - 0.18); scene.add(label);
    return b;
  });

  // Joystick für die Kameras
  mesh(rbox(0.34, 0.08, 0.34, 0.04), dark, L.STICK.x, 1.01, L.STICK.z, scene);
  const stick = new THREE.Group();
  stick.position.set(L.STICK.x, 1.04, L.STICK.z);
  scene.add(stick);
  mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.2, 14), mat('#aab1c4', { metalness: 0.9, roughness: 0.3 }), 0, 0.1, 0, stick);
  mesh(new THREE.SphereGeometry(0.05, 20, 14), mat('#ff3d5a', { roughness: 0.25 }), 0, 0.22, 0, stick);
  sign('KAMERAS', '#ffffff', L.STICK.x, 1.42, L.STICK.z - 0.16, 0, 0.5);

  // ---------- Tonkabine ----------
  add(rbox(4.6, 0.12, 0.9, 0.05), desk, -6, 0.92, 5.75);
  for (const x of [-8, -4]) add(rbox(0.12, 0.88, 0.8), dark, x, 0.44, 5.75);
  const faders = [-8.17, -8.08, -7.99, -7.9, -7.81, -7.72, -6.22, -6.13, -6.04].map((x, i) => { mesh(rbox(0.02, 0.01, 0.34), dark, x, 0.99, 5.75, scene); return mesh(rbox(0.06, 0.05, 0.05, 0.015), mat(i % 2 ? CYAN : PINK), x, 1.01, 5.75, scene); }); // in den Lücken zwischen den Knöpfen
  const soundButton = (color, { x, z }, r, text) => {
    mesh(new THREE.CylinderGeometry(r + 0.04, r + 0.05, 0.06, 28), dark, x, 1, z, scene);
    const b = mesh(new THREE.CylinderGeometry(r, r, 0.09, 28), mat(color, { roughness: 0.25, emissive: color, emissiveIntensity: 0.35 }), x, 1.05, z, scene);
    sign(text, '#ffffff', x, 1.27, z + 0.22, Math.PI, text.length > 5 ? 0.52 : 0.42);
    return b;
  };
  const soundButtons = { quieter: soundButton('#3b8cff', L.QUIETER, 0.13, 'LEISER'), louder: soundButton('#ffb000', L.LOUDER, 0.13, 'LAUTER'), beep: soundButton('#ff2a3a', L.BEEP, 0.2, 'PIEP'), laugh: soundButton('#a04bff', L.LAUGH, 0.13, 'LACHER') };
  const soundScreen = board(1024, 576, (c, W, HH, level, curse) => {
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
    c.fillStyle = '#2a3044'; c.fillRect(50, 510, W - 100, 12);
    c.fillStyle = '#ff2a3a'; c.fillRect(50 + curse.start * (W - 100), 510, curse.width * (W - 100), 12);
    c.fillStyle = '#fff'; c.fillRect(50 + curse.progress * (W - 100) - 4, 500, 8, 32);
  });
  // Pegel und Sendebild gleich groß nebeneinander
  const soundMonitor = monitor(2.68, -4.55, 2.3, new THREE.MeshBasicMaterial({ map: soundScreen.tex }), 6.88, Math.PI), boothScreen = monitor(2.68, -7.45, 2.3, live, 6.88, Math.PI);
  soundMonitor.goo.visible = false;
  sign('PEGEL', '#7fe4ff', -4.55, 3.4, 6.85, Math.PI, 1.15);
  sign('AUF SENDUNG', '#ff5a68', -7.45, 3.4, 6.85, Math.PI, 1.15);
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
  // Schilder fürs Kreuzverhör, von beiden Seiten lesbar
  const signFaces = new Map();
  const signFace = (text) => {
    if (!signFaces.has(text)) {
      const b = board(512, 256, (c, W, HH) => {
        c.fillStyle = '#fbf7ec'; c.fillRect(0, 0, W, HH); c.strokeStyle = '#d81e56'; c.lineWidth = 16; c.strokeRect(8, 8, W - 16, HH - 16);
        c.fillStyle = '#15161d'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(68, 900);
        const rows = [''];
        for (const word of text.split(' ')) { const next = `${rows.at(-1)} ${word}`.trim(); if (c.measureText(next).width > W - 60) rows.push(word); else rows[rows.length - 1] = next; }
        const shown = rows.filter(Boolean);
        shown.forEach((r, i) => c.fillText(r, W / 2, HH / 2 + 4 + (i - (shown.length - 1) / 2) * 74, W - 50));
      });
      b.update(1);
      signFaces.set(text, new THREE.MeshBasicMaterial({ map: b.tex, color: '#d8d8d8' }));
    }
    return signFaces.get(text);
  };
  const signItem = (text) => {
    const g = new THREE.Group();
    mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.6, 10), mat('#a86c3f', { tex: 'grain' }), 0, 0.2, 0, g);
    mesh(rbox(0.64, 0.33, 0.02, 0.01), mat('#fbf7ec'), 0, 0.6, 0, g);
    for (const s of [1, -1]) mesh(new THREE.PlaneGeometry(0.62, 0.31), signFace(text), 0, 0.6, s * 0.012, g).rotation.y = s > 0 ? 0 : Math.PI;
    return g;
  };
  const makeHand = (parent, x, y, z, scale = 1) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(scale);
    parent.add(g);
    let shown = null;
    return Object.assign((kind) => { if (kind === shown) return; shown = kind; g.clear(); if (kind) g.add(kind.startsWith('sign:') ? signItem(kind.slice(5)) : item(kind)); }, { group: g });
  };
  const guestMic = makeHand(guest, 0.1, 1.36, 0.3);
  const myHand = makeHand(camera, 0.19, -0.185, -0.43, 0.55), myHands = createHands(camera, { goals: handGoals }), drift = decorate(scene, { board, font, kitchen });

  // ---------- Requisitenregal, Sicherungen, Kaffee ----------
  const wood = mat('#a86c3f', { tex: 'grain', roughness: 0.7 });
  for (const y of [0.1, 0.82, 1.36, 1.9]) add(rbox(0.42, 0.05, 1.5, 0.015), wood, L.SHELF.x - 0.03, y, 0);
  for (const z of [-0.74, 0.74]) add(rbox(0.42, 1.95, 0.05, 0.015), wood, L.SHELF.x - 0.03, 0.98, z);
  const standOn = (p, y) => { p.position.y = y - new THREE.Box3().setFromObject(p).min.y; return p; }; // stellt etwas auf ein Brett
  const shelfProps = L.SHELF_SPOTS.map(({ x, y, z }, i) => { const p = item(PROPS[i].id); p.position.set(x, 0, z); p.rotation.y = Math.PI / 2 * (PROPS[i].id === 'fish' ? 1 : -1); scene.add(p); return standOn(p, y > 1.2 ? 1.385 : 0.845); });
  const toolProps = TOOLS.map(({ id }, i) => { const p = item(id), at = L.TOOL_SPOTS[i]; p.position.set(at.x, 0, at.z); p.rotation.y = -Math.PI / 2; scene.add(p); return standOn(p, 0.125); });
  sign('REQUISITE', '#ffd23f', -2.6, 2.15, 0, Math.PI / 2, 1.3);
  const signHooks = L.SIGNS.map(({ x, z }) => { const g = new THREE.Group(); g.position.set(x + 0.02, 1.5, z); g.rotation.y = Math.PI / 2; g.scale.setScalar(0.72); scene.add(g); mesh(rbox(0.66, 0.35, 0.02, 0.01), mat('#3a3f52'), 0, 0, -0.03, g); return { g, face: mesh(new THREE.PlaneGeometry(0.62, 0.31), new THREE.MeshBasicMaterial(), 0, 0, 0, g) }; });
  sign('SCHILDER', '#ffd23f', -2.86, 1.95, L.SIGNS[1].z, Math.PI / 2, 1.1);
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
  // Eine Regie-Tafel an der rechten Wand: oben ein roter Streifen für die Requisite, darunter die Sendung (Teleshopping, Rezept, Steckbrief ...)
  const BAND = 136;
  const drawSegment = (c, W, h, seg) => {
    c.fillStyle = '#ffd23f'; c.fillRect(0, 0, W, h);
    c.fillStyle = '#1b1608'; c.textAlign = 'center';
    if (seg.lines) { // Steckbrief, Rezept, Wetterkarte, Reihenfolge
      c.font = font(44, 700); c.fillText(seg.title, W / 2, 56, W - 60);
      const y0 = 92, y1 = h - 14, n = seg.lines.length, gap = (y1 - y0) / n;
      const size = Math.min(n > 4 ? 44 : n > 1 ? 58 : 96, gap * 0.8);
      c.font = font(size, 700); c.textAlign = n > 1 ? 'left' : 'center';
      seg.lines.forEach((l, i) => c.fillText(l, n > 1 ? 50 : W / 2, y0 + gap * (i + 0.5) + size * 0.3, W - 90));
      return;
    }
    // Teleshopping: Angebot als Text, darunter die Preis-Kästchen
    c.font = font(34, 700); c.fillText(seg.title, W / 2, 50, W - 60);
    const boxTop = h - 96;
    let size = 64, rows;
    for (size = 64; ; size -= 4) { // kleiner werden, bis der Text über den Kästchen Platz hat
      c.font = font(size, 800);
      rows = [''];
      for (const word of seg.text.split(' ')) { const next = `${rows.at(-1)} ${word}`.trim(); if (c.measureText(next).width > W - 90) rows.push(word); else rows[rows.length - 1] = next; }
      if (96 + size + (rows.length - 1) * size * 1.15 < boxTop - 14 || size <= 30) break;
    }
    c.font = font(size, 800);
    rows.forEach((r, i) => c.fillText(r, W / 2, 96 + size + i * size * 1.15));
    seg.options.forEach((o, i) => { const x = W / 6 * (2 * i + 1); c.fillStyle = '#1b1608'; c.beginPath(); c.roundRect(x - 150, boxTop, 300, 84, 24); c.fill(); c.fillStyle = '#fff'; c.font = font(46, 800); c.fillText(o, x, boxTop + 57, 270); });
  };
  // Unten zwei Streifen, was der mittlere Knopf gerade kann: Film und Notfall-Werbung (rot, wenn die Crew überzogen ist)
  const FOOT = 60;
  const shopBoard = board(1024, 512, (c, W, HH, seg, want, film, ad) => {
    const top = want ? BAND : 0, foot = (film ? FOOT : 0) + (ad ? FOOT : 0);
    if (want) {
      c.fillStyle = '#ff3d5a'; c.fillRect(0, 0, W, BAND);
      c.fillStyle = '#fff'; c.textAlign = 'center';
      c.font = font(52, 800); c.fillText(`Er braucht: ${want}`, W / 2, 62, W - 60);
      c.font = font(30, 600); c.fillText('Regal zwischen den Türen', W / 2, 112);
    }
    if (seg) { c.save(); c.translate(0, top); drawSegment(c, W, HH - top - foot, seg); c.restore(); }
    else { c.fillStyle = '#141824'; c.fillRect(0, top, W, HH - top - foot); }
    if (!want && !seg && !film && !ad) { c.fillStyle = '#8d96b3'; c.textAlign = 'center'; c.font = font(64, 700); c.fillText('Alles nach Plan', W / 2, HH / 2 + 22); }
    let y = HH - foot;
    for (const [text, bg, fg] of [[film, '#ffd23f', '#1b1608'], [ad, '#ff3d5a', '#fff']]) {
      if (!text) continue;
      c.fillStyle = bg; c.fillRect(0, y, W, FOOT);
      c.fillStyle = fg; c.textAlign = 'center'; c.font = font(34, 800); c.fillText(text, W / 2, y + 42, W - 60);
      y += FOOT;
    }
  });
  mesh(rbox(0.08, 0.9, 1.7), dark, -3.13, 1.95, -4.4, scene);
  panel(1.6, 0.8, new THREE.MeshBasicMaterial({ map: shopBoard.tex, color: '#cfcfcf' }), -3.18, 1.95, -4.4, -Math.PI / 2);
  const priceButtons = L.PRICES.map(({ x, z }) => { mesh(rbox(0.06, 0.24, 0.34, 0.02), dark, x + 0.03, 1.3, z, scene); return mesh(rbox(0.08, 0.16, 0.26, 0.03), glow('#7b80a0', 0.5), x - 0.02, 1.3, z, scene); });
  const midButton = priceButtons[1]; // der mittlere Knopf: Film, Preis und Notfall-Werbung
  const soldProps = PROPS.map(({ id }) => { const p = item(id); p.position.set(L.SET_SPOT.x - 0.35, 1.02, L.SET_SPOT.z + 0.15); p.visible = false; scene.add(p); return p; }); // verkauft wird auf dem Stand
  // Die Pointe mit Requisite: erst in den Händen des Moderators, danach auf seinem Tisch. Jedes Ding hat dort seinen Platz
  const pointe = createPointe(host), DESK_X = { duck: 0.38, fish: 0.16, crown: -0.2, pineapple: -0.47 }, deskProps = PROPS.map(({ id }) => {
    const p = item(id), fish = id === 'fish';
    p.rotation.y = fish ? Math.PI / 2 : Math.PI;
    p.position.set(L.HOST.x + DESK_X[id], 0, fish ? -4.4 : -4.53);
    p.visible = false; scene.add(p); standOn(p, 1.025);
    p.userData.slot = p.position.clone();
    return p;
  });
  const deskCards = new THREE.Group(); // solange er beide Hände braucht, liegen die Karten hier
  deskCards.position.set(L.HOST.x - 0.02, 1.028, -4.16); scene.add(deskCards);
  for (let i = 0; i < 3; i++) mesh(rbox(0.13, 0.004, 0.19, 0.002), mat('#fbf7ec', { tex: 'card', bump: 0.2 }), i * 0.008, i * 0.005, 0, deskCards).rotation.y = i * 0.06;
  let handT = 0, lastHeld = null; // Spielzeit, zwischen zwei Spielständen weitergezählt, und was er zuletzt in der Hand hatte
  // Bühne des Studiogasts: Tischchen mit Hut oder Turm, jonglierte Requisiten fliegen vor ihm
  const TABLE = { x: 3.2, y: 0.62, z: -4.55 };
  mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 28), wood, TABLE.x, TABLE.y - 0.02, TABLE.z, scene);
  mesh(new THREE.CylinderGeometry(0.03, 0.15, TABLE.y - 0.04, 16), dark, TABLE.x, TABLE.y / 2 - 0.02, TABLE.z, scene);
  const hat = new THREE.Group();
  hat.position.set(TABLE.x, TABLE.y, TABLE.z);
  scene.add(hat);
  mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.27, 28, 1, true), mat('#1b1c26', { tex: 'velvet', roughness: 0.6 }), 0, 0.14, 0, hat).material.side = THREE.DoubleSide;
  mesh(new THREE.TorusGeometry(0.19, 0.025, 8, 28), mat('#1b1c26', { tex: 'velvet', roughness: 0.6 }), 0, 0.27, 0, hat).rotation.x = Math.PI / 2;
  mesh(new THREE.CylinderGeometry(0.143, 0.135, 0.05, 28, 1, true), mat('#d81e56'), 0, 0.05, 0, hat);
  const actProps = PROPS.map(({ id }) => { const p = item(id); p.visible = false; scene.add(p); return p; });
  let leaning = 0, flight = null; // flight: die Requisite, die gerade geworfen wird oder fällt
  const callText = board(640, 200, (c, W, HH, text) => {
    c.fillStyle = '#ffd23f'; c.beginPath(); c.roundRect(4, 4, W - 8, HH - 50, 44); c.fill();
    c.beginPath(); c.moveTo(W / 2 - 26, HH - 48); c.lineTo(W / 2 + 26, HH - 48); c.lineTo(W / 2, HH - 6); c.fill();
    c.fillStyle = '#1b1608'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(62, 900); c.fillText(text, W / 2, HH / 2 - 20, W - 60);
  });
  const callSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: callText.tex, color: '#d8d8de', fog: false }));
  callSprite.position.set(5, 2.75, 5);
  scene.add(callSprite);
  const cinema = createCinema(board, font), black = board(8, 8, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, 8, 8); });
  black.update(1);
  const clipScreen = new THREE.MeshBasicMaterial({ map: cinema.target.texture }), clipPanel = panel(4.2, 2.36, clipScreen, 5, 2.98, -6.87);
  clipPanel.visible = false;
  // Notfall-Werbepause: der mittlere Knopf an der Wand, und auf den Monitoren ein Standbild
  const adBoard = board(640, 360, drawAdCard);
  adBoard.update('calm', 0, true);

  const particle = board(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  particle.update(1);
  const flames = [...Array(16).keys()].map((i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: particle.tex, transparent: true, depthWrite: false, blending: i < 11 ? THREE.AdditiveBlending : THREE.NormalBlending }));
    s.userData = { k: i / 16, x: Math.sin(i * 9.1) * 0.2, z: Math.cos(i * 5.3) * 0.2, smoke: i >= 11 };
    scene.add(s);
    return s;
  });
  const steam = Array.from({ length: 12 }, () => { const m = mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: '#dfe5ee', transparent: true, depthWrite: false }), 0, 0, 0, scene); m.visible = false; return m; });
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
  // Die Tür hängt an der Seite zum Lager in den Angeln und schwenkt nach draußen
  const door = new THREE.Group();
  let doorWide = false;
  door.position.set(L.GATE.x, 1.2, 0);
  scene.add(door);
  mesh(new THREE.BoxGeometry(0.12, 2.4, 1.5), mat('#b0763f', { tex: 'grain', roughness: 0.5 }), 0, 0, 0.75, door);
  for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.06), mat('#ffd23f', { metalness: 0.8, roughness: 0.3 }), s * 0.1, 0, 1.3, door);
  door.traverse((o) => { o.castShadow = o.receiveShadow = o.isMesh; });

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
  const avatars = createAvatars(scene, {
    clock: () => time,
    looks,
    onCreate(a) { grounded(a); a.userData.hold = makeHand(a, 0.17, 1.02, 0.44); },
  });

  let time = 0, frame = 0, crowdCheer = 0, lastMood = 1, lastNews = 0, hostTurn = 0, shake = 0, power = 1, lastDt = 0, lastChef = null, lastInterns = '', adTime = 0, adWas = false;
  const pressed = {};
  const dummy = new THREE.Object3D();

  function update(v, dt, me) {
    time += dt;
    lastDt = dt;
    const stageNow = v?.stage;
    const find = (type) => v?.mishaps?.find((m) => m.type === type), on = (type) => find(type)?.phase === 'on';
    const running = v?.phase === 'running', onAd = !!v && onBreak(v);
    const segment = running ? segmentAt(v.rundown, v.t) : null;
    const contest = stageNow?.kind === 'contest' && stageNow.n ? ` · Frage ${stageNow.n} · ${stageNow.points.join(' : ')}` : '';
    const title = running ? segment.name + contest : 'Live aus dem Lokalstudio', effects = running ? blowing(stageNow, v.t) : [];
    wallBoard.update(title, title);
    sets.update(v, dt, time, effects);

    for (const e of (v?.news ?? []).filter((x) => x.id > lastNews).reverse()) {
      lastNews = e.id;
      if (e.type === 'applause' && e.good) { confettiAge = 0; crowdCheer = 11; }
      if (!e.good && ['parcel', 'fire'].includes(e.type)) shake = 0.5;
    }

    // Moderator
    const facing = v?.facing ?? 1, sneeze = find('sneeze'), curse = find('curse'), theGoat = find('goat');
    const spot = v?.host ?? L.HOST;
    moveModel(host, spot.x, spot.z, dt, spot.moving ? null : hostTurn);
    const inHand = running ? v.handed : null;
    handT = !v || Math.abs(v.t - handT) > 300 ? v?.t ?? 0 : damp(handT + dt * 1000, v.t + 40, 2, dt);
    const laying = inHand && spot.at === 'desk' && inHand.until - handT < 700; // zum Ablegen dreht er sich zum Tisch
    hostTurn = spot.moving ? host.rotation.y : turn(hostTurn, laying ? 0 : Math.atan2(L.CAMS[facing].x - spot.x, L.CAMS[facing].z - spot.z), laying ? 9 : 5, dt);
    host.rotation.z = damp(host.rotation.z, find('fan')?.cling && !reduced.matches ? Math.sin(time * 9) * 0.07 : 0, 10, dt); // der Superfan zerrt an ihm
    bubbleSprite.position.set(host.position.x, 2.55, host.position.z + 0.2);
    const quiet = on('boss'), h = host.userData;
    const talking = 0.3 + Math.abs(Math.sin(time * 9) * Math.sin(time * 3.1)) * 0.7, guestTalks = v?.speaker === 'guest' && !quiet && !on('blackout');
    // Hilfe aus der Crew nach einer überzogenen Aufgabe (s.help): Frau Krawuttke, der Koch, die Praktikanten oder nur der Moderator mit einem Spruch
    const helper = running && v.help ? v.help : null, hWay = helper ? L.guestAt(helper, v.t, L.helpPath(helper)) : null;
    const helpSays = helper && hWay && v.t < helper.until ? helper.text : '';
    // Der Studiogast kommt zu seiner Rubrik herein und geht danach wieder. Ohne laufende Sendung sitzt er im Sessel
    const gu = guest.userData, visit = running ? v.lady : null;
    const walks = running && stageNow?.kind === 'outside' && stageNow.rep === REPORTER_LADY && onAir(v) ? stageNow.lady : null; // sie macht das Interview selbst
    guestMic(walks ? 'mic' : null);
    // Frau Krawuttke springt ein, wenn sie gerade nicht als Gast im Studio ist. Am Tisch und am Quizpult ist sie stehend, nur im Sessel sitzt sie
    const helperLady = helper?.who === 'lady' && !visit && hWay ? { ...hWay, seated: hWay.seated && helper.x === L.GUEST.x } : null;
    const way = !running ? { seated: true } : walks ? { ...walks } : visit ? L.guestAt(visit, v.t, visit.table ? L.TABLE_PATH : visit.desk === undefined ? undefined : L.deskPath(visit.desk)) : helperLady;
    if (way && (visit?.table || visit?.desk !== undefined)) Object.assign(way, { atDesk: way.seated, seated: false }); // am Quizpult steht sie
    if (way && (!running || !guest.visible)) {
      guest.position.set(way.seated ? L.GUEST.x : way.x, way.seated ? -0.2 : 0, way.seated ? L.GUEST.z + 0.17 : way.z);
      guest.rotation.y = way.seated ? 0 : -Math.PI / 2;
    }
    guest.visible = !!way;
    if (way) {
      if (way.seated) guest.rotation.y = turn(guest.rotation.y, 0, 7, dt);
      const down = way.seated && Math.cos(guest.rotation.y) > 0.8, tells = (down && guestTalks) || (way.atDesk && visit?.table); // erst umdrehen, dann setzen
      if (down) {
        guest.position.x = damp(guest.position.x, L.GUEST.x, 5, dt);
        guest.position.z = damp(guest.position.z, L.GUEST.z + 0.17, 5, dt);
      } else moveModel(guest, way.x, way.z, dt, way.seated || way.atDesk ? 0 : null);
      if (walks) { const far = stageNow.mic === 'passer'; reach(guest, 1, 0.1, 1.34, far ? 0.6 : 0.26, { shape: 'grip' }); guestMic.group.position.lerp(v1.set(0.1, 1.36, far ? 0.62 : 0.3), 1 - Math.exp(-12 * dt)); if (stageNow.phase === 'talk') guest.rotation.y = turn(guest.rotation.y, Math.PI / 2, 9, dt); }
      guest.position.y = damp(guest.position.y, down ? -0.2 : 0, 5, dt);
      gu.mouth.scale.y = tells ? talking : 0.2;
      gu.head.rotation.set(tells ? Math.sin(time * 2.3) * 0.08 : 0, (down ? 0.35 : 0) + Math.sin(time * 0.9) * 0.1, Math.sin(time * 1.1) * 0.05);
      if (tells) { // erzählt mit beiden Händen
        reach(guest, 0, -0.22 + Math.sin(time * 2.1) * 0.06, 1.14 + Math.sin(time * 2.7) * 0.09, 0.36, { shape: Math.sin(time * 1.3) > 0 ? 'open' : 'pinch', twist: -0.7 });
        reach(guest, 1, 0.22 + Math.cos(time * 1.9) * 0.06, 1.12 + Math.cos(time * 2.4) * 0.1, 0.36, { shape: Math.sin(time * 1.7) > 0 ? 'open' : 'relaxed', twist: -0.7 });
      } else if (down) sit(guest);
      settle(guest, dt, `${down}${tells}`);
      life(guest, time, dt);
    }
    // Der Koch aus der Kantine kommt zum Herd und geht danach wieder
    const cooking = stageNow?.kind === 'cooking' ? stageNow : null;
    const helpChef = helper?.who === 'chef' ? hWay : null; // der Koch hilft nach der Rettung am Herd
    lastChef = L.chefOf(lastChef, v);
    const at = helpChef ?? (running && lastChef ? L.guestAt(lastChef, v.t, L.CHEF_PATH) : null);
    if (at) {
      if (!chef.visible) chef.position.set(at.x, 0, at.z);
      moveModel(chef, at.x, at.z, dt, at.seated ? 0 : null);
      chef.position.y = damp(chef.position.y, at.x < 9.4 ? 0.06 : 0, 8, dt);
      if (at.seated) { const a = time * (cooking?.alone ? 5 : 1.2); reach(chef, 1, 0.1 + Math.cos(a) * 0.07, 1.24, 0.42 + Math.sin(a) * 0.07, { shape: 'fist' }); reach(chef, 0, -0.28, 1.05, 0.34); }
      settle(chef, dt, `${at.seated}${cooking?.alone}`);
      life(chef, time, dt);
    }
    chef.visible = !!at;
    // Die Praktikanten: Hilfe aus der Crew hat Vorrang, sonst bauen sie im Lauf den Umbau (v.interns)
    const helpInterns = helper?.who === 'interns' && hWay ? hWay : null;
    const crewInterns = !helpInterns && running && v?.pre && v.interns?.here ? v.interns : null;
    const intern = helpInterns ?? crewInterns, source = helpInterns ? 'help' : crewInterns ? 'crew' : '';
    const pushing = !helpInterns && !!crewInterns?.push; // Kulisse schieben: einer links, einer rechts, Blick zueinander
    const split = !helpInterns && !!(crewInterns?.grip || crewInterns?.push); // an der Kulisse: jeder genau an seinem Platz
    if (source !== lastInterns) { for (const p of interns) p.userData.shown = false; lastInterns = source; } // die Quelle hat sie vielleicht woanders hingeschickt
    interns.forEach((p, i) => {
      p.visible = !!intern;
      if (!intern) return;
      const at = i && crewInterns ? crewInterns.mate : intern; // der zweite läuft seinen eigenen Weg
      const x = split ? at.x : at.x + (i ? 0.35 : -0.35), z = at.z;
      if (!p.userData.shown) { p.position.set(x, 0, z); p.userData.shown = true; }
      const still = !!crewInterns && !at.way.length, atSet = split && still;
      const waiting = still && !split && x > L.GATE.x; // sie warten mit Blick ins Studio, nicht zur Wand
      moveModel(p, x, z, dt, pushing || atSet ? (i ? -1 : 1) * Math.PI / 2 : waiting ? -Math.PI / 2 : null);
      if (pushing) { reach(p, 0, -0.2, 1.15, 0.45, { shape: 'open' }); reach(p, 1, 0.2, 1.15, 0.45, { shape: 'open' }); }
      settle(p, dt, `intern${i}${pushing}`);
      life(p, time, dt);
    });
    const away = v?.standin, hostTalks = !quiet && !onAd && (!v?.pre || v.pre.at < v.pre.talk) && (!onAir(v) || (stageNow.phase === 'pause' && stageNow.reply && stageNow.left > 1200)) && (!away || away.phase === 'back') && !offAir(stageNow) && (!guestTalks || curse);
    const greets = quiet && find('boss').total - find('boss').left < 3000; // die Begrüßung für den Chef
    h.mouth.scale.y = hostTalks || greets ? talking : 0.2;
    h.head.rotation.set(sneeze ? -0.35 * (0.6 + Math.sin(time * 7) * 0.4) : Math.sin(time * 1.7) * 0.05, Math.sin(time * 0.8) * 0.12, Math.sin(time * 1.3) * 0.04);
    const called = running && v.spot ? v.players.find((p) => p.id === v.spot.who) : null;
    if (called) { const to = Math.atan2(called.x - spot.x, called.z - spot.z) - hostTurn; h.head.rotation.y = Math.max(-1.2, Math.min(1.2, Math.atan2(Math.sin(to), Math.cos(to)))); }
    h.mood = curse ? -1 : quiet ? -0.4 : 0.4;
    if (sneeze) {
      reach(host, 1, 0.05, 1.5 + Math.sin(time * 7) * 0.03, 0.27, { shape: 'pinch', out: 1.1 });
      reach(host, 0, -0.3, 1.25, 0.3, { shape: 'open' });
    } else if (curse) for (const i of [0, 1]) reach(host, i, (i ? 1 : -1) * 0.3, 1.38 + Math.sin(time * 22 + i) * 0.02, 0.32, { shape: 'fist' });
    else if (quiet || onAd) for (const i of [0, 1]) reach(host, i, (i ? 1 : -1) * 0.05, 1.02, 0.26); // in der Werbepause lassen die Hände die Karten hängen
    else { // Moderationskarten in der einen Hand, mit der anderen wird gestikuliert
      reach(host, 0, -0.13, 1.16 + Math.sin(time * 1.9) * 0.015, 0.34, { shape: 'pinch' });
      const beat = Math.floor(time / 1.6) % 4;
      reach(host, 1, 0.26 + Math.sin(time * 2.3) * 0.05, (hostTalks ? 1.24 : 1.08) + Math.cos(time * 2.9) * 0.06, 0.38, { shape: ['open', 'point', 'pinch', 'relaxed'][beat], twist: beat === 0 ? -0.8 : 0 });
    }
    // Mit Requisite: die eigene Geste. Kommt etwas dazwischen, hält er sie so lange unten in der Hand
    const pose = pointe.pose(inHand, handT, time, reduced.matches, !!(sneeze || curse || quiet || onAd || spot.moving)), gesturing = !!pose && !pose.low;
    if (pose && sneeze) reach(host, 0, -0.05, 1.5 + Math.sin(time * 7) * 0.03, 0.27, { shape: 'pinch', out: 1.1 });
    if (gesturing) h.mood = pose.mood ?? h.mood;
    h.face = pose.face ?? null;
    cards.visible = !sneeze && !curse && (!quiet || onAd) && !gesturing;
    deskCards.visible = gesturing && spot.at === 'desk';
    cards.rotation.set(effects.includes('wind') && !reduced.matches ? Math.sin(time * 31) * 0.35 : 0, effects.includes('wind') && !reduced.matches ? Math.sin(time * 23) * 0.3 : 0, 0);
    settle(host, dt, `${!!sneeze}${!!curse}${quiet}${pose ? (pose.low ? 'low' : inHand.item) : ''}`);
    life(host, time, dt);
    pointe.place();
    if (inHand) lastHeld = inHand.item;
    faceMaterial.color.lerp(curse ? ANGRY : CALM, 1 - Math.exp(-4 * dt));
    const text = helper?.who === 'host' && helpSays ? helpSays : sneeze ? 'Ha … haa … haaa …' : curse ? 'Verd… also … grrr!' : on('goat') && theGoat.eaten > 0.15 ? 'Äh … ähm … tja …' : on('boss') ? 'Guten Abend, Chef!' : called ? 'Und wer sind Sie?' : away?.phase === 'call' ? WHY[away.why] : me?.caption ?? '';
    bubble.update(text, text);
    bubbleSprite.visible = !!text;
    const helpFig = helper?.who === 'host' ? host : helper?.who === 'lady' ? guest : helper?.who === 'chef' ? chef : null;
    helpSprite.visible = !!helpSays && helper.who !== 'host';
    if (helpSprite.visible) { // über der Figur, wo sie gerade steht, bei den Praktikanten in der Mitte
      helpSprite.position.set(helpFig ? helpFig.position.x : hWay.x, 2.45, (helpFig ? helpFig.position.z : hWay.z) + 0.2);
      helpBubble.update(helpSays, helpSays);
    }
    const line = running ? lineNow(v) : '';
    standLine.update(line, line);
    standSprite.visible = !!line && v.standin.who !== me?.id;
    vacant.visible = running && away?.phase === 'call' && host.position.x > 6;
    vacant.material.opacity = reduced.matches ? 1 : 0.75 + Math.sin(time * 6) * 0.25;

    // Kameras
    cams.forEach((c, i) => {
      const st = v?.cams?.[i] ?? {}, blink = Math.sin(time * 14) > 0;
      c.tally.visible = st.broken ? blink : (v?.live ?? 1) === i;
      c.goo.visible = !!st.dirty;
      const own = me?.cam?.i === i, tilt = c.aim(own ? me.cam : st.yaw === undefined ? freshCams()[i] : st, dt, own);
      c.body.rotation.x = damp(c.body.rotation.x, st.broken ? 0.5 : tilt, own ? 30 : 6, dt);
      c.body.rotation.z = damp(c.body.rotation.z, st.broken ? 0.3 : 0, 6, dt);
      feeds[i].material.map = st.broken ? noise.tex : c.target.texture;
      feeds[i].goo.visible = !!st.dirty;
      frames[i].visible = (v?.live ?? 1) === i;
      cutButtons[i].material.color.set(frames[i].visible ? '#ff2a3a' : '#7b80a0').multiplyScalar(frames[i].visible ? 2 : 0.5);
    });
    const pull = v?.ops?.find((o) => !o.hand)?.pull; // er neigt sich so weit, wie sich die Kamera wirklich bewegt
    stick.rotation.set(damp(stick.rotation.x, -(pull?.tilt || pull?.zoom || 0) * 0.4, 14, dt), 0, damp(stick.rotation.z, -(pull?.turn ?? 0) * 0.4, 14, dt));
    // Werbekarte: die Zeit läuft mit der Pause. Neu gezeichnet wird höchstens 20-mal pro Sekunde, und nur während sie zu sehen ist
    if (onAd && !adWas) adTime = 0;
    adWas = onAd;
    if (onAd) { adTime += dt; adBoard.update(reduced.matches ? 'calm' : Math.floor(adTime * 20), adTime, reduced.matches); }
    const film = onAd ? adBoard.tex : offAir(stageNow) ? (stageNow.phase === 'black' ? black.tex : cinema.target.texture) : null; clipPanel.visible = !!film; if (film && clipScreen.map !== film) { clipScreen.map = film; clipScreen.needsUpdate = true; }
    const liveCam = v?.live ?? 1, out = running && stageNow?.kind === 'outside', map = film ?? (liveCam === FIELD ? street.target.texture : feeds[liveCam].material.map);
    const shown = out ? street.target.texture : standby.tex;
    if (fieldMaterial.map !== shown) { fieldMaterial.map = shown; fieldMaterial.needsUpdate = true; }
    fieldFrame.visible = liveCam === FIELD;
    fieldButton.material.color.set(liveCam === FIELD ? '#ff2a3a' : out ? '#ffd23f' : '#7b80a0').multiplyScalar(liveCam === FIELD ? 2 : out ? 0.6 + Math.sin(time * 7) * 0.4 : 0.25);
    if (live.map !== map) { live.map = map; live.needsUpdate = true; }
    liveScreen.goo.visible = boothScreen.goo.visible = !film && !!v?.cams?.[liveCam]?.dirty;
    const hint = running ? prompted(v) : null;
    promptText.update(`${Math.ceil((theGoat?.eaten ?? 0) * 5)}${hint?.id}`, theGoat?.eaten ?? 0, hint);

    // Publikum
    const mood = v?.mood ?? 1;
    if (mood > lastMood + 0.2) crowdCheer = 2.4;
    lastMood = mood;
    crowdCheer = Math.max(0, crowdCheer - dt);
    applauseBoard.update(crowdCheer > 0 || on('applause'), crowdCheer > 0 || on('applause'));
    leverArm.rotation.z = damp(leverArm.rotation.z, crowdCheer > 1.6 ? -2.2 : -0.6, 10, dt); // klappt von der Wand weg nach unten
    crowdLight.intensity = damp(crowdLight.intensity, (onAd ? 22 : 16 + mood * 30) * power, 3, dt); // in der Pause gleichmäßiges Arbeitslicht
    const pre = running ? v.pre : null;
    doors = !pre ? 0 : Math.abs(doors + dt - pre.at / 1000) > 0.4 ? pre.at / 1000 : doors + dt;
    let coming = false;
    for (const [k, p] of crowd.entries()) {
      const way = pre ? L.crowdAt(k, doors * 1000) : null, home = L.CROWD[k];
      p.visible = !pre || !!way;
      if (!p.visible) { p.position.set(19.3, 0, 4.5); p.userData.seated = false; continue; }
      if (way && !way.seated) { // sucht noch seinen Platz
        coming ||= way.x > 11.4;
        moveModel(p, way.x, way.z, dt);
        p.position.y = damp(p.position.y, way.y, 9, dt);
        p.userData.seated = false;
        p.userData.mouth.scale.y = 0.2;
        p.userData.head.rotation.set(0, 0, 0); p.userData.sleepy = p.userData.lift = p.userData.mood = 0; // wer hereinkommt, hat die letzte Sendung vergessen
        life(p, time, dt);
        continue;
      }
      if (!p.userData.seated) { p.userData.seated = true; walk(p, 0, 0); sit(p); p.position.set(home.x, home.y - 0.26, home.z); p.rotation.y = Math.PI; }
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
      f.position.set(kitchen.position.x + u.x * (1 + k), 1.25 + k * (u.smoke ? 2.3 : 1.2 * heat), kitchen.position.z + u.z);
      f.scale.setScalar(size);
      f.material.opacity = u.smoke ? (1 - k) * 0.3 : 0.85;
      if (u.smoke) f.material.color.set('#6b6d78'); else f.material.color.setHSL(0.1 - k * 0.1, 1, 0.55).multiplyScalar(1.7);
    }
    // Der Topf dampft, wenn er zu heiß wird. Mehr Rauch heißt mehr Eile
    const hot = cooking?.hot ?? 0;
    knobs.forEach((k) => k.material.color.set('#ff6a3d').multiplyScalar(hot ? 2.4 + Math.sin(time * 14) : 1.2));
    heatKnob.material.color.set(hot > SMOKE ? '#ff3a2a' : '#ff9a5a').multiplyScalar(hot ? 2 : 0.6);
    heatKnob.rotation.y = damp(heatKnob.rotation.y, hot ? -1.4 : 0.6, 6, dt);
    steam.forEach((f, i) => {
      const k = (i / steam.length + time * 0.45) % 1;
      f.visible = !fire && (cooking && !['call', 'wait', 'done'].includes(cooking.phase) ? hot > SMOKE || i % 4 === 0 : false);
      f.position.set(kitchen.position.x + Math.sin(i * 7.3 + time) * 0.09, 1.3 + k * (hot > SMOKE ? 1.3 : 0.6), kitchen.position.z + Math.cos(i * 4.1) * 0.1);
      f.scale.setScalar((0.35 + k) * (hot > SMOKE ? 0.24 : 0.11));
      f.material.opacity = (1 - k) * (hot > SMOKE ? 0.5 : 0.22);
    });
    const selling = stageNow?.kind === 'shopping' && stageNow.phase === 'offer';
    const plan = cookBoard(stageNow) ?? guestBoard(stageNow) ?? weatherBoard(stageNow) ?? quizBoard(stageNow) ?? streetBoard(stageNow);
    const signs = stageNow?.kind === 'guest' && stageNow.phase === 'show' && stageNow.step === 'ask' ? stageNow.signs : null;
    signHooks.forEach(({ g, face }, i) => { g.visible = !!signs && !v.players.some((p) => p.item === `sign:${signs[i]}`); if (g.visible) face.material = signFace(signs[i]); });
    const priceReady = selling && stageNow.delivered && v.t >= stageNow.lockedUntil, clipReady = stageNow?.kind === 'clip' && stageNow.phase !== 'back';
    priceButtons.forEach((b, i) => { if (i !== 1) b.material.color.set('#ffd23f').multiplyScalar(priceReady ? 1.8 : 0.25); });
    const adReady = !!v && canCall(v); // der mittlere Knopf blinkt rot, solange die Crew überzogen ist
    if (adReady) midButton.material.color.set('#ff2a3a').multiplyScalar(Math.sin(time * 9) > 0 ? 2 : 0.6);
    else midButton.material.color.set('#ffd23f').multiplyScalar(clipReady ? (Math.sin(time * 9) > 0 || stageNow.phase === 'run' ? 2 : 0.6) : priceReady ? 1.8 : 0.25);
    soldProps.forEach((p, i) => { p.visible = selling && stageNow.delivered && PROPS[i].id === stageNow.want; });
    deskProps.forEach((p, i) => {
      const { id } = PROPS[i], lies = !!v?.table?.includes(id), { slot } = p.userData;
      if (lies && !p.visible) { if (lastHeld === id) pointe.at(id, p.position); else p.position.copy(slot); } // aus der Hand gleitet sie an ihren Platz
      if (lies) p.position.lerp(slot, 1 - Math.exp(-9 * dt));
      p.visible = lies;
    });
    if (!inHand) lastHeld = null;
    const held = (v?.players ?? []).map((p) => p.item);
    wallExtinguisher.visible = !held.includes('extinguisher');
    const act = stageNow?.kind === 'guest' && stageNow.phase === 'show' ? stageNow : null, popped = act?.act === 'magic' && v.t < act.shownUntil;
    const used = act?.tower ?? act?.air ?? (popped ? [act.shown] : act?.hidden ? [act.want] : []);
    hat.visible = act?.act === 'magic';
    leaning = me?.lean ?? damp(leaning, act?.lean ?? 0, 8, dt);
    const call = act ? callOf(act) : '';
    callText.update(call, call);
    callSprite.visible = !!call;
    { const beat = reduced.matches ? 1 : 1 + Math.abs(Math.sin(time * 5)) * 0.06; callSprite.scale.set(2.6 * beat, 0.81 * beat, 1); }
    if (act?.flight && act.flight.at !== flight?.at) { flight = { ...act.flight, since: time }; if (flight.kind !== 'drop') avatars.gesture(flight.by, 'toss'); }
    if (flight && (!act?.flight || time - flight.since > 1.5)) flight = act?.flight ? { at: flight.at } : null;
    actProps.forEach((p, i) => {
      const k = used.indexOf(PROPS[i].id);
      const flies = flight?.item === PROPS[i].id, since = flies ? time - flight.since : 0;
      p.visible = (k >= 0 && !(act.act === 'magic' && !popped)) || (flies && flight.kind !== 'catch');
      if (!p.visible) return;
      p.rotation.set(0, 0, 0);
      if (flies && (k < 0 || since < 0.7)) return throwProp(p, k, used.length, since);
      if (act.tower) { p.position.set(TABLE.x + leaning * 0.13 * (k + 0.5), TABLE.y + 0.13 + k * 0.29, TABLE.z); p.rotation.z = -leaning * 0.3; }
      else if (act.air) { p.rotation.z = juggled(p.position, k, used.length); }
      else p.position.set(TABLE.x, TABLE.y + 0.5, TABLE.z);
    });
    shelfProps.forEach((p, i) => { p.visible = !held.includes(PROPS[i].id) && v?.handed?.item !== PROPS[i].id && !deskProps[i].visible && !soldProps[i].visible && !used.includes(PROPS[i].id) && flight?.item !== PROPS[i].id; });
    toolProps.forEach((p, i) => { p.visible = !held.includes(TOOLS[i].id); });
    const own = me && !me.lobby ? v.players.find((p) => p.id === me.id)?.item ?? null : null, offered = own === 'mic' && stageNow?.mic === 'passer';
    myHand(own === 'cam' ? null : own); // durch die eigene Kamera schaut man hindurch
    myHand.group.position.lerp(v1.set(offered ? 0.07 : 0.19, offered ? -0.1 : -0.185, offered ? -0.62 : -0.43), 1 - Math.exp(-14 * dt));
    const want = PROPS.find((p) => p.id === find('prop')?.want)?.name;
    const seg = plan ? { title: plan.title, lines: plan.lines } : selling ? { title: `Angebot ${stageNow.n} von ${stageNow.count}`, text: stageNow.text, options: stageNow.options ?? [] } : null;
    const filmHint = clipReady ? (stageNow.phase === 'wait' ? 'Film ab: mittlerer Knopf' : 'Zurück ins Studio: mittlerer Knopf') : '';
    const adHint = adReady ? 'Notfall-Werbung: mittleren Knopf halten' : '';
    shopBoard.update(`${want ?? ''}|${JSON.stringify(seg)}|${filmHint}|${adHint}`, seg, want ?? '', filmHint, adHint);

    // Strom
    const blackout = find('blackout'), dark = blackout?.phase === 'on';
    const sunny = weather(effects, time, dt, power, reduced.matches, running && onMark(v) ? front(v) : host.position);
    const flicker = sunny * (blackout?.phase === 'warn' ? (Math.sin(time * 41) * Math.sin(time * 17) > 0.1 ? 0.35 : 1) : 1);
    power = damp(power, dark ? 0.14 : 1, dark ? 14 : 5, dt);
    for (const [lamp, base] of lamps) if (lamp !== crowdLight) lamp.intensity = base * power * (onAd ? 1 : flicker);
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
    coffeeLamp.material.color.set((v ? clock(v) : 0) >= (v?.coffeeAt ?? 0) ? '#3ecf5a' : '#ff2a2a').multiplyScalar(1.6);

    // Superfan
    const theFan = find('fan');
    if (theFan?.phase === 'on') {
      if (!fan.visible) { fan.visible = true; fan.position.set(theFan.x, 0, theFan.z); }
      const hands = (theFan.holders ?? []).map((id) => v.players.find((p) => p.id === id)).filter(Boolean), held = hands.length > 0;
      const toward = held ? { x: hands[0].x, z: hands[0].z } : host.position; // im Griff dreht er sich zu den Händen und zerrt dagegen
      moveModel(fan, theFan.x, theFan.z, dt, theFan.cling || held ? Math.atan2(toward.x - theFan.x, toward.z - theFan.z) : null);
      if (theFan.cling || held) { // hängt am Moderator oder an den Händen und zerrt
        const tug = Math.sin(time * (held ? 13 : 9)) * (held ? 0.1 : 0.05);
        reach(fan, 1, 0.12, 1.36 + tug, 0.52, { shape: 'fist' });
        reach(fan, 0, -0.12, 1.3 - tug, 0.52, { shape: 'fist' });
      } else {
        reach(fan, 1, 0.3 + Math.sin(time * 13) * 0.1, 1.84, 0.1, { shape: 'point', out: 1.4 });
        reach(fan, 0, -0.34, 1.62 + Math.sin(time * 11) * 0.08, 0.2, { shape: 'fist' });
      }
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
    const bossX = theBoss?.phase === 'on' ? L.BOSS_SPOT.x : 14.6;
    const bossSpeed = Math.abs(bossX - boss.position.x) > 0.05 ? 3 : 0;
    boss.position.set(damp(boss.position.x, bossX, 3.5, dt), 0, L.BOSS_SPOT.z);
    boss.visible = boss.position.x < 14.4;
    walk(boss, bossSpeed, dt);
    boss.userData.head.rotation.y = Math.sin(time * 1.4) * 0.9;
    boss.userData.mood = -0.8;
    if (!bossSpeed) { // eine Faust in die Hüfte, die andere Hand ans Kinn
      reach(boss, 0, -0.2, 0.92, 0.2, { shape: 'fist', out: 2 });
      reach(boss, 1, 0.13, 1.42 + Math.sin(time * 3) * 0.01, 0.25, { shape: 'pinch' });
    }
    settle(boss, dt, bossSpeed);
    life(boss, time, dt);
    const open = running ? isOpen(v, 'studio') : (coming || theBoss?.phase === 'on' || on('goat') || (goat.visible && !theGoat) || (fan.visible && (!theFan || theFan.left > theFan.total - 2500)) || boss.visible || (guest.visible && guest.position.x > 11.8) || host.position.x > 11.6);
    doorWide = open;
    door.rotation.y = damp(door.rotation.y, open ? 1.5 : 0, 5, dt);
    street.update(running ? v : null, dt, time, { open: open || door.rotation.y > 0.03 || (running && ['flur', 'street'].includes(L.roomOf(me?.x ?? 0, me?.z ?? 0))), inner: running && isOpen(v, 'dressing'), rep: running ? reporter(v) : null, mine: running && stageNow?.rep === me?.id });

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
    soundButtons.laugh.material.emissiveIntensity = (v ? clock(v) : 0) < (v?.laughAt ?? 0) ? 0 : me?.funny ? 1.8 : 0.35; // leuchtet hell, wenn der Lacher jetzt sitzt
    for (const [name, b] of Object.entries({ ...soundButtons, cut0: cutButtons[0], cut1: cutButtons[1], cut2: cutButtons[2], cut3: fieldButton })) {
      pressed[name] = Math.max(0, (pressed[name] ?? 0) - dt);
      b.position.y = damp(b.position.y, pressed[name] ? 1.015 : 1.05, 30, dt);
    }
    if (frame % 4 === 0) noise.update(frame);

    // Mitspieler
    avatars.update(v?.players ?? [], {
      dt, time,
      skip: (p) => p.id === me?.id && !me.lobby,
      place(p) {
        // Gruppenbild neben der Karte
        return v.phase === 'lobby' ? groupSpot(v.players, p, { x: 4.65, z: 2 }) : p;
      },
      seated: (p) => (running && onChair(v) === p.id ? 'chair' : running && v.seat === p.id ? 'seat' : null),
      decorate(a, p, { gesture }) {
        const cooks = running && stageNow?.kind === 'cooking' && onMark(v) === p.id;
        if (cooks) a.userData.hat ??= chefHat(a);
        if (a.userData.hat) a.userData.hat.visible = cooks;
        if (p.item === 'mic') { const far = stageNow?.mic === 'passer'; if (!gesture) reach(a, 1, 0.1, 1.34, far ? 0.6 : 0.26, { shape: 'grip' }); a.userData.hold.group.position.lerp(v1.set(0.1, 1.36, far ? 0.62 : 0.3), 1 - Math.exp(-12 * dt)); } else if (!gesture && p.item === 'cam') { reach(a, 1, 0.3, 1.42, 0.3, { shape: 'grip' }); reach(a, 0, 0.12, 1.45, 0.36, { shape: 'grip' }); } else a.userData.hold.group.position.set(0.17, 1.02, 0.44);
        if (!gesture && p.item && p.item !== 'mic' && p.item !== 'cam') { reach(a, 1, 0.21, 1.02, 0.4, { shape: 'grip' }); if (p.item === 'extinguisher') reach(a, 0, 0.02, 1.2, 0.36, { shape: 'grip' }); }
        const pushed = running && !gesture && heldBy(v, p.id);
        if (pushed) { const g = sets.groups[pushed.id].position, dx = g.x - a.position.x, dz = g.z - a.position.z; a.rotation.y = turn(a.rotation.y, Math.atan2(dx, dz), 14, dt); for (const i of [0, 1]) reach(a, i, i ? 0.2 : -0.2, 1.02, 0.42, { shape: 'open', twist: 1.2 }); }
        if (!gesture && holder && holder === p.id) for (const i of [0, 1]) reach(a, i, i ? 0.1 : -0.02, 0.98 + i * 0.05, 0.42, { shape: 'fist' });
        const asks = running && stageNow?.kind === 'outside' && stageNow.rep === p.id && stageNow.phase === 'talk' && stageNow.turn === 'rep';
        return { key: `${p.item === 'mic' && stageNow?.mic}${holder === p.id}${!!pushed}`, mouth: asks ? 0.3 + Math.abs(Math.sin(time * 10)) * 0.6 : undefined };
      },
    });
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
      camera.position.set(me.x + Math.sin(time * 71) * s, (me.eye ?? 1.62) + (me.y ?? 0) + bob + Math.sin(time * 83) * s, me.z);
      camera.rotation.set(me.pitch, me.yaw, 0);
    } else {
      // Karten stehen links, das Motiv deshalb rechts im Bild
      const sway = reduced.matches ? 0 : Math.sin(time * 0.3), group = v?.phase === 'lobby', wide = innerWidth > 900;
      if (group) { camera.position.set(5 + sway * 0.2, 1.6, -3.5); camera.lookAt(wide ? 6.9 : 5, 1.15, 3); }
      else { camera.position.set(3.6 + sway * 0.5, 1.75, -1.1); camera.lookAt(wide ? 3.3 : 5, 1.5, -5.4); }
    }
    const mine = me && !me.lobby && running ? v.players.find((p) => p.id === me.id) : null, my = mine && avatars.current(me.id);
    myHands.update(mine ? { ...looks.of(mine), item: mine.item === 'cam' ? null : mine.item, offer: mine.item === 'mic' && stageNow?.mic === 'passer', goat: !!holder && holder === me.id, target: me.target, hold: me.holding, gesture: my ? my.kind : null, cues: my?.def.cues, k: my?.k ?? 0, speed: me.speed, stride: me.stride } : null, dt);
    if (my?.kind === 'bow' && my.k < 1.8 && !reduced.matches) { const b = Math.sin(my.k / 1.8 * Math.PI); camera.rotation.x -= b * 0.6; camera.position.y -= b * 0.18; } // der Kopf geht mit
    const menu = !me || me.lobby, fov = menu ? 50 : playerFov;
    studio.setFov(fov);
    for (const c of cams) c.body.parent.visible = !menu;
    prompter.visible = !menu;
  }

  // Wo Stück k von n beim Jonglieren gerade ist
  function juggled(out, k, n) {
    const f = (time * 0.8 + k / n) % 1 * Math.PI * 2;
    out.set(L.GUEST.x + Math.cos(f) * 0.34, 1.05 + Math.max(-0.05, Math.sin(f)) * 0.75, L.GUEST.z + 1.2);
    return f;
  }
  // Der Wurf im Bogen: gefangen landet er im Kreis, falsch prallt er vor dem Gast ab, fallen gelassen hüpft er über den Boden
  const from = new THREE.Vector3(), to = new THREE.Vector3();
  function throwProp(p, k, n, t) {
    const drop = flight.kind === 'drop';
    from.set(flight.x, 1.3, flight.z);
    to.set(L.GUEST.x, 1.3, L.GUEST.z + 1.2);
    if (k >= 0) juggled(to, k, n);
    if (drop) from.copy(to);
    const q = drop ? 1 : Math.min(1, t / 0.7), fall = t - (drop ? 0 : 0.7);
    p.position.lerpVectors(from, to, q);
    p.position.y += Math.sin(q * Math.PI) * 0.9;
    if (fall > 0) { // zwei immer kleinere Hüpfer
      const down = 0.48, hop = fall - down;
      p.position.y = hop < 0 ? 0.12 + 1.18 * (1 - (fall / down) ** 2) : 0.12 + Math.abs(Math.sin(hop * 9)) * 0.35 * Math.exp(-hop * 4);
      p.position.x += Math.min(fall, 1.2) * 0.45; p.position.z += Math.min(fall, 1.2) * 0.5;
    }
    p.rotation.set(t * 9, 0, t * 6);
  }

  // Wer rausfliegt, läuft noch sichtbar zur Tür
  function leave(o, running) {
    if (!o.visible) return;
    const { x, z } = o.position.x < 15.4 ? { x: 15.6, z: 0.75 } : L.DRESSING, d = Math.hypot(x - o.position.x, z - o.position.z);
    if (d < 0.2 || !running) o.visible = false;
    else moveModel(o, o.position.x + (x - o.position.x) / d * Math.min(d, 0.5), o.position.z + (z - o.position.z) / d * Math.min(d, 0.5), lastDt);
  }


  const finderScene = new THREE.Scene(), finderEye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), finder = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: cams[0].target.texture }));
  finderScene.add(finder);
  let finderBox = null, filmer = null;

  // Die drei Studiokameras filmen wirklich. Pro Bild nur eine, und nur wenn jemand sie auf einem Monitor sehen kann.
  function renderFeeds(i) {
    if (i === FIELD) { // Kamera 4 filmt die Straße, wer sie trägt, ist nicht im eigenen Bild
      const auto = renderer.shadowMap.autoUpdate, by = avatars.get(filmer), low = avatars.all().filter((a) => a.userData.low);
      renderer.shadowMap.autoUpdate = false;
      street.body.visible = false;
      if (by) by.visible = false;
      low.forEach((a) => { a.visible = false; });
      renderer.setRenderTarget(street.target);
      renderer.render(scene, street.eye);
      renderer.setRenderTarget(null);
      low.forEach((a) => { a.visible = true; });
      if (by) by.visible = true;
      street.body.visible = true;
      renderer.shadowMap.autoUpdate = auto;
      return;
    }
    screens.visible = false;
    confetti.visible &&= studio.quality === 'high';
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    cams[i].body.visible = false;
    const prompting = prompter.visible;
    prompter.visible = false; // stünde sonst Kamera 2 im Bild, wenn sie zum Herd schwenkt
    const low = avatars.all().filter((a) => a.userData.low); // geduckt ist man auf Sendung nicht zu sehen
    low.forEach((a) => { a.visible = false; });
    renderer.setRenderTarget(cams[i].target);
    renderer.render(scene, cams[i].eye);
    renderer.setRenderTarget(null);
    cams[i].body.visible = true;
    prompter.visible = prompting;
    low.forEach((a) => { a.visible = true; });
    renderer.shadowMap.autoUpdate = auto;
    screens.visible = true;
  }

  return {
    doorOpen: () => doorWide,
    camera,
    gesture: (id, kind, more) => avatars.gesture(id, kind, more),
    press(name) { pressed[name] = 0.12; myHands.tap(); },
    setFov(f) { playerFov = f; },
    setFinder(box) { finderBox = box; },
    feedAt: (i) => ({ x: -7.7 + i * 1.7, y: 1.62, z: -6.92 }), // der Monitor einer Kamera in der Regie
    setQuality: (q) => studio.setQuality(q),
    // Alles, was man gerade anfassen kann
    targets(v, me) {
      if (v.seat === me.id) return [];
      const gs = v.stage?.kind === 'guest' ? v.stage : null;
      const list = [], put = (id, label, x, y, z, more) => list.push({ id, label, pos: new THREE.Vector3(x, y, z), range: 2.3, ...more });
      const on = (type) => v.mishaps.find((m) => m.type === type && m.phase === 'on');
      const player = v.players.find((p) => p.id === me.id);
      if (presenter(v) === me.id) return [];
      if (onChair(v) === me.id) {
        if (gs.act === 'quiz' && gs.step === 'ask') for (const p of v.players) if (p.item?.startsWith('sign:')) put('read', `„${p.item.slice(5)}“ vorlesen`, p.x, 1.55, p.z, { range: 9, value: p.id });
        if (gs.act === 'magic' && gs.hidden) put('pull', 'Aus dem Hut ziehen', TABLE.x, TABLE.y + 0.2, TABLE.z, { range: 3, wide: true });
        return list;
      }
      const at = deskOf(v, me.id), st = v.stage, cook = st?.kind === 'cooking' ? st : null, { x: sx, z: sz } = L.SET_SPOT;
      const inHand = PROPS.find((p) => p.id === player?.item), dishing = cook && ['step', 'pause'].includes(cook.phase);
      if (onMark(v) === me.id) { // am Herd, am Stand oder an der Wetterwand
        if (dishing) {
          if (inHand) put('throw', `${inHand.name} in den Topf werfen`, sx, 1.25, sz, { wide: true });
          else for (const i of [0, 1]) put(`stir${i}`, i ? 'Rechts herum rühren' : 'Links herum rühren', sx + (i ? -0.24 : 0.24), 1.27, sz, { tight: true });
          put('cool', 'Hitze herunterdrehen', sx + HEAT, 1.05, sz - 0.3, { tight: true });
        }
        return list;
      }
      if (v.standin?.phase === 'call' && L.distance(v.host, L.HOST) > 1.3 && !heldBy(v, me.id)) put('table', 'Die Moderation übernehmen', L.HOST.x, 1.2, L.HOST.z, { range: 2.5, wide: true });
      if (st?.phase === 'call' && st.spot && st.who === me.id) put('mark', JOBS[st.kind].key, st.spot.x, 1.1, st.spot.z, { range: 2.5, wide: true });
      if (dishing) { // auch bei Feuer: Einer löscht, die anderen holen weiter Zutaten
        if (inHand) put('feed', `${inHand.name} ${cook.chef ? 'zum Kochen' : 'dem Koch'} geben`, L.COOK.x, 1.3, L.COOK.z, { range: FEED - 0.1, wide: true });
        else if (cook.chef) put('cool', 'Hitze herunterdrehen', sx + HEAT, 1.05, sz + 0.3, { wide: true });
      }
      if (at >= 0) { // am Quizpult: nur die eigenen drei Knöpfe
        if (st.phase === 'ask' && !st.out[at]) ['A', 'B', 'C'].forEach((letter, i) => put(`answer${i}`, `${letter} drücken (${signOf(st, i)})`, L.DESKS[at].x + (1 - i) * 0.24, 1.08, L.SET_SPOT.z - 0.27, { tight: true }));
        if (v.pre) put('undesk', 'Pult verlassen', L.DESKS[at].x, 0.8, L.SET_SPOT.z - 0.27, { tight: true });
        return list;
      }
      // Was man mit den Dingen am Regal, am Brett, an der Wand und an der Kulisse tun kann. Das Zurücklegen bleibt auch dann, wenn das Ding gerade fliegt
      const spotOf = (item, lies) => {
        const pi = PROPS.findIndex((x) => x.id === item), ti = TOOLS.findIndex((x) => x.id === item), si = item.startsWith('sign:') ? (v.stage?.signs ?? []).indexOf(item.slice(5)) : -1;
        if (lies === 'table') return { at: deskProps[pi].position, seen: true, tight: true };
        if (lies === 'host') return { at: { x: v.host.x + 0.25, y: 1.1, z: v.host.z + 0.34 }, seen: true, tight: true };
        if (pi >= 0) return { at: L.SHELF_SPOTS[pi], seen: shelfProps[pi].visible, tight: true };
        if (ti >= 0) return { at: { x: L.TOOL_SPOTS[ti].x, y: 0.3, z: L.TOOL_SPOTS[ti].z }, seen: toolProps[ti].visible, tight: true };
        if (si >= 0) return { at: { x: L.SIGNS[si].x, y: 1.5, z: L.SIGNS[si].z }, seen: signHooks[si].g.visible, tight: true };
        return { at: { x: -2.72, y: 1.1, z: L.EXTINGUISHER.z }, seen: true };
      };
      if (player) for (const o of offers(v, player)) {
        const { at: where, seen, tight } = spotOf(o.item, o.at);
        if (seen || o.id === 'stow') put(o.id, o.label, where.x, where.y, where.z, { tight });
      }
      if (st?.kind === 'contest' && (st.phase === 'call' || v.pre) && st.who.includes(me.id) && !st.ready[st.who.indexOf(me.id)]) { const d = L.DESKS[st.who.indexOf(me.id)]; put('desk', 'Ans Pult stellen', d.x, 1, d.z, { range: 2.2, wide: true }); }
      if (st?.kind === 'weather' && st.phase === 'ask') {
        const now = blowing(st, v.t);
        if (!now.includes('sun')) put('sun', 'Sonne an', L.SUN.x, 1.3, L.SUN.z);
        if (!now.includes('wind')) put('wind', 'Windmaschine an', L.WIND.x, 0.95, L.WIND.z);
        if (!now.includes('thunder')) put('thunder', 'Donnern', L.THUNDER.x, 1.5, L.THUNDER.z);
        if (isTool(player?.item)) put('pour', player.item === 'can' ? 'Gießen' : 'Schnipsel werfen', front(v).x, 1.3, front(v).z, { range: POUR - 0.1, wide: true });
      }
      for (const id in L.DOORS) if (v.doors && !held(v, id)) { // der Griff sitzt auf der eigenen Seite
        const d = L.DOORS[id], side = id === 'studio' ? { x: d.x + (me.x < d.x ? -0.16 : 0.16), z: d.z } : { x: d.x, z: d.z + (me.z < d.z ? -0.16 : 0.16) };
        put(`door${id}`, v.doors[id] ? 'Tür schließen' : 'Tür öffnen', side.x, 1.2, side.z, { wide: true });
      }
      if (v.curtain && !heldBy(v, me.id)) put('curtain', v.curtain.open ? 'Vorhang zuziehen' : 'Vorhang aufziehen', L.CURTAIN.x + (me.x < L.CURTAIN.x ? -0.16 : 0.16), 1.25, L.CURTAIN.z);
      if (v.change?.phase === 'on' && !heldBy(v, me.id)) for (const k of v.sets) {
        if (k.at === (k.id === v.change.next ? 'stage' : 'depot') || k.holders.length > 1) continue;
        put('grab', `${NAMES[k.id][0].toUpperCase()}${NAMES[k.id].slice(1)} schieben`, k.x, 0.95, k.z, { range: 2.4, wide: true, value: k.id });
      }
      if (gs?.phase === 'call' && gs.who === me.id) put('chair', 'In den Sessel setzen', L.GUEST.x, 0.8, L.GUEST.z, { range: 2.7 });
      const carrying = PROPS.find((p) => p.id === player?.item), bringing = gs?.phase === 'show' && gs.act !== 'quiz' && gs.who !== me.id;
      if (bringing && gs.step !== 'pause') {
        if (carrying && gs.act === 'magic' && me.low && v.t < gs.distract) put('hide', `${carrying.name} unter den Tisch schieben`, L.UNDER.x, 0.55, L.UNDER.z, { wide: true });
        if (carrying && gs.act === 'tower') put('stack', `${carrying.name} auf den Turm`, L.GUEST.x, 1.1, L.GUEST.z, { range: 3.2 });
        if (carrying && gs.act === 'juggle') put('toss', `${carrying.name} zuwerfen`, L.GUEST.x, 1.2, L.GUEST.z, { range: 5.5 });
      }
      if (st?.kind === 'outside') {
        if (st.rep === me.id && st.phase === 'call' && !['mic', 'cam'].includes(player?.item)) put('mic', 'Mikro nehmen', L.CASE.x, 0.9, L.CASE.z, { range: 2.5, wide: true });
        if (st.op === me.id && st.phase === 'call' && !['mic', 'cam'].includes(player?.item)) put('shoulder', 'Kamera 4 nehmen', L.CAM_RACK.x, L.CAM_RACK.h, L.CAM_RACK.z, { range: 2.5, wide: true });
        if (st.rep === me.id && st.phase === 'find') L.PASSERS.forEach((p, i) => { if (!st.tried.includes(i)) put(`ask${i}`, 'Befragen', p.x, 1.45, p.z, { range: 1.9 }); });
        if (st.prank) put('shoo', 'Wegschicken', st.prank.x, 1.5, st.prank.z, { range: 2.7 });
        put('cut3', 'Auf Kamera 4 schalten', L.FIELD_BUTTON.x, 1.05, L.FIELD_BUTTON.z);
      }
      L.CUT_BUTTONS.forEach((b, i) => put(`cut${i}`, `Auf Kamera ${i + 1} schalten`, b.x, 1.05, b.z));
      put('quieter', 'Leiser', L.QUIETER.x, 1.05, L.QUIETER.z);
      put('louder', 'Lauter', L.LOUDER.x, 1.05, L.LOUDER.z);
      put('beep', 'Piep', L.BEEP.x, 1.05, L.BEEP.z);
      put('lever', 'Publikum anheizen', L.LEVER.x, 1.4, L.LEVER.z);
      if (!v.seat && v.mishaps.find((m) => m.type === 'goat')?.holder !== me.id) put('sit', 'Ins Publikum setzen', L.SEAT.x, 0.8, L.SEAT.z);
      v.cams.forEach((c, i) => {
        if (c.broken) put(`cam${i}`, 'Kamera reparieren', L.CAMS[i].x, L.CAMS[i].h, L.CAMS[i].z, { hold: 1.4 });
        else if (c.dirty) put(`cam${i}`, 'Linse putzen', L.CAMS[i].x, L.CAMS[i].h, L.CAMS[i].z, { hold: 1.4 });
        else if (!v.ops.some((o) => o.hand && o.cam === i)) {
          if (player?.item) put('full', 'Hände voll', L.CAMS[i].x, L.CAMS[i].h, L.CAMS[i].z);
          else put(`grip${i}`, `Kamera ${i + 1} führen`, L.CAMS[i].x, L.CAMS[i].h, L.CAMS[i].z);
        }
      });
      if (!v.ops.some((o) => !o.hand)) {
        if (player?.item) put('full', 'Hände voll', L.STICK.x, 1.2, L.STICK.z);
        else put('stick', 'Joystick für die Kameras', L.STICK.x, 1.2, L.STICK.z);
      }
      const g = on('goat');
      if (g && !g.holder) put('goat', 'Ziege packen', g.x, 0.8, g.z, { range: 2.8 });
      if (on('fire')) {
        if (player?.item === 'extinguisher') put('fire', 'Löschen', L.STOVE.x, 1.2, L.STOVE.z, { range: 3, hold: 1.2 });
      }
      const selling = v.stage?.kind === 'shopping' && v.stage.phase === 'offer';
      if (on('prop') || (selling && !v.stage.delivered)) {
        if (PROPS.some((p) => p.id === player?.item)) put('host', `${PROPS.find((p) => p.id === player.item).name} überreichen`, front(v).x, 1.4, front(v).z, { range: 2.7 });
      }
      const priceOpen = selling && v.stage.delivered && v.t >= v.stage.lockedUntil, clipOpen = v.stage?.kind === 'clip' && v.stage.phase !== 'back', adOpen = canCall(v); // die Notfall-Werbung nur, wenn die Crew überzogen ist
      if (priceOpen) L.PRICES.forEach((p, i) => { if (i !== 1) put(`price${i}`, `${v.stage.options[i]} einblenden`, p.x, 1.3, p.z, { tight: true }); });
      // Der mittlere Knopf: kurz drücken macht Film oder Preis, halten ruft die Notfall-Werbung (nur wenn beides geht, mit tap)
      const mid = L.PRICES[1], tapLabel = clipOpen ? (v.stage.phase === 'wait' ? 'Film ab' : 'Zurück ins Studio schalten') : priceOpen ? `${v.stage.options[1]} einblenden` : null;
      const tapId = clipOpen ? 'film' : priceOpen ? 'price1' : null;
      if (tapId && adOpen) put('adbreak', `${tapLabel} · halten: Werbepause`, mid.x, 1.3, mid.z, { hold: 0.8, tap: tapId });
      else if (tapId) put(tapId, tapLabel, mid.x, 1.3, mid.z, { tight: tapId === 'price1' });
      else if (adOpen) put('adbreak', 'Notfall-Werbepause ausrufen', mid.x, 1.3, mid.z, { hold: 0.8 });
      if (on('blackout')) L.FUSES.forEach((f, i) => put(`fuse${i}`, 'Sicherung umlegen', f.x, 1.4, f.z));
      const runner = on('fan');
      if (runner) put('fan', !(runner.holders ?? []).length ? 'Superfan fangen' : runner.cling ? 'Superfan wegziehen' : 'Superfan mitfassen', fan.position.x, 1.1, fan.position.z, { range: 2.2, wide: true });
      if (clock(v) >= v.coffeeAt) put('coffee', 'Kaffee trinken (macht schnell)', L.COFFEE.x, 1.1, L.COFFEE.z);
      if (clock(v) >= v.laughAt) put('laugh', me.funny ? 'Lacher! Jetzt!' : 'Lacher einspielen', L.LAUGH.x, 1.05, L.LAUGH.z);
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
      if (me && !me.lobby && offAir(v?.stage) && v.stage.phase !== 'black' && frame % 2 === 1) cinema.render(renderer, v.stage, dt * 2);
      const room = me && !me.lobby && L.roomOf(me.x, me.z);
      filmer = v?.field?.by;
      if (room === 'control' && frame % 2 === 0) renderFeeds(frame / 2 % (v?.stage?.kind === 'outside' ? 4 : 3));
      if (room === 'booth' && frame % 6 === 0) renderFeeds(v?.live ?? 1); // nur das Sendebild, im Takt der Regie
      const op = me && !me.lobby && opOf(v, me.id);
      const carries = me && !me.lobby && filmer && filmer === me.id, through = op?.hand ? op.cam : carries ? FIELD : null;
      if (through !== null && frame % 2 === 0) renderFeeds(through);
      studio.render(dt);
      if (through !== null && finderBox) { // das Sucherbild, dort wo die Seite den Rahmen zeichnet
        const { x, y, width, height } = finderBox;
        finder.material.map = through === FIELD ? street.target.texture : cams[through].target.texture;
        renderer.setScissorTest(true);
        renderer.setScissor(x, innerHeight - y - height, width, height);
        renderer.setViewport(x, innerHeight - y - height, width, height);
        renderer.render(finderScene, finderEye);
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, innerWidth, innerHeight);
      }
    },
    resize,
  };
}
