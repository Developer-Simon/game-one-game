// Oberflächen, beim Laden im Browser gemalt. Farbe kommt vom Material, die Textur ist fast weiß und liefert nur Struktur.
// Jede Textur kachelt nahtlos. size: Kantenlänge einer Kachel in Metern
import * as THREE from 'three';

const N = 256, TAU = Math.PI * 2;
const random = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

// Kachelbares Rauschen aus einem Zufallsgitter
function noise(cells, seed, cellsY = cells) {
  const r = random(seed), grid = Float32Array.from({ length: cells * cellsY }, r), smooth = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const u = x / N * cells, v = y / N * cellsY, i = Math.floor(u), j = Math.floor(v), a = smooth(u - i), b = smooth(v - j);
    const at = (p, q) => grid[((q % cellsY) + cellsY) % cellsY * cells + ((p % cells) + cells) % cells];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}
const wave = (v, n) => Math.sin(v / N * TAU * n);

// Jede Funktion liefert [Höhe 0..1, Helligkeit 0..1]
const KINDS = {
  weave: { size: 0.16, bump: 1.6, make() { const n = noise(64, 3); return (x, y) => { const over = (Math.floor(x / 8) + Math.floor(y / 8)) % 2, h = Math.abs(over ? wave(x, 16) : wave(y, 16)); return [h * 0.8 + n(x, y) * 0.2, 0.82 + h * 0.14 + n(x, y) * 0.06]; }; } },
  knit: { size: 0.16, bump: 2.4, make() { return (x, y) => { const u = (x % 32) / 32 - 0.5, v = ((y + Math.abs(u) * 34) % 16) / 16, h = Math.sin(v * Math.PI) * (1 - Math.abs(Math.abs(u) - 0.25) * 2.4); return [h, 0.72 + h * 0.3]; }; } },
  denim: { size: 0.14, bump: 1.1, make() { const n = noise(32, 5), f = noise(128, 6); return (x, y) => { const h = 0.5 + 0.5 * Math.sin((x + y) / N * TAU * 32); return [h, 0.76 + h * 0.14 + n(x, y) * 0.08 + f(x, y) * 0.06]; }; } },
  leather: { size: 0.22, bump: 1.4, make() { const a = noise(28, 7), b = noise(60, 8); return (x, y) => { const h = 1 - Math.abs(a(x, y) - 0.5) * 1.2 - Math.abs(b(x, y) - 0.5) * 0.6; return [h, 0.8 + h * 0.18]; }; } },
  velvet: { size: 0.5, bump: 0.5, make() { const a = noise(6, 9), b = noise(128, 10); return (x, y) => [b(x, y), 0.76 + a(x, y) * 0.16 + b(x, y) * 0.1]; } },
  carpet: { size: 0.7, bump: 2.6, make() { const a = noise(128, 11), b = noise(7, 12), c = noise(64, 13); return (x, y) => { const h = a(x, y) * 0.6 + c(x, y) * 0.4; return [h, 0.6 + h * 0.34 + b(x, y) * 0.1]; }; } },
  plaster: { size: 1.6, bump: 0.35, make() { const a = noise(48, 14), b = noise(110, 15), c = noise(5, 16); return (x, y) => { const h = a(x, y) * 0.6 + b(x, y) * 0.4; return [h, 0.84 + h * 0.06 + c(x, y) * 0.1]; }; } },
  // Maserung läuft entlang x, vier Dielen je Kachel
  wood: { size: 1.1, bump: 0.8, make() { const g = noise(4, 17, 90), f = noise(12, 18, 128), t = random(19), tone = [t(), t(), t(), t()]; return (x, y) => { const plank = Math.floor(y / 64), gap = y % 64 < 1.6 || Math.abs((x + plank * 97) % N) < 1.4, h = g(x + plank * 60, y) * 0.65 + f(x, y) * 0.35; return gap ? [0, 0.42] : [0.55 + h * 0.45, 0.68 + h * 0.26 + tone[plank] * 0.1]; }; } },
  grain: { size: 0.7, bump: 0.5, make() { const g = noise(3, 20, 70), f = noise(10, 21, 128); return (x, y) => { const h = g(x, y) * 0.65 + f(x, y) * 0.35; return [h, 0.72 + h * 0.3]; }; } },
  metal: { size: 0.4, bump: 0.35, make() { const g = noise(3, 22, 128); return (x, y) => [g(x, y), 0.86 + g(x, y) * 0.14]; } },
  vinyl: { size: 2, bump: 0.35, make() { const a = noise(9, 23), b = noise(80, 24), s = noise(3, 25, 100); return (x, y) => { const seam = x % 128 < 1 || y % 128 < 1, dark = (Math.floor(x / 128) + Math.floor(y / 128)) % 2; return seam ? [0, 0.4] : [0.8 + b(x, y) * 0.2, (dark ? 0.68 : 0.88) + a(x, y) * 0.07 + (s(x, y) > 0.86 ? 0.05 : 0)]; }; } },
  tiles: { size: 0.5, bump: 1.6, make() { const a = noise(6, 26); return (x, y) => { const row = Math.floor(y / 64), u = (x + (row % 2) * 64) % 128, v = y % 64, e = Math.min(u, 128 - u, v, 64 - v); return e < 3 ? [0, 0.55] : [Math.min(1, e / 8), 0.9 + a(x, y) * 0.1]; }; } },
  foam: { size: 0.6, bump: 5, make() { const f = noise(128, 27); return (x, y) => { const h = 1 - Math.max(Math.abs((x % 64) - 32), Math.abs((y % 64) - 32)) / 32; return [h, 0.35 + h * 0.6 + f(x, y) * 0.05]; }; } },
  hair: { size: 0.3, bump: 2.2, make() { const a = noise(110, 28, 4), b = noise(36, 29, 3); return (x, y) => { const h = a(x, y) * 0.55 + b(x, y) * 0.45; return [h, 0.6 + h * 0.5]; }; } },
  fur: { size: 0.34, bump: 3, make() { const a = noise(90, 30, 14), b = noise(20, 31, 6); return (x, y) => { const s = x + wave(y, 2) * 7, h = a(s, y) * 0.65 + b(s, y) * 0.35; return [h, 0.68 + h * 0.34]; }; } },
  skin: { size: 0.3, bump: 0.08, make() { const a = noise(90, 32), b = noise(5, 33); return (x, y) => [a(x, y), 0.92 + b(x, y) * 0.08]; } },
  card: { size: 0.4, bump: 0.5, make() { const a = noise(4, 34, 60), b = noise(100, 35); return (x, y) => [a(x, y), 0.82 + a(x, y) * 0.1 + b(x, y) * 0.08]; } },
};

