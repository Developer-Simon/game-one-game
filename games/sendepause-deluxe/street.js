// Die Straße vor der braunen Tür: Nacht, Haltestelle, Imbiss, Passanten, Bus und Kamera 4. Nur Anzeige, die Regeln stehen in outside.js.
import * as THREE from 'three';
import * as L from './layout.js';
import { life, mat, mesh, person, reach, rbox, settle, SKINS } from '../../core/figure.js';
import { item } from './props.js';
import { metres } from '../../core/textures.js';
import { fieldLens, freshField } from './cameras.js';
import { BUS, bubbles, PEOPLE } from './outside.js';

const HATS = { red: '#e0262e', green: '#23a455', yellow: '#ffc021' };
const damp = (from, to, speed, dt) => from + (to - from) * (1 - Math.exp(-speed * dt));
const lit = (color, strength) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength) });
const START = -2, END = 46; // so weit reicht die Straße, der Bus kommt aus dem einen Ende und verschwindet im anderen
const rough = (n) => { const q = Math.sin(n * 127.1) * 43758.5; return q - Math.floor(q); };

export function createStreet(scene, { board, font, sign }) {
  const g = new THREE.Group(), FACE = L.FRONT + 0.015;
  scene.add(g);
  const flat = (x1, z1, x2, z2, y, material) => { const m = mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), material, (x1 + x2) / 2, y, (z1 + z2) / 2, g); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; };
  const picture = (w, h, W, H, x, y, z, ry, draw, strength = 1) => { const b = board(W, H, draw); b.update(1); const m = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: b.tex, transparent: true, color: new THREE.Color().setScalar(strength) }), x, y, z, g); m.rotation.y = ry; return m; };
  const put = (geometry, material, x, y, z) => { const m = mesh(geometry, material, x, y, z, g); m.castShadow = m.receiveShadow = true; return m; };
  // sign hängt in der Szene, hier soll es mit der Straße verschwinden
  const plate = (...args) => { const m = sign(...args); g.add(m); return m; };

  // ---------- Boden, Fassade, Häuser gegenüber ----------
  flat(L.FRONT, -0.3, END, 6.3, 0.004, mat('#7d8494', { tex: 'tiles', roughness: 0.85 }));
  flat(START, 6.45, END, 10.6, -0.08, mat('#2d3039', { tex: 'plaster', roughness: 0.95 }));
  flat(START, 10.6, END, 12, 0.004, mat('#555b69', { tex: 'plaster', roughness: 0.95 }));
  put(new THREE.BoxGeometry(END - L.FRONT, 0.14, 0.16), mat('#a9afbd', { roughness: 0.8 }), (END + L.FRONT) / 2, -0.02, 6.4);
  for (let x = START + 2; x < END - 2; x += 3) flat(x, 8.5, x + 1.6, 8.62, -0.075, mat('#d8dbe2', { roughness: 0.9 }));
  const bricks = (w, h, x, y, z, ry) => { const p = metres(new THREE.PlaneGeometry(w, h)), m = mesh(p, new THREE.MeshStandardMaterial({ map: brick(w, h), roughness: 0.95 }), x, y, z, g); m.rotation.y = ry; m.receiveShadow = true; };
  const brick = (w, h) => {
    const b = board(1024, 512, (c, W, H) => {
      c.fillStyle = '#4a2f2b'; c.fillRect(0, 0, W, H);
      const rows = Math.round(h / 0.11), bw = W / (w / 0.32), bh = H / rows;
      for (let r = 0; r < rows; r++) for (let k = -1; k * bw < W; k++) { const t = rough(r * 31 + k * 7); c.fillStyle = `hsl(${8 + t * 8} ${38 + t * 14}% ${27 + t * 11}%)`; c.fillRect(k * bw + (r % 2) * bw / 2 + 1, r * bh + 1, bw - 2, bh - 2); }
    });
    b.update(1);
    const tex = b.tex.clone(); // metres rechnet die Kacheln in Metern
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1 / w, 1 / h); tex.offset.set(0.5, 0.5);
    return tex;
  };
  bricks(4.05, 4.6, FACE, 2.3, 1.725, Math.PI / 2);
  bricks(1.5, 2.2, FACE, 3.5, L.WAY_OUT.z, Math.PI / 2);
  bricks(1.95, 4.6, FACE, 2.3, 6.225, Math.PI / 2);
  bricks(10.2, 4.6, L.FRONT + 5.1, 2.3, -0.285, 0);
  bricks(END - L.FRONT - 10.2, 4.6, (END + L.FRONT + 10.2) / 2, 2.3, -0.285, 0);
  plate('SENDEPAUSE TV', '#ff7db0', FACE + 0.025, 2.95, 1.6, Math.PI / 2, 2.6);
  plate('STUDIO', '#ffffff', FACE + 0.025, 2.72, L.WAY_OUT.z, Math.PI / 2, 1.2);

  // ---------- Garderobe: Hier beginnt die Crew, von hier kommen die Gäste ----------
  const inner = new THREE.Group();
  function dressing() {
    const [x1, , x2] = L.DOORS.dressing.box, [vx1, vz1, vx2, vz2] = L.VANITY, [sx1, sz1, sx2, sz2] = L.SOFA, back = vx1 + 0.015, mid = (x1 + x2) / 2;
    const wood = mat('#8c5a3a', { tex: 'grain', roughness: 0.5 }), plum = mat('#8b2f5c', { tex: 'velvet', roughness: 0.9 }), steel = mat('#8a90a6', { tex: 'metal', metalness: 0.8, roughness: 0.35 }), brass = mat('#ffd23f', { metalness: 0.8, roughness: 0.3 });
    put(new THREE.BoxGeometry(x2 - x1, 2.45, 0.2), mat('#6a74a6', { tex: 'plaster', roughness: 0.92 }), mid, 2.15 + 1.225, 1.7);
    // Das Türblatt hängt rechts in den Angeln und schwenkt in die Garderobe
    inner.position.set(x2, 0, 1.7);
    g.add(inner);
    mesh(rbox(x2 - x1, 2.14, 0.07, 0.02), mat('#b0763f', { tex: 'grain', roughness: 0.5 }), (x1 - x2) / 2, 1.07, 0, inner);
    for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.045, 14, 10), brass, x1 - x2 + 0.12, 1.05, s * 0.08, inner);
    inner.traverse((o) => { o.castShadow = o.receiveShadow = o.isMesh; });
    plate('GARDEROBE', '#ffd23f', mid, 2.32, 1.585, Math.PI, 0.9);
    plate('ZUM STUDIO', '#ffffff', mid, 2.35, 1.815, 0, 0.9);
    for (const z of [3.2, 5.6]) mesh(rbox(1.6, 0.05, 0.16, 0.02), lit('#fff1d6', 0.95), 15, 2.71, z, g);
    // Schminktische an der Studiowand: eine lange Platte, vier Spiegel mit Glühbirnen, davor Hocker und Krimskrams
    put(rbox(vx2 - vx1, 0.05, vz2 - vz1, 0.02), wood, (vx1 + vx2) / 2, 0.8, (vz1 + vz2) / 2);
    for (let k = 0; k <= 4; k++) put(rbox(vx2 - vx1 - 0.06, 0.78, 0.05, 0.01), wood, (vx1 + vx2) / 2, 0.39, vz1 + 0.05 + (vz2 - vz1 - 0.1) * k / 4);
    const bulb = lit('#ffe2a8', 1.5), glass = board(256, 320, (c, W, H) => { const q = c.createLinearGradient(0, 0, W, H); q.addColorStop(0, '#9fb4c9'); q.addColorStop(0.45, '#56677f'); q.addColorStop(0.55, '#8399b1'); q.addColorStop(1, '#3d4a60'); c.fillStyle = q; c.fillRect(0, 0, W, H); });
    glass.update(1);
    for (let k = 0; k < 4; k++) {
      const z = vz1 + (vz2 - vz1) * (k + 0.5) / 4;
      put(rbox(0.04, 0.86, 0.66, 0.02), wood, back + 0.01, 1.42, z);
      mesh(new THREE.PlaneGeometry(0.5, 0.7), new THREE.MeshBasicMaterial({ map: glass.tex, color: '#b8b8c0' }), back + 0.035, 1.42, z, g).rotation.y = Math.PI / 2;
      for (const s of [-1, 1]) for (const y of [1.12, 1.32, 1.52, 1.72]) mesh(new THREE.SphereGeometry(0.026, 12, 8), bulb, back + 0.05, y, z + s * 0.29, g);
      put(new THREE.CylinderGeometry(0.03, 0.03, 0.09, 14), mat(['#ff7db0', '#7fe4ff', '#ffd23f', '#b48cff'][k], { roughness: 0.4 }), vx2 - 0.17, 0.87, z - 0.16);
      put(rbox(0.1, 0.03, 0.13, 0.01), mat('#f0bd99', { roughness: 0.6 }), vx2 - 0.15, 0.84, z + 0.12);
      put(new THREE.CylinderGeometry(0.17, 0.17, 0.09, 20), plum, vx2 - 0.12, 0.47, z);
      put(new THREE.CylinderGeometry(0.03, 0.12, 0.42, 12), steel, vx2 - 0.12, 0.21, z);
    }
    // Sofa hinten um die Ecke, Teppich, Kostüme an der Wand zum Flur
    put(rbox(sx2 - sx1, 0.42, sz2 - sz1, 0.08), plum, (sx1 + sx2) / 2, 0.23, (sz1 + sz2) / 2);
    put(rbox(sx2 - sx1, 0.5, 0.2, 0.08), plum, (sx1 + sx2) / 2, 0.62, sz2 - 0.12);
    flat(14.3, 3.4, 16.2, 6, 0.012, mat('#5d4691', { tex: 'carpet', roughness: 1 }));
    const rod = put(new THREE.CylinderGeometry(0.014, 0.014, 1.7, 10), steel, 16.54, 1.75, 4.2); rod.rotation.x = Math.PI / 2;
    ['#ffd23f', '#e0262e', '#23a455', '#7b2fd0', '#f4f1ea', '#2c6fd6'].forEach((color, i) => put(rbox(0.26, 0.95 - (i % 3) * 0.12, 0.09, 0.04), mat(color, { tex: 'velvet', roughness: 0.9 }), 16.54, 1.22 + (i % 3) * 0.06, 3.6 + i * 0.24));
    picture(0.9, 0.62, 540, 372, 15.2, 1.6, 6.985, Math.PI, (c, W, H) => {
      c.fillStyle = '#fff6c9'; c.fillRect(0, 0, W, H); c.fillStyle = '#22232c'; c.textAlign = 'center';
      ['Vor der Sendung:', '1. Mikro an', '2. Hose zu', '3. Ziege zählen'].forEach((l, i) => { c.font = font(i ? 46 : 54, i ? 600 : 800); c.fillText(l, W / 2, 82 + i * 78, W - 40); });
    }, 0.8);
  }

  // ---------- Flur von der braunen Tür nach draußen, mit einem Knick ----------
  const [[hx1, hz1, end, hz], [bx1, , , hz2]] = L.HALLS, teal = mat('#3f7f78', { roughness: 0.6 }), roof = mat('#c9ccd6', { tex: 'plaster', roughness: 0.95 }), out = L.WAY_OUT.z, [dx1, , dx2] = L.DOORS.dressing.box;
  for (const [x1, z1, x2, z2] of L.HALLS) {
    flat(x1, z1, x2, z2, 0.006, mat('#6f7f86', { tex: 'tiles', roughness: 0.7 }));
    mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), roof, (x1 + x2) / 2, 2.75, (z1 + z2) / 2, g).rotation.x = Math.PI / 2;
  }
  put(new THREE.BoxGeometry(0.2, 2.2, 1.5), mat('#6a74a6', { tex: 'plaster', roughness: 0.92 }), L.FRONT - 0.1, 3.5, out); // Sturz über dem Ausgang
  // Sockel rundherum, jede Zeile eine Wand: x1, z1, x2, z2
  for (const [x1, z1, x2, z2] of [[hx1, hz1, end, hz1 + 0.02], [hx1, hz - 0.02, dx1, hz], [dx2, hz - 0.02, bx1, hz], [bx1, hz, bx1 + 0.02, hz2], [bx1, hz2 - 0.02, end, hz2], [end - 0.02, hz1, end, 3.75]]) put(new THREE.BoxGeometry(x2 - x1, 0.95, z2 - z1), teal, (x1 + x2) / 2, 0.475, (z1 + z2) / 2);
  for (const [x, z, w, d] of [[14.6, 0.65, 1, 0.16], [16.6, 0.65, 1, 0.16], [17.65, 3.4, 0.16, 1]]) mesh(rbox(w, 0.05, d, 0.02), lit('#eef3ff', 0.95), x, 2.71, z, g);
  plate('AUSGANG  →', '#5dff9b', end - 0.02, 2.4, 0.65, -Math.PI / 2, 1.1);
  plate('←  AUSGANG', '#5dff9b', 17.65, 2.4, hz2 - 0.02, Math.PI, 1.1);
  plate('RUHE, SENDUNG!', '#ff5a68', hx1 + 0.02, 2.6, 0.75, Math.PI / 2, 1.2);
  plate('←  STUDIO', '#ffffff', 15.6, 2.3, hz1 + 0.015, 0, 1.1);
  dressing();
  // Schwarzes Brett
  picture(1.3, 0.85, 780, 510, end - 0.02, 1.6, 0.95, -Math.PI / 2, (c, W, H) => {
    c.fillStyle = '#7a5230'; c.fillRect(0, 0, W, H); c.fillStyle = '#b98a55'; c.fillRect(18, 18, W - 36, H - 36);
    for (const [x, y, w, h, color, tilt, lines] of [[50, 50, 200, 180, '#fff6c9', -0.05, ['Wer hat die', 'Ziege', 'gefüttert?']], [290, 45, 210, 150, '#ffffff', 0.03, ['Kaffee: 20 ct', 'Mitleid: frei']], [545, 60, 185, 200, '#cfe8ff', 0.06, ['Moderator', 'bitte nicht', 'loben!']], [90, 280, 230, 170, '#ffd6de', 0.04, ['Straße:', 'erst fragen,', 'dann senden']], [400, 260, 260, 190, '#e3ffd9', -0.03, ['Heute im Studio:', 'dasselbe wie', 'gestern']]]) {
      c.save(); c.translate(x + w / 2, y + h / 2); c.rotate(tilt); c.fillStyle = color; c.fillRect(-w / 2, -h / 2, w, h); c.fillStyle = '#d23b2f'; c.beginPath(); c.arc(0, -h / 2 + 12, 8, 0, 7); c.fill();
      c.fillStyle = '#22232c'; c.font = font(30, 700); c.textAlign = 'center'; lines.forEach((l, i) => c.fillText(l, 0, -h / 2 + 58 + i * 42, w - 16)); c.restore();
    }
  }, 0.75);

  // Häuser gegenüber und an beiden Enden der Straße. seed: jede Reihe sieht anders aus, moon: nur eine hat den Mond
  const houses = (w, x, z, ry, seed, moon) => picture(w, 9, Math.round(w * 73), 660, x, 4.3, z, ry, (c, W, H) => {
    const noise = (n) => rough(n + seed);
    const sky = c.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0a0d1e'); sky.addColorStop(1, '#2a2547'); c.fillStyle = sky; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(255,255,255,${0.3 + noise(i) * 0.6})`; c.fillRect(noise(i + 9) * W, noise(i + 40) * H * 0.4, 2, 2); }
    if (moon) { c.fillStyle = '#f5efd2'; c.beginPath(); c.arc(W * 0.55, 74, 28, 0, 7); c.fill(); }
    for (let i = 0, x = 0; x < W; i++) {
      const w = 150 + noise(i * 3) * 130, h = H * (0.5 + noise(i * 5 + 2) * 0.28);
      c.fillStyle = `hsl(${225 + noise(i) * 40} 24% ${13 + noise(i + 3) * 7}%)`; c.fillRect(x, H - h, w - 4, h);
      for (let a = 0; a * 38 < w - 50; a++) for (let b = 0; b * 52 < h - 90; b++) { const on = noise(i * 91 + a * 13 + b * 7) > 0.62; c.fillStyle = on ? ['#ffd98a', '#ffc46b', '#a8d8ff'][Math.floor(noise(a + b * 5 + i) * 3)] : '#151a2a'; c.fillRect(x + 18 + a * 38, H - h + 22 + b * 52, 22, 30); }
      x += w;
    }
  });
  houses(END - START, (START + END) / 2, 12, Math.PI, 0, true);
  houses(12.4, END, 5.9, -Math.PI / 2, 500, false);
  houses(5, START, 9.6, Math.PI / 2, 900, false);
  // Bauzaun rechts und links vom Imbiss, dahinter geht es nicht weiter
  const edge = L.KIOSK[2] + 0.05;
  for (const [z1, z2] of [[-0.2, 1.4], [5.2, 6.25]]) {
    const w = z2 - z1;
    for (const [k, y] of [0.35, 0.72, 1.09].entries()) for (let i = 0; i < 5; i++) put(new THREE.BoxGeometry(0.05, 0.2, w / 5), mat((i + k) % 2 ? '#e9e4d8' : '#d23b2f', { roughness: 0.6 }), edge, y, z1 + (i + 0.5) * w / 5);
    for (const q of [z1 + 0.06, z2 - 0.06]) { put(new THREE.BoxGeometry(0.07, 1.25, 0.07), mat('#8a90a6', { roughness: 0.5 }), edge + 0.06, 0.62, q); put(rbox(0.5, 0.1, 0.16, 0.03), mat('#1b1d28', { roughness: 0.5 }), edge + 0.1, 0.05, q); }
    mesh(new THREE.SphereGeometry(0.07, 14, 10), lit('#ffb02e', 2), edge + 0.03, 1.3, (z1 + z2) / 2, g);
  }

  // ---------- Haltestelle, Imbiss, Laterne, Koffer ----------
  const steel = mat('#8a90a6', { tex: 'metal', metalness: 0.8, roughness: 0.35 }), dark = mat('#1b1d28', { roughness: 0.5 }), wood = mat('#a86c3f', { tex: 'grain', roughness: 0.7 });
  const [sx1, sz1, sx2, sz2] = L.SHELTER, sx = (sx1 + sx2) / 2;
  for (const x of [sx1 + 0.05, sx2 - 0.05]) for (const z of [sz1 + 0.05, sz2 - 0.05]) put(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 12), steel, x, 1.15, z);
  put(rbox(sx2 - sx1 + 0.2, 0.08, sz2 - sz1 + 0.25, 0.03), dark, sx, 2.34, (sz1 + sz2) / 2);
  put(rbox(sx2 - sx1 - 0.2, 0.06, 0.35, 0.02), wood, sx, 0.46, sz2 - 0.25);
  for (const x of [sx1 + 0.25, sx2 - 0.25]) put(rbox(0.06, 0.44, 0.28, 0.01), steel, x, 0.22, sz2 - 0.25);
  const stop = (ry) => picture(0.5, 0.5, 128, 128, sx2 + 0.25, 2.55, 5.95 + (ry ? -0.012 : 0.012), ry, (c) => { c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill(); c.strokeStyle = '#1c7a3c'; c.lineWidth = 9; c.beginPath(); c.arc(64, 64, 50, 0, 7); c.stroke(); c.fillStyle = '#1c7a3c'; c.font = font(76, 900); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('H', 64, 69); });
  stop(0); stop(Math.PI);
  put(new THREE.CylinderGeometry(0.025, 0.025, 2.5, 12), steel, sx2 + 0.25, 1.25, 5.95);

  const [kx1, kz1, kx2, kz2] = L.KIOSK, kx = (kx1 + kx2) / 2, kz = (kz1 + kz2) / 2;
  put(rbox(kx2 - kx1 - 0.1, 1.05, kz2 - kz1, 0.05), mat('#c83a2c', { roughness: 0.5 }), kx, 0.53, kz);
  put(rbox(kx2 - kx1 - 0.1, 0.3, kz2 - kz1, 0.05), mat('#f0ead8', { roughness: 0.6 }), kx, 2.45, kz);
  mesh(new THREE.BoxGeometry(0.1, 1.2, kz2 - kz1 - 0.1), lit('#ffdd9a', 0.6), kx + 0.3, 1.7, kz, g);
  for (const z of [kz1 + 0.05, kz2 - 0.05]) put(rbox(0.1, 1.3, 0.1, 0.02), steel, kx1 + 0.12, 1.7, z);
  for (let i = 0; i < 8; i++) { const m = put(new THREE.BoxGeometry(0.75, 0.02, (kz2 - kz1) / 8), mat(i % 2 ? '#b9b3a4' : '#a31d24', { roughness: 0.9 }), kx1 - 0.2, 2.42, kz1 + (i + 0.5) * (kz2 - kz1) / 8); m.rotation.z = 0.28; }
  put(rbox(0.4, 0.06, kz2 - kz1, 0.02), steel, kx1 - 0.02, 1.1, kz);
  for (const [z, color] of [[2.4, '#e0262e'], [2.6, '#ffcf2e']]) put(new THREE.CylinderGeometry(0.035, 0.04, 0.2, 14), mat(color, { roughness: 0.3 }), kx1, 1.23, z);
  const imbiss = plate('IMBISS', '#ffd23f', kx1 - 0.03, 2.85, kz, -Math.PI / 2, 2);

  const { x: lx, z: lz } = L.STREET_LAMP;
  put(new THREE.CylinderGeometry(0.05, 0.08, 3.9, 14), dark, lx, 1.95, lz);
  put(new THREE.CylinderGeometry(0.05, 0.3, 0.2, 18), dark, lx, 4.02, lz);
  mesh(new THREE.SphereGeometry(0.17, 20, 14), lit('#ffe0a6', 2.4), lx, 3.87, lz, g);
  // Lichter bleiben immer in der Szene und werden nur dunkel, sonst baut die Grafikkarte alle Oberflächen neu
  const lamps = [[lx - 0.9, 3.7, 4.2, '#ffd7a0', 24], [21.6, 3.4, 1.6, '#c7d3ff', 26], [15.4, 2.45, 2.4, '#eef3ff', 4]].map(([x, y, z, color, power]) => { const l = new THREE.PointLight(color, 0, 11, 1.6); l.position.set(x, y, z); scene.add(l); return [l, power]; });


  // ---------- Leute ----------
  const hat = (p, kind, color) => {
    const h = new THREE.Group(), m = mat(color, { tex: 'knit', roughness: 0.85 });
    if (kind) { // Hut mit Krempe
      mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.13, 24), m, 0, 0.05, 0, h); mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.018, 28), m, 0, -0.01, 0, h); mesh(new THREE.CylinderGeometry(0.139, 0.139, 0.035, 24), mat('#1b1d28'), 0, 0.012, 0, h);
    } else { // Mütze mit Bommel
      mesh(new THREE.SphereGeometry(0.152, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), m, 0, -0.05, 0, h); mesh(new THREE.TorusGeometry(0.146, 0.022, 10, 26), m, 0, -0.04, 0, h).rotation.x = Math.PI / 2; mesh(new THREE.SphereGeometry(0.045, 12, 10), mat('#ffffff', { tex: 'knit' }), 0, 0.12, 0, h);
    }
    h.position.set(0, kind ? 0.3 : 0.24, -0.01);
    h.scale.setScalar(1.5);
    p.userData.head.add(h);
  };
  const LOOKS = [
    { shirt: '#7a4b8f', style: 'long', hair: '#7b4a26', skin: SKINS[0] }, { shirt: '#2f5f9e', style: 'long', hair: '#2a1d16', skin: SKINS[3] },
    { shirt: '#4a4d5c', style: 'short', hair: '#8d8f98', skin: SKINS[5], glasses: true }, { shirt: '#3d6b4f', style: 'short', hair: '#2a1d16', skin: SKINS[2] },
    { shirt: '#e8863d', style: 'spiky', hair: '#d8b25e', skin: SKINS[1] }, { shirt: '#36a3b0', style: 'spiky', hair: '#6b3f22', skin: SKINS[4] },
  ];
  const people = PEOPLE.map((who, i) => {
    const p = person({ ...LOOKS[i], cloth: 'weave', jacket: who.voice < 2, shadow: false });
    hat(p, who.voice < 2, HATS[who.hat]);
    p.visible = false; p.rotation.y = Math.PI; p.userData.offset = i * 1.7;
    g.add(p);
    return p;
  });
  const pest = person({ shirt: '#ff4fa3', style: 'curly', hair: '#b5482a', cloth: 'knit', shadow: false });
  pest.visible = false; pest.rotation.y = Math.PI;
  g.add(pest);

  // ---------- Bus ----------
  const bus = new THREE.Group(), paint = mat('#f0b429', { roughness: 0.35, metalness: 0.2 }), glass = lit('#ffeec2', 0.8);
  g.add(bus);
  mesh(rbox(8, 2.3, 2.2, 0.18), paint, 0, 1.55, 0, bus);
  for (let i = 0; i < 6; i++) mesh(rbox(1.05, 0.8, 0.03, 0.04), glass, -3.05 + i * 1.2, 1.95, -1.1, bus);
  mesh(rbox(0.04, 1.1, 1.9, 0.04), glass, -4, 1.9, 0, bus);
  for (const x of [-2.7, 2.6]) mesh(new THREE.CylinderGeometry(0.45, 0.45, 2.25, 24), dark, x, 0.42, 0, bus).rotation.x = Math.PI / 2;
  for (const z of [-0.75, 0.75]) mesh(new THREE.SphereGeometry(0.13, 14, 10), lit('#fff3d0', 3), -4, 0.85, z, bus);
  const line = plate('13  NACH HAUSE', '#ffb347', 0, 2.52, -1.13, Math.PI, 2.6);
  bus.add(line);

  // ---------- Kamera 4 ----------
  const cam = new THREE.Group(), body = new THREE.Group(), legs = new THREE.Group();
  scene.add(cam); // nicht in g: Zwischen den Einsätzen wartet sie im Studio auf ihrem Wagen
  cam.add(body, legs);
  mesh(rbox(0.3, 0.32, 0.56, 0.06), mat('#565e7c', { tex: 'leather', bump: 0.6, roughness: 0.42 }), 0, 0, 0, body);
  mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.26, 20), dark, 0, 0, -0.38, body).rotation.x = Math.PI / 2;
  mesh(rbox(0.07, 0.07, 0.3, 0.02), dark, 0, 0.23, -0.02, body);
  const four = board(128, 128, (c) => { c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(64, 64, 60, 0, 7); c.fill(); c.fillStyle = '#111'; c.font = font(92, 900); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('4', 64, 70); });
  four.update(1);
  const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: four.tex })); badge.scale.set(0.22, 0.22, 1); badge.position.y = 0.42; body.add(badge);
  const tally = mesh(new THREE.SphereGeometry(0.045, 12, 8), lit('#ff2a2a', 3), 0, 0.3, -0.15, body);
  for (let k = 0; k < 3; k++) { const leg = mesh(new THREE.CylinderGeometry(0.022, 0.03, 1.36), dark, Math.sin(k * 2.09) * 0.2, 0.64, Math.cos(k * 2.09) * 0.2, legs); leg.rotation.set(-Math.cos(k * 2.09) * 0.3, 0, Math.sin(k * 2.09) * 0.3); }
  const rack = g.children.length;
  g.traverse((o) => { if (o.isMesh && o.material.isMeshStandardMaterial && o.geometry.type !== 'PlaneGeometry') o.castShadow = true; });
  put(rbox(0.5, 0.95, 0.5, 0.04), mat('#23252f', { tex: 'leather', roughness: 0.5 }), L.CAM_RACK.x, 0.6, L.CAM_RACK.z);
  for (const y of [0.16, 1.05]) put(rbox(0.54, 0.05, 0.54, 0.01), steel, L.CAM_RACK.x, y, L.CAM_RACK.z);
  for (const x of [-0.18, 0.18]) for (const z of [-0.18, 0.18]) put(new THREE.SphereGeometry(0.06, 12, 8), dark, L.CAM_RACK.x + x, 0.06, L.CAM_RACK.z + z);
  while (g.children.length > rack) scene.add(g.children[rack]);
  sign('KAMERA 4', '#ffd23f', L.CAM_RACK.x, 2.05, -0.12, Math.PI, 0.9);
  // Das Reportermikro steht in der Tonkabine auf einem Schränkchen im Ständer
  mesh(rbox(0.6, 0.86, 0.5, 0.03), mat('#a86c3f', { tex: 'grain', roughness: 0.7 }), L.CASE.x, 0.43, L.CASE.z, scene);
  for (const y of [0.28, 0.6]) { mesh(rbox(0.52, 0.27, 0.02, 0.01), mat('#8c5a3a', { tex: 'grain', roughness: 0.5 }), L.CASE.x, y, L.CASE.z + 0.25, scene); mesh(new THREE.SphereGeometry(0.02, 12, 8), steel, L.CASE.x, y, L.CASE.z + 0.27, scene); }
  mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.03, 24), dark, L.CASE.x, 0.875, L.CASE.z, scene);
  mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.08, 18), dark, L.CASE.x, 0.93, L.CASE.z, scene);
  const mic = item('mic'); mic.position.set(L.CASE.x, 1.04, L.CASE.z); scene.add(mic);
  sign('MIKRO', '#ffd23f', L.CASE.x, 1.75, 0.12, 0, 0.7);
  cam.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const eye = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 40), target = new THREE.WebGLRenderTarget(384, 216, { type: THREE.HalfFloatType }), v1 = new THREE.Vector3();
  const now = freshField();
  function aim(f, dt) {
    const hop = Math.hypot(f.x - now.x, f.z - now.z) > 2;
    for (const k of ['x', 'z', 'h', 'pitch', 'fov']) now[k] = hop ? f[k] : damp(now[k], f[k], 14, dt);
    now.yaw = hop ? f.yaw : now.yaw + Math.atan2(Math.sin(f.yaw - now.yaw), Math.cos(f.yaw - now.yaw)) * (1 - Math.exp(-14 * dt));
    const l = fieldLens(now);
    eye.position.set(...l.eye);
    eye.lookAt(v1.set(...l.look).add(eye.position));
    if (Math.abs(eye.fov - now.fov) > 0.01) { eye.fov = now.fov; eye.updateProjectionMatrix(); }
    cam.position.set(now.x, 0, now.z);
    cam.rotation.y = now.yaw;
    body.position.y = now.h;
    body.rotation.x = now.pitch;
  }

  // ---------- Sprechblasen ----------
  const bubble = () => {
    const b = board(1024, 190, (c, W, H, text) => {
      c.fillStyle = '#fff'; c.beginPath(); c.roundRect(4, 4, W - 8, H - 50, 44); c.fill();
      c.beginPath(); c.moveTo(W / 2 - 26, H - 48); c.lineTo(W / 2 + 26, H - 48); c.lineTo(W / 2, H - 6); c.fill();
      c.fillStyle = '#15161d'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(58, 800); c.fillText(text, W / 2, H / 2 - 22, W - 60);
    }), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: b.tex, color: '#d8d8de', fog: false }));
    s.scale.set(2.5, 0.464, 1);
    g.add(s);
    return (text, x, z) => { b.update(text, text); s.visible = !!text; s.position.set(x, 2.4, z); };
  };
  const asks = bubble(), answers = bubble();

  let shut = 0;
  return {
    group: g, target, eye, body: cam, badge: badge.material,
    // open: Die Tür steht gerade offen. rep: wo der Reporter steht. mine: Den eigenen Text zeigt die Hinweiskarte
    update(v, dt, time, { open, inner: ajar, rep, mine }) {
      const st = v?.stage?.kind === 'outside' ? v.stage : null;
      shut = open ? 0 : shut + dt;
      inner.rotation.y = damp(inner.rotation.y, ajar ? 1.5 : 0, 6, dt);
      g.visible = shut < 0.6;
      for (const [l, p] of lamps) l.intensity = g.visible ? p : 0;
      aim(v?.field ?? freshField(), dt);
      mic.visible = !v?.players?.some((p) => p.item === 'mic') && !(v?.stage?.kind === 'outside' && v.stage.rep === 'lady');
      body.visible = badge.visible = !v?.field?.by;
      legs.visible = body.visible && now.x > L.FRONT;
      tally.visible = v?.live === 3;
      if (!g.visible) return;
      imbiss.material.opacity = Math.sin(time * 1.3) > -0.96 ? 1 : 0.35;
      const says = v ? bubbles(v) : {};
      people.forEach((p, i) => {
        const at = st ? st.people.indexOf(i) : -1, u = p.userData, talks = at >= 0 && at === says.at;
        p.visible = at >= 0;
        if (at < 0) return;
        p.position.set(L.PASSERS[at].x, 0, L.PASSERS[at].z);
        const near = rep && Math.hypot(rep.x - p.position.x, rep.z - p.position.z) < 2.2, turn = near ? Math.max(-1, Math.min(1, Math.atan2(rep.x - p.position.x, rep.z - p.position.z) - Math.PI + (rep.x < p.position.x ? Math.PI * 2 : 0))) : 0;
        u.head.rotation.set(Math.sin(time * 0.9 + u.offset) * 0.04, damp(u.head.rotation.y, near ? turn : Math.sin(time * 0.4 + u.offset) * 0.5, 5, dt), 0);
        u.mouth.scale.y = talks ? 0.3 + Math.abs(Math.sin(time * 10)) * 0.7 : 0.2;
        u.mood = talks ? 0.4 : 0;
        if (talks) reach(p, 1, 0.26 + Math.sin(time * 2.3) * 0.05, 1.2 + Math.cos(time * 2.9) * 0.07, 0.36, { shape: 'open', twist: -0.6 });
        settle(p, dt, `${talks}`);
        life(p, time + u.offset, dt);
      });
      const said = says.at === undefined ? null : L.PASSERS[says.at];
      answers(says.passer ?? '', said?.x ?? 0, said?.z ?? 0);
      asks(rep && !mine ? says.rep ?? '' : '', rep?.x ?? 0, rep?.z ?? 0);
      pest.visible = !!st?.prank;
      if (st?.prank) {
        pest.position.set(st.prank.x, Math.abs(Math.sin(time * 6)) * 0.12, st.prank.z);
        pest.userData.mouth.scale.y = 0.8; pest.userData.mood = 1;
        for (const i of [0, 1]) reach(pest, i, (i ? 1 : -1) * (0.32 + Math.sin(time * 11 + i) * 0.12), 1.95, 0.1, { shape: 'open', twist: 1.5, out: 0.9 });
        settle(pest, dt, 'wave'); life(pest, time, dt);
      }
      const k = st?.bus ? (v.t - st.bus.from) / BUS : -1;
      bus.visible = k >= 0 && k < 1.2;
      bus.position.set(41 - k * 30, 0, 8);
    },
  };
}
