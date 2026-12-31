// The club in 3D: room, bar, dance floor, lights, the other people and your own hands
import * as THREE from 'three';
import { createStage } from '../../core/stage.js';
import { createAvatars } from '../../core/avatars.js';
import { createHands } from '../../core/hands.js';
import { mat, mesh, rbox } from '../../core/figure.js';
import { groupSpot, frameGroup } from '../../core/lobby.js';
import { BAR, FLOOR, ROOM } from './layout.js';

const COLORS = ['#ff3d8b', '#2fd4ff', '#b388ff'];

export function createWorld(canvas) {
  const stage = createStage(canvas);
  const { scene, camera, resize } = stage;
  let time = 0, playerFov = 62;
  const add = (geometry, material, x, y, z) => mesh(geometry, material, x, y, z, scene);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  const width = ROOM.x2 - ROOM.x1, depth = ROOM.z2 - ROOM.z1;
  add(rbox(width, 0.1, depth, 0.01), mat('#1a1726', { roughness: 0.6 }), 0, -0.05, 0).receiveShadow = true;
  const wall = mat('#2a2140', { roughness: 0.9 });
  add(rbox(width, 3.4, 0.2, 0.02), wall, 0, 1.7, ROOM.z1 - 0.1);
  add(rbox(width, 3.4, 0.2, 0.02), wall, 0, 1.7, ROOM.z2 + 0.1);
  add(rbox(0.2, 3.4, depth, 0.02), wall, ROOM.x1 - 0.1, 1.7, 0);
  add(rbox(0.2, 3.4, depth, 0.02), wall, ROOM.x2 + 0.1, 1.7, 0);

  // Bar counter with a few bottles behind it
  const [x1, z1, x2, z2] = BAR;
  add(rbox(x2 - x1, 1.05, 0.5, 0.04), mat('#5a3726', { roughness: 0.5 }), (x1 + x2) / 2, 0.525, z2 - 0.25);
  add(rbox(x2 - x1 + 0.1, 0.06, 0.62, 0.02), mat('#c9a26b', { roughness: 0.3 }), (x1 + x2) / 2, 1.08, z2 - 0.25);
  add(rbox(x2 - x1, 0.05, 0.3, 0.01), mat('#3b2a20'), (x1 + x2) / 2, 1.6, z1 + 0.2);
  for (let i = 0; i < 16; i++) add(rbox(0.1, 0.32, 0.1, 0.04), mat(COLORS[i % 3], { roughness: 0.2 }), x1 + 0.3 + i * 0.36, 1.79, z1 + 0.2);

  // Dance floor: tiles that change colour on the beat
  const tiles = [];
  const half = (FLOOR.tiles - 1) / 2;
  for (let i = 0; i < FLOOR.tiles; i++) for (let j = 0; j < FLOOR.tiles; j++) {
    const material = new THREE.MeshStandardMaterial({ color: '#15131f', emissive: COLORS[(i + j) % 3], emissiveIntensity: 0.3 });
    add(rbox(FLOOR.size - 0.04, 0.04, FLOOR.size - 0.04, 0.01), material, FLOOR.x + (i - half) * FLOOR.size, 0.02, FLOOR.z + (j - half) * FLOOR.size);
    tiles.push(material);
  }

  scene.add(new THREE.HemisphereLight('#8a7bd0', '#120c1c', 0.6));
  const lamps = COLORS.map((color, i) => {
    const light = new THREE.PointLight(color, 18, 12);
    light.position.set(FLOOR.x + (i - 1) * 3, 2.9, FLOOR.z);
    scene.add(light);
    return light;
  });

  const avatars = createAvatars(scene, { clock: () => time });
  const hands = createHands(camera);

  return {
    camera, resize,
    gesture: (id, kind, more) => avatars.gesture(id, kind, more),
    setFov(deg) { playerFov = deg; },
    setQuality: (q) => stage.setQuality(q),
    // view may be null (menu). me is the local body, target the mate in front or null. inside: false while in the lobby
    render(view, dt, me, myId, target, inside) {
      time += dt;
      if (!reduced.matches) {
        const beat = Math.floor(time * 2);
        tiles.forEach((m, i) => { m.emissiveIntensity = (i * 7 + beat * 3) % 5 === 0 ? 1.1 : 0.25; });
        lamps.forEach((l, i) => { l.position.x = FLOOR.x + (i - 1) * 3 + Math.sin(time * 0.7 + i * 2) * 1.5; });
      }
      // Outside the room the players pose for a group picture, facing the camera
      const players = !view ? [] : inside ? view.players : view.players.map((p) => ({ ...p, yaw: 0, y: 0, low: false }));
      avatars.update(players, { dt, time, skip: (p) => inside && p.id === myId, place: inside ? undefined : (p) => groupSpot(players, p, { x: 0, z: 0 }) });
      const mine = inside ? view?.players.find((p) => p.id === myId) : null;
      if (mine) {
        const bob = reduced.matches ? 0 : Math.sin(me.stride * 5) * 0.022 * Math.min(1, me.speed);
        camera.zoom = 1; camera.clearViewOffset();
        camera.position.set(me.x, (me.eye ?? 1.62) + (me.y ?? 0) + bob, me.z);
        camera.rotation.set(me.pitch, me.yaw, 0);
      } else {
        camera.position.set(0, 1.6, -5);
        camera.lookAt(0, 1.15, 0.5);
        const card = document.querySelector('#sheets .sheet:not([hidden])');
        frameGroup(camera, Math.max(1, players.length), innerWidth >= 640 && card ? card.getBoundingClientRect().right : 0, innerWidth, innerHeight, 5.5);
      }
      camera.updateProjectionMatrix();
      const mineGesture = mine && avatars.current(myId);
      hands.update(mine ? { ...mine.look, item: null, offer: false, goat: false, target, hold: false, gesture: mineGesture ? mineGesture.kind : null, cues: mineGesture?.def.cues, k: mineGesture?.k ?? 0, speed: me.speed, stride: me.stride } : null, dt);
      stage.setFov(mine ? playerFov : 50);
      stage.render(dt);
    },
  };
}