const done = new Map();
export function surface(kind) {
  if (done.has(kind)) return done.get(kind);
  const { size, bump, make } = KINDS[kind], sample = make(), height = new Float32Array(N * N);
  const canvas = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
  const colors = canvas(), normals = canvas(), cx = colors.getContext('2d'), nx = normals.getContext('2d');
  const ci = cx.createImageData(N, N), ni = nx.createImageData(N, N);
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const [h, light] = sample(x, y);
    height[i] = h;
    ci.data[i * 4] = ci.data[i * 4 + 1] = ci.data[i * 4 + 2] = Math.min(255, light * 255);
    ci.data[i * 4 + 3] = 255;
  }
  const at = (x, y) => height[((y + N) % N) * N + (x + N) % N];
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i += 4) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * bump, dy = (at(x, y + 1) - at(x, y - 1)) * bump, l = Math.hypot(dx, dy, 1);
    ni.data[i] = (dx / l * 0.5 + 0.5) * 255; ni.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; ni.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; ni.data[i + 3] = 255;
  }
  cx.putImageData(ci, 0, 0);
  nx.putImageData(ni, 0, 0);
  const texture = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.setScalar(1 / size); // UVs sind in Metern, siehe metres()
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const result = { map: texture(colors, true), normalMap: texture(normals) };
  done.set(kind, result);
  return result;
}

// Schreibt die UVs einer Geometrie in Metern: Kästen werden von allen Seiten projiziert, Rundes wird abgewickelt.
export function metres(geometry) {
  if (geometry.userData.metres) return geometry;
  geometry.userData.metres = true;
  const { position: p, normal: n, uv } = geometry.attributes, type = geometry.type;
  if (!uv) return geometry;
  if (/Box|Plane|Extrude/.test(type)) {
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i));
      if (y > x && y > z) uv.setXY(i, p.getX(i), p.getZ(i));
      else if (x > z) uv.setXY(i, p.getZ(i), p.getY(i));
      else uv.setXY(i, p.getX(i), p.getY(i));
    }
  } else {
    geometry.computeBoundingBox();
    const s = geometry.boundingBox.getSize(new THREE.Vector3()), round = Math.max(0.1, Math.round(Math.max(s.x, s.z) * Math.PI * 10) / 10);
    for (let i = 0; i < p.count; i++) uv.setXY(i, uv.getX(i) * round, uv.getY(i) * Math.max(s.y, 0.05));
  }
  return geometry;
}

// Spiegelungen: ein kleines Studio aus Leuchtflächen
export function reflections(renderer) {
  const room = new THREE.Scene(), box = new THREE.BoxGeometry();
  const put = (color, power, x, y, z, w, h, d, side = THREE.FrontSide) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side })); m.position.set(x, y, z); m.scale.set(w, h, d); room.add(m); };
  put('#3a4060', 0.5, 0, 0, 0, 20, 10, 20, THREE.BackSide);
  put('#fff0dc', 9, 0, 4.6, 1, 5, 0.1, 2);
  put('#fff0dc', 6, -5, 4.6, -4, 2, 0.1, 2);
  put('#ff6aa8', 4, -9, 1.5, 0, 0.1, 3, 6);
  put('#5adcff', 4, 9, 1.5, 0, 0.1, 3, 6);
  put('#6a4a34', 0.6, 0, -4.8, 0, 18, 0.1, 18);
  const pmrem = new THREE.PMREMGenerator(renderer), env = pmrem.fromScene(room, 0.03).texture;
  pmrem.dispose();
  return env;
}

// Ein Canvas als Textur, das draw nur neu malt, wenn sich der key ändert
export function board(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d'), tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  let last;
  return { tex, update(key, ...args) { if (key === last) return; last = key; ctx.clearRect(0, 0, w, h); draw(ctx, w, h, ...args); tex.needsUpdate = true; } };
}
export const font = (size, weight = 700) => `${weight} ${size}px system-ui, sans-serif`;
