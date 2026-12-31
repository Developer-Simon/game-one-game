// Ausstattung ohne Spielfunktion. Alles steht an Wänden oder auf Möbeln, damit die Laufwege aus layout.js frei bleiben.
import * as THREE from 'three';
import * as L from './layout.js';
import { bake, mat, mesh, rbox } from '../../core/figure.js';
import { metres } from '../../core/textures.js';

export function decorate(scene, { board, font, kitchen }) {
  const g = new THREE.Group();
  scene.add(g);
  const box = (w, h, d, m, x, y, z, r = 0.02) => mesh(rbox(w, h, d, r), m, x, y, z, g);
  const cyl = (a, b, h, m, x, y, z, n = 18) => mesh(metres(new THREE.CylinderGeometry(a, b, h, n)), m, x, y, z, g);

  // Holzsockel an allen Wänden
  const wainscot = mat('#8a5533', { tex: 'grain', roughness: 0.55 }), trim = mat('#5b351f', { tex: 'grain', roughness: 0.5 });
  for (const [x1, z1, x2, z2] of L.WALLS) {
    const w = x2 - x1 + 0.05, d = z2 - z1 + 0.05, x = (x1 + x2) / 2, z = (z1 + z2) / 2;
    mesh(new THREE.BoxGeometry(w, 0.86, d), wainscot, x, 0.43, z, g);
    mesh(new THREE.BoxGeometry(w + 0.03, 0.05, d + 0.03), trim, x, 0.88, z, g);
    mesh(new THREE.BoxGeometry(w + 0.03, 0.1, d + 0.03), trim, x, 0.05, z, g);
  }

  // Vorhänge mit echten Falten
  const curtain = (width, height, color, x, y, z, ry, folds) => {
    const p = metres(new THREE.PlaneGeometry(width, height, Math.round(width * 28), 6)), a = p.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const u = a.getX(i), v = 0.5 - a.getY(i) / height;
      a.setZ(i, (Math.sin(u * folds) * 0.075 + Math.sin(u * folds * 0.37 + 1) * 0.04) * (0.6 + v * 0.5));
      a.setX(i, u + Math.sin(u * folds * 2) * 0.02 * v);
    }
    p.computeVertexNormals();
    mesh(p, mat(color, { tex: 'velvet', roughness: 0.85, side: THREE.DoubleSide }), x, y, z, g).rotation.y = ry;
  };
  curtain(2.9, 4.2, '#b3203f', -1.4, 2.3, -6.74, 0, 17);
  curtain(2.9, 4.2, '#b3203f', 11.4, 2.3, -6.74, 0, 17);
  curtain(15.8, 4.3, '#2c2a5e', 5, 2.25, 6.8, Math.PI, 13);
  const rod = mat('#c9a24a', { metalness: 0.9, roughness: 0.25 });
  for (const [w, x] of [[2.9, -1.4], [2.9, 11.4]]) cyl(0.03, 0.03, w, rod, x, 4.42, -6.74).rotation.z = Math.PI / 2;

  // Akustikschaum in der Tonkabine
  const foams = ['#3d4358', '#2c7f86'].map((c) => mat(c, { tex: 'foam', bump: 1.4, roughness: 1 }));
  for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) box(0.58, 0.58, 0.07, foams[(i + j) % 2], -8.4 + i * 0.64, 1.35 + j * 0.64, 0.15);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) box(0.07, 0.58, 0.58, foams[(i + j) % 2], -8.94, 1.35 + j * 0.64, 4 + i * 0.64);

  // Aushänge
  const poster = (title, line, a, b, icon, x, y, z, ry, w = 0.9) => {
    const p = board(360, 512, (c, W, H) => {
      const f = c.createLinearGradient(0, 0, W, H);
      f.addColorStop(0, a); f.addColorStop(1, b);
      c.fillStyle = '#f3ead6'; c.fillRect(0, 0, W, H);
      c.fillStyle = f; c.fillRect(16, 16, W - 32, H - 32);
      c.save(); c.beginPath(); c.rect(16, 16, W - 32, H - 32); c.clip();
      c.globalAlpha = 0.14; c.fillStyle = '#fff';
      for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(W / 2, 215); c.arc(W / 2, 215, 500, i * Math.PI / 6, i * Math.PI / 6 + 0.26); c.fill(); }
      c.restore();
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '150px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; c.fillText(icon, W / 2, 215);
      c.font = font(44, 900); c.fillText(title, W / 2, 372, W - 56);
      c.font = font(23, 600); c.fillText(line, W / 2, 424, W - 56);
    });
    p.update(1);
    const m = mesh(new THREE.PlaneGeometry(w, w * 512 / 360), new THREE.MeshStandardMaterial({ map: p.tex, roughness: 0.55 }), x, y, z, scene);
    m.rotation.y = ry;
    m.receiveShadow = true;
  };
  poster('DER BOCK', 'Krimi, dienstags 20:15', '#1f6f5c', '#0f2f3f', '🐐', 12.97, 2.05, 5.3, -Math.PI / 2);
  poster('HEISSER HERD', 'Kochen ohne Versicherung', '#e8662c', '#8f1d2c', '🔥', 14.6, 2.05, -6.97, 0);
  poster('WETTER', 'Wir raten auch nur', '#3a8fd6', '#3b2f7f', '⛈️', 12.97, 2.05, 2.4, -Math.PI / 2);
  poster('RUHE!', 'Der Senderchef hört mit', '#c22a52', '#4a1748', '🤫', -3.13, 1.9, -2.95, -Math.PI / 2, 0.8);
  poster('ENTENQUIZ', 'Quak ist die Antwort', '#e5a91f', '#c2491d', '🦆', -2.87, 1.9, -2.95, Math.PI / 2, 0.8);

  // Pinnwand in der Regie
  box(0.05, 1.1, 1.7, trim, -8.95, 1.8, -4.2);
  box(0.05, 0.98, 1.58, mat('#c8935a', { tex: 'plaster', bump: 2, roughness: 1 }), -8.93, 1.8, -4.2);
  ['#fff6a8', '#ffc7d6', '#c6efff', '#ffffff', '#d5f5c4', '#fff6a8', '#ffffff'].forEach((c, i) => {
    const y = 2.02 - (i % 2) * 0.42, z = -4.8 + i * 0.2;
    box(0.006, 0.2, 0.17, mat(c, { tex: 'card', bump: 0.3 }), -8.898, y, z, 0.002).rotation.x = Math.sin(i * 5) * 0.13;
    mesh(new THREE.SphereGeometry(0.014, 10, 8), mat('#e0263e', { roughness: 0.2 }), -8.89, y + 0.075, z, g);
  });

  // Pflanzen
  const pot = mat('#c86f45', { tex: 'plaster', roughness: 0.9 }), soil = mat('#3a271b', { tex: 'carpet' }), leaf = mat('#3f8f4f', { tex: 'leather', roughness: 0.6 });
  const blade = new THREE.SphereGeometry(0.1, 10, 8);
  blade.scale(0.75, 3.1, 0.14).translate(0, 0.3, 0);
  for (const [x, z] of [[-3.5, 6.6], [12.5, 6.45], [-8.55, -6.55]]) {
    cyl(0.2, 0.14, 0.34, pot, x, 0.17, z);
    cyl(0.18, 0.18, 0.02, soil, x, 0.335, z);
    for (let i = 0; i < 11; i++) {
      const l = mesh(blade, leaf, x, 0.32, z, g);
      l.rotation.set(0.25 + (i % 3) * 0.24, i * 2.4, 0, 'YXZ');
      l.scale.setScalar(0.85 + (i % 4) * 0.12);
    }
  }

  // Kabel am Boden, Klebekreuze auf der Bühne
  const rubber = mat('#14151c', { roughness: 0.55 });
  L.CAMS.forEach(({ x, z }, i) => {
    const points = [[x, z], [x - 0.6, z + 0.9], [x * 0.5, 1 + i * 0.35], [-1.6, 0.9 + i * 0.12], [-2.75, 1 + i * 0.05]].map(([a, b]) => new THREE.Vector3(a, 0.012, b));
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 60, 0.014, 6), rubber, 0, 0, 0, g);
  });
  const tape = mat('#ffd23f', { tex: 'weave', roughness: 0.7 });
  for (const x of [2.95, 7.05]) for (const r of [0.78, -0.78]) box(0.34, 0.006, 0.05, tape, x, 0.065, -3.75, 0.002).rotation.y = r;

  // Küche: Brett mit Gemüse, Gewürze, Kochlöffel. Liegt auf der Kulisse und rollt mit
  const food = new THREE.Group(), top = 1.01, bright = mat('#d3a066', { tex: 'grain' });
  const lay = (w, h, dd, m, x, y, z, r = 0.02) => mesh(rbox(w, h, dd, r), m, x, y, z, food), roll = (a, b, h, m, x, y, z, n = 18) => mesh(metres(new THREE.CylinderGeometry(a, b, h, n)), m, x, y, z, food);
  lay(0.42, 0.03, 0.27, bright, 0.56, top + 0.018, 0.2, 0.012);
  const tomato = mat('#e2382e', { roughness: 0.22 }), green = mat('#4c9a3d');
  for (const [x, z, r] of [[0.46, 0.18, 0.052], [0.56, 0.26, 0.046]]) {
    mesh(new THREE.SphereGeometry(r, 18, 12), tomato, x, top + 0.035 + r * 0.9, z, food).scale.y = 0.88;
    roll(0.004, 0.024, 0.014, green, x, top + 0.035 + r * 1.8, z, 5);
  }
  mesh(metres(new THREE.ConeGeometry(0.026, 0.2, 12)), mat('#f08327', { tex: 'grain' }), 0.66, top + 0.058, 0.14, food).rotation.set(0, 0.7, Math.PI / 2);
  lay(0.17, 0.004, 0.03, mat('#d9dee6', { metalness: 1, roughness: 0.15 }), 0.53, top + 0.037, 0.1, 0.002);
  lay(0.1, 0.022, 0.024, trim, 0.67, top + 0.045, 0.075, 0.008);
  ['#c23b2a', '#d9a520', '#5b8c3a'].forEach((c, i) => {
    roll(0.036, 0.036, 0.1, mat(c, { tex: 'plaster', roughness: 0.3 }), 0.46 + i * 0.1, top + 0.05, -0.32);
    roll(0.038, 0.038, 0.022, trim, 0.46 + i * 0.1, top + 0.11, -0.32);
  });
  roll(0.011, 0.013, 0.42, bright, 0.12, 1.36, 0.02, 10).rotation.z = -0.5;
  food.children.forEach((o) => { o.castShadow = o.receiveShadow = true; });
  bake(food);
  kitchen.add(food);

  // Moderationstisch: Karten und Mikrofon
  for (let i = 0; i < 3; i++) box(0.2, 0.004, 0.13, mat('#fbf7ec', { tex: 'card', bump: 0.2 }), 4.55 + i * 0.012, 1.03 + i * 0.005, -4.15, 0.002).rotation.y = 0.12 + i * 0.09;
  cyl(0.065, 0.075, 0.02, rubber, 5.35, 1.035, -4.1);
  cyl(0.008, 0.008, 0.26, mat('#9aa1b0', { metalness: 0.9, roughness: 0.25 }), 5.35, 1.16, -4.14, 8).rotation.x = -0.3;
  mesh(new THREE.SphereGeometry(0.034, 16, 12), mat('#23252f', { tex: 'weave', bump: 3 }), 5.35, 1.29, -4.18, g).scale.y = 1.25;

  // Tassen in Regie und Ton
  for (const [x, z, c] of [[-4.3, -6, '#2fb6c4'], [-8.15, -5.98, '#f0b13a'], [-4.2, 5.6, '#e4577d']]) {
    const china = mat(c, { roughness: 0.25 });
    cyl(0.042, 0.036, 0.09, china, x, 1.025, z);
    cyl(0.036, 0.036, 0.004, mat('#3a2113', { roughness: 0.15 }), x, 1.07, z);
    mesh(new THREE.TorusGeometry(0.026, 0.007, 8, 16), china, x + 0.05, 1.022, z, g).rotation.y = 0.4;
  }
  for (const o of g.children) { o.receiveShadow = true; o.castShadow = o.material !== wainscot && o.material !== trim && o.geometry.type !== 'PlaneGeometry'; }
  bake(g);

  // Staub im Scheinwerferlicht
  const dust = new THREE.BufferGeometry(), at = new Float32Array(240 * 3);
  for (let i = 0; i < 240; i++) at.set([-1 + Math.random() * 12, 0.4 + Math.random() * 3.6, -6 + Math.random() * 8], i * 3);
  dust.setAttribute('position', new THREE.BufferAttribute(at, 3));
  const dot = board(32, 32, (c) => { const f = c.createRadialGradient(16, 16, 0, 16, 16, 15); f.addColorStop(0, '#fff'); f.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = f; c.fillRect(0, 0, 32, 32); });
  dot.update(1);
  const motes = new THREE.Points(dust, new THREE.PointsMaterial({ map: dot.tex, size: 0.022, transparent: true, opacity: 0.35, depthWrite: false, color: '#ffe9c8', blending: THREE.AdditiveBlending }));
  scene.add(motes);
  return (time, power, calm) => {
    motes.material.opacity = 0.35 * power;
    if (!calm) motes.position.set(Math.sin(time * 0.11) * 0.5, Math.sin(time * 0.17) * 0.25, Math.cos(time * 0.09) * 0.4);
  };
}
