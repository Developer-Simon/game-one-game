// Dinge, die man tragen kann, und die Ziege
import * as THREE from 'three';
import { metres } from '../../core/textures.js';
import { geo, mat, mesh, rbox, ball, capsule, ring, bake } from '../../core/figure.js';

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
