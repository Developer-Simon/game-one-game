// Renderer, scene and camera shared by the games: tone mapping, shadows, bloom and the quality switch
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { reflections } from './textures.js';

export function createStage(canvas) {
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
  let quality = 'high';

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

  return {
    renderer, scene, camera, resize,
    get quality() { return quality; },
    render(dt) { if (quality === 'high') composer.render(dt); else renderer.render(scene, camera); },
    setFov(deg) { if (camera.fov !== deg) { camera.fov = deg; camera.updateProjectionMatrix(); } },
    setQuality(q) {
      quality = q;
      renderer.shadowMap.enabled = q === 'high';
      scene.traverse((o) => { for (const m of [o.material].flat()) if (m) m.needsUpdate = true; });
      resize();
    },
  };
}
