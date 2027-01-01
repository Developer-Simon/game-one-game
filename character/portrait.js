// The small picture of the own figure on the start page. Draws on demand: one frame at rest, and a short
// wave when the card is pointed at. Without WebGL the card stays as it is, with an empty picture.
import * as THREE from 'three';
import { loadCharacter } from '../core/character.js';
import { dress, lookFor } from '../core/look.js';
import { PLAYER_COLORS } from '../core/players.js';
import { EMOTES } from '../core/gestures/emotes.js';
import { person, pose, release, settle, walk } from '../core/figure.js';
import { reflections } from '../core/textures.js';

const WAVE = EMOTES.find((e) => e.id === 'wave').time;
const SETTLE = 0.5; // seconds after the wave for the arm to come back to rest
const tint = PLAYER_COLORS[0];

export function createPortrait(canvas, card) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene();
  scene.environment = reflections(renderer);
  scene.add(new THREE.HemisphereLight('#cfd6ff', '#1a1420', 0.8));
  const key = new THREE.DirectionalLight('#fff3e2', 2.2);
  key.position.set(1.8, 3.2, 2.6);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 10);
  camera.position.set(0, 1.5, 2.25);
  camera.lookAt(0, 1.45, 0);

  let figure = null, waving = 0;
  const draw = () => renderer.render(scene, camera);

  // Reads the character again, so the picture is current after a visit to the editor
  function show() {
    let name = '';
    try { name = localStorage.getItem('name') ?? ''; } catch { /* no storage: the rolled default */ }
    const next = person({ ...dress(loadCharacter() ?? lookFor(name, tint), tint), headset: tint, shadow: false });
    next.rotation.y = 0.3;
    if (figure) { scene.remove(figure); release(figure); }
    scene.add(figure = next);
    draw();
  }

  function wave() {
    if (waving || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const start = performance.now();
    let last = start;
    const frame = (now) => {
      const k = (now - start) / 1000, dt = Math.min(0.1, (now - last) / 1000), kind = k < WAVE ? 'wave' : null;
      last = now;
      walk(figure, 0, dt);
      pose(figure, kind, k);
      settle(figure, dt, kind ?? '');
      draw();
      waving = k < WAVE + SETTLE ? requestAnimationFrame(frame) : 0;
    };
    waving = requestAnimationFrame(frame);
  }

  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    if (figure) draw();
  }

  resize();
  show();
  canvas.classList.add('ready');
  addEventListener('resize', resize);
  addEventListener('pageshow', (e) => { if (e.persisted) show(); }); // back button
  addEventListener('storage', show); // changed in another tab
  card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') wave(); });
  card.addEventListener('focusin', wave);
}
