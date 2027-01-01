import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepBody } from './movement.js';
import { collide } from './collide.js';

const DT = 1 / 60;
const fresh = () => ({ x: 0, z: 0, yaw: 0, y: 0, vy: 0, low: false, eye: 1.62, speed: 0, stride: 0 });
const run = (me, input, seconds, options) => {
  const events = { landed: 0, footsteps: 0, maxY: 0 };
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    const r = stepBody(me, typeof input === 'function' ? input(i) : input, DT, options);
    if (r.landed) events.landed++;
    if (r.footstep) events.footsteps++;
    events.maxY = Math.max(events.maxY, me.y);
  }
  return events;
};

test('walking forward reaches the top speed', () => {
  const me = fresh();
  run(me, { fz: -1 }, 1);
  assert.ok(Math.abs(me.speed - 4.3) < 0.05);
  assert.ok(me.z < 0);
});

test('diagonal walking is not faster than straight walking', () => {
  const me = fresh();
  run(me, { fx: 1, fz: -1 }, 1);
  assert.ok(me.speed <= 4.35);
});

test('a jump peaks at about half a metre and lands once', () => {
  const me = fresh();
  const { landed, maxY } = run(me, (i) => ({ jump: i === 0 }), 1);
  assert.ok(maxY >= 0.45 && maxY <= 0.55, `peak ${maxY}`);
  assert.equal(landed, 1);
});

test('crouching halves the speed and lowers the eye', () => {
  const me = fresh();
  run(me, { fz: -1, crouch: true }, 1);
  assert.ok(Math.abs(me.speed - 2.15) < 0.05);
  assert.ok(Math.abs(me.eye - 1.05) < 0.01);
});

test('sitting lowers the eye to the seated height', () => {
  const me = fresh();
  run(me, {}, 1, { sits: true });
  assert.ok(Math.abs(me.eye - 1.2) < 0.01);
});

test('a shove cannot push through a wall', () => {
  const me = fresh();
  me.shove = { x: 9, z: 0 };
  const wall = [1, -5, 1.2, 5];
  run(me, {}, 1, { collide: (m) => collide(m, 0.3, [wall]) });
  assert.ok(me.x <= 1 - 0.3 + 1e-6, `x ${me.x}`);
});
