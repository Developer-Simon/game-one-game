// The room plan of the club. Pure data: no three, no DOM.
import { collide as push } from '../../core/collide.js';

export const ROOM = { x1: -8, z1: -6, x2: 8, z2: 6 };
export const BAR = [-7, -6, -1, -4.6]; // counter, as a box [x1, z1, x2, z2]
export const FLOOR = { x: 2, z: 0.5, tiles: 6, size: 1 }; // the dance floor, centre and tiles per side

export const BOXES = [
  [ROOM.x1 - 1, ROOM.z1 - 1, ROOM.x1, ROOM.z2 + 1],
  [ROOM.x2, ROOM.z1 - 1, ROOM.x2 + 1, ROOM.z2 + 1],
  [ROOM.x1 - 1, ROOM.z1 - 1, ROOM.x2 + 1, ROOM.z1],
  [ROOM.x1 - 1, ROOM.z2, ROOM.x2 + 1, ROOM.z2 + 1],
  BAR,
];

export const SPAWNS = [[-1.5, 4], [-0.5, 4], [0.5, 4], [1.5, 4], [-1.5, 3], [-0.5, 3], [0.5, 3], [1.5, 3]];

export const collide = (body, radius = 0.3) => push(body, radius, BOXES);
