// The figure of the editor: one person on a small pedestal, turned by drag or keys, framed left of the panel.
// Needs WebGL: createPreview throws without it. Each change builds a new figure and swaps it in at once.
import * as THREE from 'three';
import { createStage } from '../core/stage.js';
import { dress } from '../core/look.js';
import { PLAYER_COLORS } from '../core/players.js';
import { EMOTES } from '../core/gestures/emotes.js';
import { idle, life, person, pose, release, settle, walk } from '../core/figure.js';

const LIVELY = ['dance', 'help']; // the mouth stands open during these
const FOCUS = {
  head: { y: 1.6, height: 1.0, width: 0.9 }, // head and hair, centred
  clothes: { y: 0.95, height: 2.3, width: 1.2 }, // the whole figure, with a margin above and below
};
const TURN_PER_PIXEL = 0.01;
const KEY_TURN = 0.4; // radians per key press
const FRICTION = 3; // how fast a flick slows down, per second
const MAX_SPIN = 10; // radians per second
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// createPreview(canvas, { panel }) -> { show(look), focus(tab), gesture(index), turn(radians), stats() }
// panel: the element the figure must not be hidden behind. Without it the figure fills the window.
export function createPreview(canvas, { panel = null } = {}) {
  let stage;
  try {
    stage = createStage(canvas);
  } catch (cause) {
    throw new Error('WebGL is not available', { cause });
  }
  const { scene, camera, renderer } = stage;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const tint = PLAYER_COLORS[0]; // headset and crew color, the same for every look in the editor

  // The stage has no lights of its own
  scene.add(new THREE.HemisphereLight('#cfd6ff', '#1a1420', 0.8));
  const key = new THREE.DirectionalLight('#fff3e2', 2.2);
  key.position.set(1.8, 3.2, 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, top: 2.2, bottom: -0.2, near: 0.5, far: 10 });
  key.shadow.camera.updateProjectionMatrix();
  scene.add(key);
  const rim = new THREE.DirectionalLight('#9fc4ff', 1.1);
  rim.position.set(-2.4, 2, -2.2);
  scene.add(rim);

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.05, 56), new THREE.MeshStandardMaterial({ color: '#161824', roughness: 0.55, metalness: 0.1 }));
  pedestal.position.y = -0.025;
  pedestal.receiveShadow = true;
  scene.add(pedestal);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.63, 0.006, 8, 64), new THREE.MeshBasicMaterial({ color: tint }));
  ring.rotation.x = Math.PI / 2;
  scene.add(ring);

  let figure = null, yaw = 0.3, spin = 0, pending = 0, drag = null, samples = [];
  let gesture = null, tab = 'head', time = 0, last = performance.now();
  let goal = null, cam = null;

  // The figure keeps its turn, its seed and the running pose, so a change looks like the same person
  function show(look) {
    const next = person({ ...dress(look, tint), headset: tint });
    next.rotation.y = yaw;
    if (figure) {
      next.userData.seed = figure.userData.seed;
      next.userData.key = figure.userData.key;
      next.userData.since = figure.userData.since;
      next.userData.last = figure.userData.last;
      scene.remove(figure);
      release(figure);
    }
    scene.add(next);
    figure = next;
  }

  // Sets the camera distance so the focused part fits the free area, and the view offset that moves it there
  function layout() {
    const W = innerWidth, H = innerHeight;
    let x = 0, y = 0, w = W, h = H;
    const box = panel?.getBoundingClientRect();
    if (box && box.width > 0 && box.height > 0) {
      if (box.top > box.left) h = Math.max(120, box.top); // panel below the figure
      else w = Math.max(120, box.left); // panel beside the figure
    }
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    camera.setViewOffset(W, H, W / 2 - (x + w / 2), H / 2 - (y + h / 2), W, H);
    goal = {};
    for (const [name, f] of Object.entries(FOCUS)) {
      const byHeight = (f.height * H / h) / (2 * tan);
      const byWidth = (f.width * W / w) / (2 * tan * (W / H));
      goal[name] = { y: f.y, d: Math.max(byHeight, byWidth, 1.2) };
    }
    cam ??= { ...goal[tab] };
  }

  function stepTurn(dt) {
    if (drag) return;
    if (reduced.matches) {
      yaw += pending;
      pending = 0;
      spin = 0;
      return;
    }
    const step = pending * (1 - Math.exp(-10 * dt));
    yaw += step;
    pending -= step;
    yaw += spin * dt;
    spin *= Math.exp(-FRICTION * dt);
    if (Math.abs(spin) < 0.01) spin = 0;
  }

  function stepCamera(dt) {
    const g = goal?.[tab];
    if (!g) return;
    const k = reduced.matches ? 1 : 1 - Math.exp(-8 * dt);
    cam.y += (g.y - cam.y) * k;
    cam.d += (g.d - cam.d) * k;
    camera.position.set(0, cam.y, cam.d);
    camera.lookAt(0, cam.y, 0);
  }

  function animate(dt) {
    figure.rotation.y = yaw;
    walk(figure, 0, dt); // standing still: arms and legs back to rest before the pose
    if (gesture && time - gesture.at >= gesture.time) gesture = null;
    const kind = gesture?.id ?? null, k = gesture ? time - gesture.at : 0;
    pose(figure, kind, k);
    if (!kind && !reduced.matches) idle(figure, time, 1);
    figure.userData.mouth.scale.y = kind && LIVELY.includes(kind) ? 0.7 : 0.2;
    settle(figure, dt, kind ?? '');
    life(figure, time, dt);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000, 0, 0.1);
    last = now;
    time += dt;
    stepTurn(dt);
    stepCamera(dt);
    if (figure) animate(dt);
    stage.render(dt);
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX };
    samples = [{ x: e.clientX, t: e.timeStamp }];
    spin = 0;
    pending = 0;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    yaw += (e.clientX - drag.x) * TURN_PER_PIXEL;
    drag.x = e.clientX;
    samples.push({ x: e.clientX, t: e.timeStamp });
    samples = samples.filter((s) => e.timeStamp - s.t < 120);
  });
  // A flick carries the figure on with the finger's speed, unless the user asked for no motion
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const recent = samples.filter((s) => e.timeStamp - s.t < 100);
    if (!reduced.matches && recent.length > 1) {
      const a = recent[0], b = recent.at(-1), seconds = (b.t - a.t) / 1000;
      if (seconds > 0) spin = clamp(((b.x - a.x) * TURN_PER_PIXEL) / seconds, -MAX_SPIN, MAX_SPIN);
    }
    drag = null;
    samples = [];
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    api.turn(e.key === 'ArrowLeft' ? -KEY_TURN : KEY_TURN);
  });

  addEventListener('resize', layout);
  stage.resize();
  layout();
  requestAnimationFrame(frame);

  const api = {
    show,
    focus(name) {
      tab = name === 'clothes' ? 'clothes' : 'head';
    },
    gesture(index) {
      const emote = EMOTES[index];
      if (emote) gesture = { id: emote.id, time: emote.time, at: time };
    },
    turn(radians) {
      pending += radians;
    },
    stats() {
      return { geometries: renderer.info.memory.geometries };
    },
  };
  return api;
}
