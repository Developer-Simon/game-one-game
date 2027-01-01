// Raumplan in Metern. x geht nach rechts, z nach vorn (Richtung Publikum). Wird von Regeln und 3D-Welt benutzt.
//   Regieraum: x -9..-3, z -7..0   Tonkabine: x -9..-3, z 0..7   Studio: x -3..11, z -7..7
export const HOST = { x: 5, z: -5.2 };
// Drei Einstellungen: Totale von links oben, Halbnah von vorn unten, Nahaufnahme von rechts
export const CAMS = [
  { x: 1.2, z: -1.4, h: 1.75, fov: 36, look: [4.4, 1.15] },
  { x: 5, z: 0.4, h: 1.02, fov: 24, look: [5, 1.35] },
  { x: 8.6, z: -1.2, h: 1.45, fov: 15, look: [5, 1.55] },
];
export const PROMPTER = { x: 6.1, z: -1.6 };
export const GOAT_SPOT = { x: 6.95, z: -1.6 };
export const EXIT = { x: 10.5, z: 0.75 };
export const BOSS_SPOT = { x: 9.7, z: 0.75 };
export const STOVE = { x: 8.3, z: -4.5 };
export const GUEST = { x: 2.3, z: -4.9 };
export const EXTINGUISHER = { x: -2.8, z: 4.6 };
export const LEVER = { x: -0.4, z: 3 };
export const PARCEL_SPOTS = [{ x: 10.2, z: -5.9 }, { x: -1.9, z: -5.9 }, { x: 10.3, z: 4.8 }];
export const CUT_BUTTONS = [-7.2, -6, -4.8].map((x) => ({ x, z: -5.55 }));
export const QUIETER = { x: -6.5, z: 5.55 };
export const LOUDER = { x: -7.4, z: 5.55 };
export const BEEP = { x: -5, z: 5.55 };
export const MANUAL = { x: -8.9, z: 2.6 };
export const FUSES = [{ x: -8.9, z: -1.3 }, { x: -8.9, z: 1.2 }]; // einer im Regieraum, einer in der Tonkabine
export const SHELF = { x: -2.65, z: 0 };
export const SHELF_SPOTS = [[-0.36, 1.52], [0.36, 1.52], [-0.36, 0.98], [0.36, 0.98]].map(([z, y]) => ({ x: -2.6, y, z }));
export const COFFEE = { x: -6, z: -0.45 };
export const LAUGH = { x: -5.75, z: 5.55 };
export const FAN_PATH = [[9.8, 2.6], [9.7, -3], [6.8, -3], [3.4, -3], [0, -3], [0, 1.6], [3.4, 2.4], [7, 2.4]].map(([x, z]) => ({ x, z }));
export const SPAWNS = [[3.4, 2.3], [6.6, 2.3], [1.8, 2.3], [8.2, 2.3], [4.2, 3.2], [5.8, 3.2], [2.6, 3.2], [7.4, 3.2]];

export const roomOf = (x, z) => (x < -3 ? (z < 0 ? 'control' : 'booth') : 'studio');
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Rechtecke [x1, z1, x2, z2]
export const WALLS = [
  [-9.2, -7.2, 11.2, -7], [-9.2, 7, 11.2, 7.2], [-9.2, -7, -9, 7],
  [11, -7, 11.2, 0], [11, 1.5, 11.2, 7],
  [-3.1, -7, -2.9, -2.4], [-3.1, -0.9, -2.9, 0.9], [-3.1, 2.4, -2.9, 7],
  [-9, -0.1, -3.1, 0.1],
];
const box = ({ x, z }, r) => [x - r, z - r, x + r, z + r];
export const SOLIDS = [
  ...WALLS, [11, 0, 11.2, 1.5],
  [3.6, -4.7, 6.4, -3.7], [7.4, -5, 9.2, -4], box(HOST, 0.35), box(GUEST, 0.45),
  ...CAMS.map((c) => box(c, 0.32)), box(PROMPTER, 0.25), box(LEVER, 0.2),
  ...PARCEL_SPOTS.map((p) => box(p, 0.4)), box(COFFEE, 0.35), [-2.9, -0.75, -2.45, 0.75],
  [0.4, 4.1, 9.6, 7], [-8.3, -6.2, -3.7, -5.3], [-8.3, 5.3, -3.7, 6.2],
];

// Schiebt einen Kreis aus allen Hindernissen heraus
export function collide(p, radius = 0.3) {
  for (let pass = 0; pass < 2; pass++) {
    for (const [x1, z1, x2, z2] of SOLIDS) {
      const nx = Math.max(x1, Math.min(p.x, x2)), nz = Math.max(z1, Math.min(p.z, z2));
      const dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz);
      if (d >= radius) continue;
      if (d > 1e-6) { p.x = nx + dx / d * radius; p.z = nz + dz / d * radius; continue; }
      const out = [[p.x - x1, -1, 0], [x2 - p.x, 1, 0], [p.z - z1, 0, -1], [z2 - p.z, 0, 1]].sort((a, b) => a[0] - b[0])[0];
      p.x += out[1] * (out[0] + radius);
      p.z += out[2] * (out[0] + radius);
    }
  }
  return p;
}
