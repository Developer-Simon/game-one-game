// Walking, jumping and crouching for one body. Pure: no three, no DOM.
// State lives on `me`: x, z, yaw, y, vy, low, eye, speed, stride, stepped, vx, vz, shove ({ x, z }).
// Returns what happened this step, so the caller can play sounds.
export function stepBody(me, { fx = 0, fz = 0, jump = false, crouch = false }, dt, { stays = false, sits = false, top = 4.3, crouchFactor = 0.5, collide = () => {} } = {}) {
  me.vx ??= 0;
  me.vz ??= 0;
  me.shove ??= { x: 0, z: 0 };
  me.stepped ??= 0;
  let landed = false;
  if (stays) { fx = fz = 0; me.shove.x = me.shove.z = 0; }
  me.low = !stays && me.y === 0 && crouch;
  if (!stays && !me.low && me.y === 0 && jump) me.vy = 3.33; // 0,5 m hoch, 0,6 s lang
  if (me.vy || me.y) {
    me.y = Math.max(0, me.y + me.vy * dt);
    me.vy = me.y ? me.vy - 11.1 * dt : 0;
    landed = !me.y;
  }
  me.eye += ((sits ? 1.2 : me.low ? 1.05 : 1.62) - me.eye) * (1 - Math.exp(-14 * dt));
  // Speed eases towards the target; diagonals are normalised, and the yaw turns the input
  const length = Math.hypot(fx, fz) || 1, sin = Math.sin(me.yaw), cos = Math.cos(me.yaw), soft = 1 - Math.exp(-14 * dt);
  const target = top * (me.low ? crouchFactor : 1);
  fx /= length;
  fz /= length;
  me.vx += ((fx * cos + fz * sin) * target - me.vx) * soft;
  me.vz += ((fz * cos - fx * sin) * target - me.vz) * soft;
  if (Math.hypot(me.vx, me.vz) < 0.05) me.vx = me.vz = 0;
  const px = me.x, pz = me.z;
  // In small steps, so a shove cannot push the body through a wall
  const mx = (me.vx + me.shove.x) * dt, mz = (me.vz + me.shove.z) * dt, steps = stays ? 0 : Math.max(1, Math.ceil(Math.hypot(mx, mz) / 0.1));
  for (let i = 0; i < steps; i++) { me.x += mx / steps; me.z += mz / steps; collide(me); }
  me.shove.x *= Math.exp(-8 * dt);
  me.shove.z *= Math.exp(-8 * dt);
  if (Math.hypot(me.shove.x, me.shove.z) < 0.1) me.shove.x = me.shove.z = 0;
  me.speed = dt ? Math.hypot(me.x - px, me.z - pz) / dt : 0;
  if (!me.y) me.stride += me.speed * dt * 0.62; // in der Luft zählt kein Schritt
  const footstep = !me.y && Math.floor(me.stride) !== me.stepped;
  if (footstep) me.stepped = Math.floor(me.stride);
  return { landed, footstep };
}
