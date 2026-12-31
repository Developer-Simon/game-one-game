// Kulissen auf Rollen, Requisitenraum und Bodenmarkierungen. Nur Anzeige, wo etwas steht, sagt der Host.
import * as THREE from 'three';
import * as L from './layout.js';
import { mat, mesh, rbox } from '../../core/figure.js';
import { NAMES } from './change.js';
import { metres } from '../../core/textures.js';

const BLUE = '#2f8fff', ORANGE = '#ff8a2a', YELLOW = '#ffd23f';
const LETTERS = ['A', 'B', 'C'];
const damp = (from, to, speed, dt) => from + (to - from) * (1 - Math.exp(-speed * dt));
const lit = (color, strength) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength) });

export function createSets(scene, { board, font, sign, wall }) {
  const wood = mat('#a86c3f', { tex: 'grain', roughness: 0.7 }), metal = mat('#8a90a6', { tex: 'metal', metalness: 0.8, roughness: 0.35 }), black = mat('#1b1d28', { roughness: 0.5 });
  const picture = (w, h, W, H, parent, x, y, z, ry, draw) => {
    const b = board(W, H, draw), m = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: b.tex, transparent: true, color: '#d8d8de' }), x, y, z, parent);
    m.rotation.y = ry;
    return b;
  };

  // ---------- Requisitenraum ----------
  const H = 4.6, flat = (x1, z1, x2, z2, y, material, up) => { const m = mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), material, (x1 + x2) / 2, y, (z1 + z2) / 2, scene); m.rotation.x = up ? -Math.PI / 2 : Math.PI / 2; m.receiveShadow = true; };
  flat(13, -7, 18.2, -0.4, 0.002, mat('#7d6a55', { tex: 'grain', roughness: 0.8 }), true);
  flat(13.2, -7.2, 18.4, -0.3, H, mat('#12141f', { tex: 'plaster' }), false);
  const { x: gx, from, to } = L.GATE;
  mesh(new THREE.BoxGeometry(0.2, H - 2.5, to - from), wall, gx, (H + 2.5) / 2, (from + to) / 2, scene);
  for (const z of [from - 0.05, to + 0.05]) mesh(new THREE.BoxGeometry(0.28, 2.5, 0.1), wood, gx, 1.25, z, scene);
  mesh(new THREE.BoxGeometry(0.28, 0.12, to - from + 0.2), wood, gx, 2.5, (from + to) / 2, scene);
  sign('REQUISITENRAUM', YELLOW, gx - 0.12, 2.82, (from + to) / 2, -Math.PI / 2, 2.1);
  sign('STUDIO', '#ffffff', gx + 0.12, 2.82, (from + to) / 2, Math.PI / 2);
  // Vorhang: zwei Hälften, jede hängt an ihrem Rand und rafft sich dorthin zusammen
  const half = (to - from) / 2 + 0.04, cloth = mat('#8c1f4a', { tex: 'velvet', roughness: 0.85, side: THREE.DoubleSide });
  const drapes = [from, to].map((z, i) => {
    const p = metres(new THREE.PlaneGeometry(half, 2.44, 44, 4)), a = p.attributes.position;
    for (let k = 0; k < a.count; k++) { const u = a.getX(k) + half / 2; a.setXYZ(k, u, a.getY(k), Math.sin(u * 19 + i) * 0.045 + Math.sin(u * 7) * 0.02); }
    p.computeVertexNormals();
    const m = mesh(p, cloth, gx, 1.23, z, scene);
    m.rotation.y = i ? Math.PI / 2 : -Math.PI / 2;
    m.castShadow = m.receiveShadow = true;
    return m;
  });
  const gold = mat('#c9a24a', { metalness: 0.9, roughness: 0.25 });
  const pulls = [-1, 1].map((side) => { // Seil auf beiden Seiten der Wand
    const g = new THREE.Group(); g.position.set(gx + side * 0.16, 0, L.CURTAIN.z); scene.add(g);
    mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.25, 8), gold, 0, 1.75, 0, g); mesh(new THREE.CylinderGeometry(0.02, 0.055, 0.17, 14), cloth, 0, 1.06, 0, g); mesh(new THREE.SphereGeometry(0.035, 14, 10), gold, 0, 1.15, 0, g);
    return g;
  });
  let gather = 0;
  const bulb = new THREE.PointLight('#ffe2b8', 17, 9, 1.6);
  bulb.position.set(15.6, 3.5, -3.7);
  scene.add(bulb);
  mesh(new THREE.SphereGeometry(0.09, 16, 12), lit('#ffe2b8', 2), 15.6, 3.7, -3.7, scene);
  mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.9), black, 15.6, 4.2, -3.7, scene);
  for (const [w, h, x, y, z] of [[0.6, 0.5, 13.6, 0, -6.6], [0.42, 0.36, 13.62, 0.5, -6.62], [0.5, 0.42, 13.55, 0, -6]]) mesh(rbox(w, h, w, 0.02), mat('#b98a55', { tex: 'card', roughness: 0.9 }), x, y + h / 2, z, scene); // Kartons

  // Klebeband am Boden: hier gehört eine Kulisse hin. Leuchtet, solange sie noch nicht da ist
  const tape = board(512, 280, (c, W, HH) => { c.strokeStyle = '#fff'; c.lineWidth = 16; c.setLineDash([46, 24]); c.strokeRect(12, 12, W - 24, HH - 24); });
  tape.update(1);
  const mark = ({ x, z }, y) => { const m = mesh(new THREE.PlaneGeometry(2.06, 1.14), new THREE.MeshBasicMaterial({ map: tape.tex, transparent: true, depthWrite: false, color: YELLOW }), x, y, z, scene); m.rotation.x = -Math.PI / 2; return m; };
  const stageMark = mark(L.SET_SPOT, 0.068), marks = Object.fromEntries(Object.entries(L.DEPOT).map(([id, at]) => {
    sign(NAMES[id].split(' ')[1].toUpperCase(), '#ffffff', 18.17, 1.62, at.z, -Math.PI / 2, 1.15);
    return [id, mark(at, 0.012)];
  }));

  // ---------- Die vier Kulissen ----------
  const groups = Object.fromEntries(Object.keys(L.DEPOT).map((id) => {
    const g = new THREE.Group();
    scene.add(g);
    for (const x of [-0.78, 0.78]) for (const z of [-0.38, 0.38]) { const w = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 14), black, x, 0.05, z, g); w.rotation.z = Math.PI / 2; g.userData.wheels = [...(g.userData.wheels ?? []), w]; }
    return [id, g];
  }));

  const stand = groups.stand;
  mesh(rbox(1.8, 0.86, 0.8, 0.05), mat('#d8456b', { tex: 'grain', roughness: 0.5 }), 0, 0.53, 0, stand);
  mesh(rbox(1.84, 0.05, 0.9, 0.02), wood, 0, 0.98, 0, stand);
  for (const x of [-0.84, 0.84]) mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.25), metal, x, 1.6, -0.3, stand);
  for (let i = 0; i < 6; i++) mesh(rbox(0.31, 0.03, 0.8, 0.01), mat(i % 2 ? '#fff4e0' : '#e2385a', { tex: 'weave' }), -0.775 + i * 0.31, 2.2, 0, stand).rotation.x = 0.22;
  picture(1.6, 0.5, 768, 240, stand, 0, 0.55, 0.405, 0, (c, W, HH) => { c.fillStyle = YELLOW; c.beginPath(); c.roundRect(0, 0, W, HH, 40); c.fill(); c.fillStyle = '#2a1405'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(94, 900); c.fillText('ALLES MUSS RAUS', W / 2, 92, W - 60); c.font = font(48, 700); c.fillText('Auch der Moderator', W / 2, 180); }).update(1);

  const sky = groups.weather;
  mesh(rbox(1.84, 0.14, 0.92, 0.04), black, 0, 0.17, 0, sky);
  mesh(rbox(1.5, 1.6, 0.08, 0.03), wood, 0.16, 1.4, -0.3, sky);
  mesh(new THREE.BoxGeometry(0.08, 0.6, 0.08), metal, 0.16, 0.5, -0.32, sky);
  const map = picture(1.4, 1.5, 560, 600, sky, 0.16, 1.4, -0.25, 0, (c, W, HH, on) => {
    const g = c.createLinearGradient(0, 0, 0, HH); g.addColorStop(0, '#2f7fd0'); g.addColorStop(1, '#8fd0ef'); c.fillStyle = g; c.fillRect(0, 0, W, HH);
    c.fillStyle = '#6fb35a'; c.strokeStyle = '#fff'; c.lineWidth = 7; c.beginPath();
    [[250, 70], [330, 90], [400, 80], [440, 190], [410, 290], [450, 400], [360, 530], [220, 540], [150, 440], [90, 380], [110, 250], [170, 210], [180, 110]].forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath(); c.fill(); c.stroke();
    c.font = '92px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const icons = on.length ? on.map((e) => ({ sun: '☀️', rain: '🌧️', snow: '❄️', wind: '💨', thunder: '⚡' })[e]) : ['❓', '❓', '❓'];
    icons.forEach((e, i) => c.fillText(e, 280 + (i % 2 ? 80 : -80), 190 + i * 130));
  });
  // Windmaschine links an der Wetterwand
  const fan = new THREE.Group();
  fan.position.set(L.WIND.x - L.SET_SPOT.x, 0.85, 0.12);
  sky.add(fan);
  mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.6), metal, 0, -0.32, 0, fan);
  mesh(new THREE.TorusGeometry(0.25, 0.025, 10, 32), mat('#2fb0a8', { roughness: 0.4 }), 0, 0.1, 0, fan).rotation.y = Math.PI / 2;
  const blades = new THREE.Group();
  blades.position.y = 0.1;
  fan.add(blades);
  for (let i = 0; i < 4; i++) { const b = mesh(rbox(0.015, 0.21, 0.09, 0.006), metal, 0, Math.cos(i * Math.PI / 2) * 0.11, Math.sin(i * Math.PI / 2) * 0.11, blades); b.rotation.x = i * Math.PI / 2; b.rotation.y = 0.4; }

  // Quizpult: vorn Punktestand, hinten je drei Knöpfe. Kandidaten schauen nach +z, ihr linker Knopf liegt also bei +x
  const desk = groups.desk;
  mesh(rbox(1.84, 0.14, 0.92, 0.04), black, 0, 0.17, 0, desk);
  const pults = [BLUE, ORANGE].map((color, k) => {
    const x = L.DESKS[k].x - L.SET_SPOT.x;
    mesh(rbox(0.8, 0.8, 0.42, 0.06), mat(color, { tex: 'grain', roughness: 0.4 }), x, 0.6, -0.12, desk);
    mesh(rbox(0.84, 0.05, 0.56, 0.02), wood, x, 1.02, -0.14, desk);
    const score = picture(0.42, 0.42, 160, 160, desk, x, 0.66, 0.1, 0, (c, W, HH, n) => { c.fillStyle = '#10131c'; c.beginPath(); c.roundRect(0, 0, W, HH, 26); c.fill(); c.fillStyle = '#fff'; c.font = font(120, 900); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, W / 2, HH / 2 + 8); });
    const buttons = LETTERS.map((letter, i) => {
      const bx = x + (1 - i) * 0.24, b = mesh(rbox(0.19, 0.06, 0.19, 0.03), lit('#7b80a0', 0.5), bx, 1.07, -0.27, desk);
      const tag = picture(0.13, 0.13, 96, 96, desk, bx, 1.103, -0.27, 0, (c, W, HH) => { c.fillStyle = '#10131c'; c.font = font(84, 900); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(letter, W / 2, HH / 2 + 6); });
      tag.update(1);
      const plane = desk.children.at(-1);
      plane.rotation.set(-Math.PI / 2, 0, Math.PI); // lesbar für den, der dahinter steht
      return b;
    });
    return { score, buttons };
  });
  for (const g of Object.values(groups)) g.traverse((o) => { if (o.isMesh && !o.material.transparent) o.castShadow = o.receiveShadow = true; });

  let ready = false;
  function update(v, dt, time, on) {
    const running = v?.phase === 'running', sets = v?.sets, c = running ? v.change : null;
    for (const [id, g] of Object.entries(groups)) {
      const k = sets?.find((q) => q.id === id), at = k ?? (id === 'kitchen' ? L.SET_SPOT : L.DEPOT[id]);
      const px = g.position.x, pz = g.position.z, far = !ready || Math.hypot(px - at.x, pz - at.z) > 3;
      g.position.set(far ? at.x : damp(px, at.x, 12, dt), 0, far ? at.z : damp(pz, at.z, 12, dt));
      const way = far ? 0 : Math.hypot(g.position.x - px, g.position.z - pz);
      g.userData.wheels.forEach((w) => { w.rotation.x += way * 20; });
      const goal = c?.phase === 'on' && k && k.at !== (id === c.next ? 'stage' : 'depot');
      marks[id].material.color.set(YELLOW).multiplyScalar(goal && id !== c.next ? 1.3 + Math.sin(time * 6) * 0.7 : 0.35);
    }
    const open = running && v.curtain?.open ? 1 : 0;
    gather = ready ? damp(gather, open, 6, dt) : open;
    drapes.forEach((m) => m.scale.set(1 - gather * 0.86, 1, 1 + gather * 1.1));
    pulls.forEach((g) => { g.position.y = -Math.abs(open - gather) * 0.22; });
    ready = true;
    const wanted = c?.phase === 'on' && c.next && sets.some((k) => k.id === c.next && k.at !== 'stage');
    stageMark.visible = !!wanted;
    stageMark.material.color.set(YELLOW).multiplyScalar(1.3 + Math.sin(time * 6) * 0.7);
    map.update(on.join(), on);
    blades.rotation.x += dt * (on.includes('wind') ? 26 : 0);
    const st = v?.stage?.kind === 'contest' ? v.stage : null;
    pults.forEach(({ score, buttons }, k) => {
      const n = st ? st.points[k] : '–';
      score.update(n, n);
      buttons.forEach((b, i) => {
        const open = st?.phase === 'ask' && !st.out[k], hint = open && st.lit[k] === i, right = st?.phase === 'pause' && st.right === i;
        b.material.color.set(right ? '#3ecf5a' : hint ? '#ffd23f' : '#c9cde0').multiplyScalar(hint || right ? 1.15 : open ? 0.7 : 0.25);
      });
    });
  }
  return { groups, update, bulb };
}

