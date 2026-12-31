import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupSpot, frameGroup } from './lobby.js';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('the group stands in rows of four, centred on the origin', () => {
  const origin = { x: 0, z: 0 };
  const one = [{ id: 1 }];
  const spot = groupSpot(one, one[0], origin);
  close(spot.x, 0); close(spot.z, 0);

  const five = [1, 2, 3, 4, 5].map((id) => ({ id }));
  close(groupSpot(five, five[0], origin).x, 1.425);
  close(groupSpot(five, five[0], origin).z, 0);
  close(groupSpot(five, five[3], origin).x, -1.425);
  const last = groupSpot(five, five[4], origin);
  close(last.x, 0.4);
  close(last.z, 1.1);
});

test('the group is framed right of the card', () => {
  const camera = { fov: 50, zoom: 1, setViewOffset(...a) { this.offset = a; } };
  frameGroup(camera, 2, 400, 800, 600, 5.5);
  assert.equal(camera.offset[2], -200);
  assert.ok(camera.zoom <= 1);

  const wide = { fov: 50, zoom: 1, setViewOffset(...a) { this.offset = a; } };
  frameGroup(wide, 4, 400, 800, 600, 5.5);
  const two = { fov: 50, zoom: 1, setViewOffset(...a) { this.offset = a; } };
  frameGroup(two, 2, 400, 800, 600, 5.5);
  assert.ok(wide.zoom < two.zoom);

  const free = { fov: 50, zoom: 1, setViewOffset(...a) { this.offset = a; } };
  frameGroup(free, 1, 0, 1600, 600, 5.5);
  assert.equal(free.zoom, 1);
});
