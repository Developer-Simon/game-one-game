// The dressing room around the figure: wall, plank floor, a mirror with bulbs, a curtain and a clothes rail.
// Built once, nothing here moves.
import * as THREE from 'three';
import { mat, mesh, rbox, ring } from '../core/figure.js';

const WALL = -1.5; // z of the back wall
const SHIRTS = ['#2b3f73', '#d9a02f', '#1f6f78', '#b8323c', '#7a4b8f'];

const cylinder = (r, h, n = 20) => new THREE.CylinderGeometry(r, r, h, n);

export function createRoom(tint) {
  const room = new THREE.Group();
  const put = (geometry, material, x, y, z) => mesh(geometry, material, x, y, z, room);

  const wall = put(new THREE.PlaneGeometry(14, 8), mat('#5b4470', { tex: 'plaster', roughness: 0.95 }), 0, 3, WALL);
  const floor = put(new THREE.PlaneGeometry(14, 10), mat('#8a5a36', { tex: 'wood', roughness: 0.7 }), 0, -0.012, 3.4);
  floor.rotation.x = -Math.PI / 2;
  put(rbox(14, 0.12, 0.05, 0.015), mat('#2c1f3a'), 0, 0.06, WALL + 0.025); // skirting board

  // Rug under the figure, edged in the player color
  put(cylinder(0.66, 0.012, 56), mat('#33284a', { tex: 'carpet', roughness: 1 }), 0, -0.006, 0);
  put(ring(0.66, 0.009), new THREE.MeshBasicMaterial({ color: tint }), 0, 0.002, 0).rotation.x = Math.PI / 2;

  // Mirror behind the figure, framed with bulbs. The glass stays dark so the figure stands out
  const wood = mat('#c08a52', { tex: 'grain', roughness: 0.5 });
  put(rbox(1.16, 2.02, 0.07, 0.04), wood, 0, 1.17, WALL + 0.05);
  put(rbox(0.94, 1.8, 0.02, 0.01), mat('#241c3a', { roughness: 0.12, metalness: 0.85 }), 0, 1.17, WALL + 0.09);
  const bulb = new THREE.SphereGeometry(0.032, 16, 12), light = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a0').multiplyScalar(1.7) });
  for (let i = 0; i < 7; i++) for (const x of [-0.525, 0.525]) put(bulb, light, x, 0.4 + i * 0.27, WALL + 0.1);
  for (const x of [-0.27, 0, 0.27]) put(bulb, light, x, 2.11, WALL + 0.1);

  // Curtain of a changing booth on the left
  const velvet = mat('#9c2740', { tex: 'velvet', roughness: 0.85 }), brass = mat('#d8b25e', { roughness: 0.3, metalness: 0.8 });
  const fold = new THREE.CapsuleGeometry(0.085, 2.05, 5, 14);
  for (let i = 0; i < 8; i++) put(fold, velvet, -1.95 + i * 0.125, 1.13, WALL + 0.2 + (i % 2) * 0.07);
  put(cylinder(0.022, 1.2), brass, -1.5, 2.3, WALL + 0.23).rotation.z = Math.PI / 2;

  // Clothes rail on the right
  const steel = mat('#b4b6c0', { tex: 'metal', roughness: 0.35, metalness: 0.8 });
  for (const x of [0.92, 2.02]) {
    put(cylinder(0.018, 1.6), steel, x, 0.8, WALL + 0.35);
    put(rbox(0.06, 0.04, 0.42, 0.015), steel, x, 0.03, WALL + 0.35);
  }
  put(cylinder(0.018, 1.14), steel, 1.47, 1.6, WALL + 0.35).rotation.z = Math.PI / 2;
  SHIRTS.forEach((color, i) => {
    const hanger = new THREE.Group(), cloth = mat(color, { tex: i % 2 ? 'knit' : 'weave', roughness: 0.9 });
    hanger.position.set(1.07 + i * 0.2, 1.6, WALL + 0.35);
    hanger.rotation.y = 0.95 - i * 0.06; // turned a little towards the viewer
    mesh(ring(0.035, 0.006, Math.PI * 1.4), steel, 0, 0.005, 0, hanger);
    mesh(rbox(0.36, 0.035, 0.02, 0.01), wood, 0, -0.07, 0, hanger);
    mesh(rbox(0.34, 0.52, 0.07, 0.035), cloth, 0, -0.34, 0, hanger);
    for (const side of [-1, 1]) mesh(rbox(0.085, 0.4, 0.06, 0.03), cloth, side * 0.2, -0.27, 0, hanger).rotation.z = side * 0.22;
    room.add(hanger);
  });

  // A stool beside the rail
  put(cylinder(0.17, 0.07), velvet, 1.02, 0.43, -0.5);
  for (const [x, z] of [[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]]) put(cylinder(0.018, 0.42, 10), wood, 1.02 + x, 0.2, -0.5 + z);

  room.traverse((o) => { if (o.isMesh) o.receiveShadow = o !== wall && o.material !== light; });
  return room;
}