// ---------- Wetter im Studio ----------
export function createWeather(scene, { sign, point }) {
  const metal = mat('#aab1c4', { metalness: 0.9, roughness: 0.25 }), dark = mat('#1b1d28', { roughness: 0.5 });
  // Schalter für die Sonne, Donnerblech in der Tonkabine
  const { SUN, THUNDER, HOST } = L;
  mesh(rbox(0.1, 0.4, 0.3, 0.03), dark, SUN.x + 0.1, 1.3, SUN.z, scene);
  const knob = mesh(rbox(0.1, 0.1, 0.1, 0.03), lit('#ffd23f', 0.5), SUN.x + 0.02, 1.3, SUN.z, scene);
  sign('SONNE', '#ffd23f', SUN.x + 0.1, 1.68, SUN.z, -Math.PI / 2, 0.62);
  const sheet = new THREE.Group();
  sheet.position.set(THUNDER.x, 2.05, THUNDER.z);
  scene.add(sheet);
  mesh(new THREE.BoxGeometry(0.012, 0.95, 0.6), metal, 0, -0.5, 0, sheet);
  for (const z of [-0.22, 0.22]) mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.2), dark, 0, 0.05, z, sheet);
  sign('DONNER', '#7fe4ff', THUNDER.x, 2.32, THUNDER.z, -Math.PI / 2, 0.8);

  const COUNT = 170, dummy = new THREE.Object3D(), r = (i, n) => { const q = Math.sin(i * n + 1) * 43758.5; return q - Math.floor(q); };
  const swarm = (geometry, material) => { const m = new THREE.InstancedMesh(geometry, material, COUNT); m.frustumCulled = false; m.visible = false; scene.add(m); return m; };
  const rain = swarm(new THREE.BoxGeometry(0.008, 0.24, 0.008), new THREE.MeshBasicMaterial({ color: '#9fd4ff', transparent: true, opacity: 0.6 }));
  const snow = swarm(new THREE.PlaneGeometry(0.05, 0.05), new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }));
  const papers = swarm(new THREE.PlaneGeometry(0.16, 0.11), new THREE.MeshBasicMaterial({ color: '#f4ecd8', side: THREE.DoubleSide }));
  papers.count = 26;
  const sun = point('#ffcf5a', 0, HOST.x + 1.2, 3.3, HOST.z + 1.8, 12);
  const disc = mesh(new THREE.CircleGeometry(0.42, 40), lit('#ffd23f', 2), HOST.x + 1.9, 3.35, HOST.z - 1.2, scene);
  let shine = 0;
  const place = (m, i, x, y, z, a, b) => { dummy.position.set(x, y, z); dummy.rotation.set(a, b, 0); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); };

  // Liefert, wie hell das Studio gerade ist (1 = normal)
  return (on, time, dt, power, calm, at) => { // at: wo der Moderator steht
    const has = (e) => on.includes(e), gust = has('wind') ? 0.5 : 0;
    rain.visible = has('rain'); snow.visible = has('snow'); papers.visible = has('wind') && !calm;
    if (rain.visible) { for (let i = 0; i < COUNT; i++) { const k = (r(i, 7.7) + time * 1.5) % 1; place(rain, i, at.x - 1.3 + r(i, 12.9) * 2.6 - k * gust, 4.3 * (1 - k), at.z - 0.6 + r(i, 78.2) * 1.3, 0, 0); } rain.instanceMatrix.needsUpdate = true; }
    if (snow.visible) { for (let i = 0; i < COUNT; i++) { const k = (r(i, 7.7) + time * (0.2 + r(i, 3.3) * 0.12)) % 1; place(snow, i, at.x - 1.4 + r(i, 12.9) * 2.8 + Math.sin(time * 2 + i) * 0.12 - k * gust * 2, 4.3 * (1 - k), at.z - 0.7 + r(i, 78.2) * 1.5, time * 3 + i, time * 2 + i); } snow.instanceMatrix.needsUpdate = true; }
    if (papers.visible) { for (let i = 0; i < papers.count; i++) { const k = (r(i, 7.7) + time * (0.4 + r(i, 3.3) * 0.3)) % 1; place(papers, i, at.x + 2.4 - k * 7.5, 0.9 + r(i, 12.9) * 1.6 + Math.sin(time * 4 + i) * 0.25, at.z - 0.5 + r(i, 78.2) * 1.4, time * 7 + i, time * 5 + i); } papers.instanceMatrix.needsUpdate = true; }
    disc.position.set(at.x + 1.1, 3.35, at.z - 1.2); sun.position.set(at.x + 0.6, 3.3, at.z + 1.8);
    shine = damp(shine, has('sun') ? 1 : 0, 6, dt);
    sun.intensity = shine * 55 * power;
    disc.visible = shine > 0.05;
    disc.scale.setScalar(shine + 0.001);
    knob.material.color.set('#ffd23f').multiplyScalar(has('sun') ? 2 : 0.4);
    const thunder = has('thunder');
    sheet.rotation.x = thunder && !calm ? Math.sin(time * 38) * 0.05 : 0;
    const flash = thunder && !calm ? (Math.sin(time * 7) * Math.sin(time * 2.9) > 0.45 ? 1.5 : 0.55) : thunder ? 0.6 : 1; // höchstens etwa zwei Blitze in der Sekunde
    return flash * (1 + shine * 0.25);
  };
}
