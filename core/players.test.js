import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, applyPose, BOARD_PAUSE, createSocial, MAX_PLAYERS, PLAYER_COLORS } from './players.js';
import { BOARD } from './soundboard/board.js';

const spawns = PLAYER_COLORS.map((_, i) => [i, 0]);
const join = (players, id, name) => addPlayer(players, id, name, { spawns, fallbackName: 'Praktikant' });

test('a ninth player and a duplicate id are refused', () => {
  const players = [];
  for (let i = 1; i <= MAX_PLAYERS; i++) assert.ok(join(players, i));
  assert.equal(join(players, 99), null);
  assert.equal(players.length, MAX_PLAYERS);

  const few = [];
  assert.ok(join(few, 1));
  assert.equal(join(few, 1), null);
});

test('a blank name becomes the fallback and long names are cut to 20', () => {
  const players = [];
  assert.equal(join(players, 1, '   ').name, 'Praktikant');
  assert.equal(join(players, 2, undefined).name, 'Praktikant');
  assert.equal(join(players, 3, 'x'.repeat(30)).name, 'x'.repeat(20));
});

test('a player has no look; looks travel by message', () => {
  const p = join([], 1, 'P');
  assert.equal('look' in p, false);
});

test('high five needs both', () => {
  const setup = () => {
    const s = { t: 0, players: [], social: [] };
    const a = join(s.players, 1, 'A');
    const b = join(s.players, 2, 'B');
    Object.assign(a, { x: 0, z: 0, boost: 0, fiveAt: 0 });
    Object.assign(b, { x: 1, z: 0, boost: 0, fiveAt: 0 });
    return { s, a, b, soc: createSocial(s) };
  };

  const { s, a, b, soc } = setup();
  soc.together(a, 'five', b.id);
  assert.equal(s.social.at(-1).type, 'offer');
  s.t = 2999;
  soc.together(b, 'five', a.id);
  assert.equal(s.social.at(-1).type, 'five');
  assert.equal(a.boost, 10999);
  assert.equal(b.boost, 10999);

  const late = setup();
  late.soc.together(late.a, 'five', late.b.id);
  late.s.t = 3001;
  late.soc.together(late.b, 'five', late.a.id);
  assert.equal(late.s.social.at(-1).type, 'offer');
});

test('no interaction beyond reach or through a wall', () => {
  const far = { t: 0, players: [], social: [] };
  const a = join(far.players, 1, 'A');
  const b = join(far.players, 2, 'B');
  Object.assign(a, { x: 0, z: 0 });
  Object.assign(b, { x: 2.7, z: 0 });
  createSocial(far).together(a, 'five', b.id);
  assert.deepEqual(far.social, []);

  const wall = { t: 0, players: [], social: [] };
  const c = join(wall.players, 1, 'C');
  const d = join(wall.players, 2, 'D');
  Object.assign(c, { x: 0, z: 0 });
  Object.assign(d, { x: 1, z: 0 });
  createSocial(wall, { roomOf: (x) => (x > 0.5 ? 'kitchen' : 'hall') }).together(c, 'five', d.id);
  assert.deepEqual(wall.social, []);
});

test('board is rate limited', () => {
  let t = 0;
  const s = { t: 0, players: [], social: [] };
  const p = join(s.players, 1, 'P');
  const soc = createSocial(s, { now: () => t });
  const id = BOARD[0].id;

  assert.equal(soc.board(p, id), true);
  t = BOARD_PAUSE - 1;
  assert.equal(soc.board(p, id), false);
  t = BOARD_PAUSE;
  assert.equal(soc.board(p, id), true);
  assert.equal(soc.board(p, 'not-a-sound'), false);
});

test('odd pose messages change nothing', () => {
  const players = [];
  const p = join(players, 1, 'P');
  Object.assign(p, { x: 1, z: 2, yaw: 0 });
  const before = { ...p };
  assert.equal(applyPose(p, { x: 'a' }), false);
  assert.equal(applyPose(p, null), false);
  assert.deepEqual(p, before);
});
