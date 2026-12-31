// Pushes a circle out of axis-aligned boxes [x1, z1, x2, z2]. Two passes, so a corner can settle.
// Boxes listed in ignore (identity check) are skipped, e.g. a door the player is walking through.
export function collide(p, radius = 0.3, boxes, ignore = []) {
  for (let pass = 0; pass < 2; pass++) {
    for (const wall of boxes) {
      if (ignore.includes(wall)) continue;
      const [x1, z1, x2, z2] = wall;
      const nx = Math.max(x1, Math.min(p.x, x2)), nz = Math.max(z1, Math.min(p.z, z2));
      const dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz);
      if (d >= radius) continue;
      if (d > 1e-6) { p.x = nx + dx / d * radius; p.z = nz + dz / d * radius; continue; }
      // Centre inside the box: leave through the nearest side
      const out = [[p.x - x1, -1, 0], [x2 - p.x, 1, 0], [p.z - z1, 0, -1], [z2 - p.z, 0, 1]].sort((a, b) => a[0] - b[0])[0];
      p.x += out[1] * (out[0] + radius);
      p.z += out[2] * (out[0] + radius);
    }
  }
  return p;
}

export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
